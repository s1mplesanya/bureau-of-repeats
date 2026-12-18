create table public.repositories (
  github_id bigint primary key,
  full_name text not null,
  description text,
  created_at timestamptz not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  category text check (category in ('habit','expense','todo')),
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  evidence jsonb not null default '{}',
  review_source text,
  mirror_of bigint references public.repositories,
  ai_coach boolean not null default false,
  ai_origin text not null default 'unknown' check (ai_origin in ('unknown','self_declared','confirmed_platform')),
  check (status <> 'verified' or category is not null),
  check (mirror_of is null or (mirror_of <> github_id and status = 'rejected'))
);
create index repositories_verified_date on public.repositories (created_at desc, github_id desc) where status = 'verified';
create index repositories_queue on public.repositories (status, created_at desc, github_id desc);

create table public.collection_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  window_start timestamptz not null,
  window_end timestamptz not null,
  status text not null default 'running' check (status in ('running','success','partial','failed')),
  total integer,
  detail text
);
create index collection_success on public.collection_runs (completed_at desc) where status = 'success';

create table public.review_history (
  id bigint generated always as identity primary key,
  github_id bigint not null references public.repositories,
  reviewed_at timestamptz not null default now(),
  reviewer text not null,
  previous_status text not null,
  status text not null,
  category text,
  reason text
);
alter table public.repositories enable row level security;
alter table public.collection_runs enable row level security;
alter table public.review_history enable row level security;
revoke all on public.repositories, public.collection_runs, public.review_history from public, anon, authenticated;
grant all on public.repositories, public.collection_runs, public.review_history to service_role;

create function public.ingest_repositories(items jsonb)
returns void language sql set search_path = '' as $$
  insert into public.repositories (github_id,full_name,description,created_at,category,evidence)
  select github_id, full_name, description, created_at, category, coalesce(evidence,'{}')
  from jsonb_to_recordset(items) as x(github_id bigint, full_name text,description text,created_at timestamptz,category text,evidence jsonb)
  on conflict (github_id) do update
  set last_seen_at=now(), full_name=excluded.full_name, description=excluded.description,
      evidence=repositories.evidence || excluded.evidence,
      category=case when repositories.status='pending' then excluded.category else repositories.category end;
$$;

create function public.review_repositories(ids bigint[], decision text, new_category text, reason text, reviewer text, canonical_id bigint default null)
returns integer language plpgsql set search_path = '' as $$
declare changed integer;
begin
  if cardinality(ids) not between 1 and 100 or decision not in ('verified','rejected','pending') then
    raise exception 'Invalid moderation request';
  end if;
  if canonical_id is not null and (decision <> 'rejected' or cardinality(ids) <> 1 or not exists (
    select 1 from public.repositories where github_id=canonical_id and status='verified'
  )) then raise exception 'Invalid mirror target'; end if;
  with prior as materialized (
    select * from public.repositories where github_id=any(ids) for update
  ), updated as (
    update public.repositories r set status=decision,
      category=coalesce(new_category,p.category), review_source=reviewer, mirror_of=canonical_id
      from prior p where r.github_id=p.github_id
      and (reviewer not like 'rule:%' or p.status='pending')
      returning r.github_id,r.status,r.category,p.status as previous_status
  )
  insert into public.review_history(github_id,reviewer,previous_status,status,category,reason)
    select github_id,reviewer,previous_status,status,category,reason from updated;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create function public.bureau_public(anchor date, target date, category_filter text, search_term text, page_index integer)
returns jsonb language sql stable security definer set search_path = '' as $$
with days as (
  select anchor-i as day from generate_series(0,6) i
), coverage as (
  select d.day,max(r.completed_at) as updated_at,max(r.window_end) as covered_through
  from days d left join public.collection_runs r on r.status='success'
    and r.window_start<=(d.day::timestamp at time zone 'UTC')
    and r.window_end>(d.day::timestamp at time zone 'UTC')
    and r.window_end>=least((d.day+1)::timestamp at time zone 'UTC',date_trunc('second',r.started_at))
  group by d.day
), eligible as (
  select r.github_id,r.full_name,r.description,r.created_at,r.category,r.ai_coach,
    (r.created_at at time zone 'UTC')::date as day
  from public.repositories r join coverage c on c.day=(r.created_at at time zone 'UTC')::date
  where r.status='verified' and r.created_at < c.covered_through
), counts as (
  select c.day,c.updated_at,count(e.github_id) as total,
    count(e.github_id) filter(where e.category='habit') as habit,
    count(e.github_id) filter(where e.category='expense') as expense,
    count(e.github_id) filter(where e.category='todo') as todo
  from coverage c left join eligible e using(day)
  group by c.day,c.updated_at
), matches as (
  select * from eligible where (target is null or day=target)
    and (category_filter is null or category=category_filter)
    and (search_term is null or strpos(lower(full_name || ' ' || coalesce(description,'')),lower(left(search_term,100)))>0)
), page_rows as (
  select * from matches order by created_at desc,github_id desc
  limit 25 offset (greatest(0,least(page_index,10000))::bigint * 25)
)
select jsonb_build_object(
  'days',(select jsonb_agg(to_jsonb(counts) order by day desc) from counts),
  'rows',coalesce((select jsonb_agg(to_jsonb(page_rows) order by created_at desc,github_id desc) from page_rows),'[]'::jsonb),
  'matches',(select count(*) from matches)
);
$$;
revoke all on function public.ingest_repositories(jsonb), public.review_repositories(bigint[],text,text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.ingest_repositories(jsonb), public.review_repositories(bigint[],text,text,text,text,bigint) to service_role;
revoke all on function public.bureau_public(date,date,text,text,integer) from public;
grant execute on function public.bureau_public(date,date,text,text,integer) to anon, authenticated, service_role;

create function public.finalize_collection(run_id bigint, candidate_count integer, approvals jsonb, rule_version text)
returns void language plpgsql set search_path = '' as $$
declare group_row record;
begin
  update public.collection_runs set status='success',completed_at=now(),total=candidate_count
    where id=run_id and status='running';
  if not found then raise exception 'Run is not active'; end if;
  for group_row in select category,array_agg(id) as ids
    from jsonb_to_recordset(approvals) as a(id bigint, category text) group by category loop
    perform public.review_repositories(group_row.ids,'verified',group_row.category,'Independent evaluation passed','rule:' || rule_version,null);
  end loop;
end;
$$;
revoke all on function public.finalize_collection(bigint,integer,jsonb,text) from public, anon, authenticated;
grant execute on function public.finalize_collection(bigint,integer,jsonb,text) to service_role;
