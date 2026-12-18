-- Iteration 1/2: 2-stage AI classification pipeline metadata, confidence gating,
-- prompt/model versioning, and per-run cost/prefilter telemetry.

alter table public.repositories
  add column if not exists ai_status text check (ai_status in ('verified','rejected')),
  add column if not exists ai_category text check (ai_category in ('habit','expense','todo')),
  add column if not exists ai_confidence real check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  add column if not exists ai_evidence jsonb not null default '[]',
  add column if not exists summary_ru text,
  add column if not exists summary_en text,
  add column if not exists prompt_version text,
  add column if not exists model_id text,
  add column if not exists prefilter_reason text,
  add column if not exists classified_at timestamptz;

create index if not exists repositories_pending_confidence
  on public.repositories (ai_confidence asc nulls last, created_at desc, github_id desc)
  where status = 'pending';

alter table public.collection_runs
  add column if not exists prefiltered_count integer not null default 0,
  add column if not exists llm_called_count integer not null default 0,
  add column if not exists auto_verified_count integer not null default 0,
  add column if not exists auto_rejected_count integer not null default 0,
  add column if not exists estimated_cost_usd numeric(10,6) not null default 0,
  add column if not exists model_id text,
  add column if not exists prompt_version text;

-- Automated reviewers (rule:*, ai:*, prefilter:*) may only transition rows still in pending.
create or replace function public.review_repositories(
  ids bigint[],
  decision text,
  new_category text,
  reason text,
  reviewer text,
  canonical_id bigint default null
)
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
      category=case when decision='rejected' then null else coalesce(new_category,p.category) end,
      review_source=reviewer, mirror_of=canonical_id
      from prior p where r.github_id=p.github_id
      and ((reviewer not like 'rule:%' and reviewer not like 'ai:%' and reviewer not like 'prefilter:%') or p.status='pending')
      returning r.github_id,r.status,r.category,p.status as previous_status
  )
  insert into public.review_history(github_id,reviewer,previous_status,status,category,reason)
    select github_id,reviewer,previous_status,status,category,reason from updated;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.review_repositories(bigint[],text,text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.review_repositories(bigint[],text,text,text,text,bigint) to service_role;

-- Stores structured Stage 1 / Stage 2 classifier outputs on pending records without overriding human decisions.
create or replace function public.record_ai_classifications(items jsonb)
returns integer language plpgsql set search_path = '' as $$
declare updated_count integer;
begin
  update public.repositories r set
    ai_status = x.ai_status,
    ai_category = x.ai_category,
    ai_confidence = x.ai_confidence,
    ai_evidence = coalesce(x.ai_evidence, '[]'::jsonb),
    summary_ru = x.summary_ru,
    summary_en = x.summary_en,
    prompt_version = x.prompt_version,
    model_id = x.model_id,
    prefilter_reason = x.prefilter_reason,
    ai_coach = coalesce(x.ai_coach, r.ai_coach),
    ai_origin = case
      when x.ai_origin in ('confirmed_platform','self_declared','unknown') then x.ai_origin
      else r.ai_origin
    end,
    classified_at = now()
  from jsonb_to_recordset(items) as x(
    github_id bigint,
    ai_status text,
    ai_category text,
    ai_confidence real,
    ai_evidence jsonb,
    summary_ru text,
    summary_en text,
    prompt_version text,
    model_id text,
    prefilter_reason text,
    ai_coach boolean,
    ai_origin text
  )
  where r.github_id = x.github_id
    and r.status = 'pending';
  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;
revoke all on function public.record_ai_classifications(jsonb) from public, anon, authenticated;
grant execute on function public.record_ai_classifications(jsonb) to service_role;

-- Backwards-compatible finalize_collection supporting both legacy 4-arg rule calls and 2-stage AI pipeline runs.
-- Drop the old 4-arg overload first so 4-arg RPC calls do not collide with the new defaulted signature.
drop function if exists public.finalize_collection(bigint, integer, jsonb, text);
create or replace function public.finalize_collection(
  run_id bigint,
  candidate_count integer,
  approvals jsonb,
  rule_version text,
  rejections jsonb default '[]'::jsonb,
  telemetry jsonb default '{}'::jsonb
)
returns void language plpgsql set search_path = '' as $$
declare
  group_row record;
  reject_row record;
  verified_reviewer text;
  auto_verified integer := 0;
  auto_rejected integer := 0;
begin
  perform 1 from public.collection_runs where id = run_id and status = 'running' for update;
  if not found then raise exception 'Run is not active'; end if;

  verified_reviewer := case
    when rule_version like 'ai:%' or rule_version like 'rule:%' then rule_version
    else 'rule:' || rule_version
  end;

  for group_row in select category, array_agg(id) as ids
    from jsonb_to_recordset(coalesce(approvals, '[]'::jsonb)) as a(id bigint, category text)
    group by category loop
    auto_verified := auto_verified + public.review_repositories(
      group_row.ids,
      'verified',
      group_row.category,
      'Independent evaluation passed',
      verified_reviewer,
      null
    );
  end loop;

  for reject_row in select coalesce(reviewer, 'prefilter:v1') as rev, coalesce(reason, 'Automated filter') as rsn, array_agg(id) as ids
    from jsonb_to_recordset(coalesce(rejections, '[]'::jsonb)) as r(id bigint, reviewer text, reason text)
    group by 1, 2 loop
    auto_rejected := auto_rejected + public.review_repositories(
      reject_row.ids,
      'rejected',
      null,
      reject_row.rsn,
      reject_row.rev,
      null
    );
  end loop;

  update public.collection_runs set
    status = 'success',
    completed_at = now(),
    total = candidate_count,
    prefiltered_count = coalesce((telemetry->>'prefiltered_count')::integer, 0),
    llm_called_count = coalesce((telemetry->>'llm_called_count')::integer, 0),
    auto_verified_count = auto_verified,
    auto_rejected_count = auto_rejected,
    estimated_cost_usd = coalesce((telemetry->>'estimated_cost_usd')::numeric, 0),
    model_id = telemetry->>'model_id',
    prompt_version = telemetry->>'prompt_version'
  where id = run_id and status = 'running';
  if not found then raise exception 'Run is not active'; end if;
end;
$$;
revoke all on function public.finalize_collection(bigint,integer,jsonb,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_collection(bigint,integer,jsonb,text,jsonb,jsonb) to service_role;

-- Expose optional summary_ru / summary_en in public bulletin read function without breaking existing consumers.
create or replace function public.bureau_public(anchor date, target date, category_filter text, search_term text, page_index integer)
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
  select r.github_id,r.full_name,r.description,r.created_at,r.category,r.ai_coach,r.summary_ru,r.summary_en,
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
), latest_run as (
  select status, started_at, completed_at, total,
    prefiltered_count, llm_called_count, auto_verified_count, auto_rejected_count,
    estimated_cost_usd, model_id, prompt_version
  from public.collection_runs
  order by id desc
  limit 1
), latest_success as (
  select completed_at from public.collection_runs where status='success' order by completed_at desc limit 1
)
select jsonb_build_object(
  'days',(select jsonb_agg(to_jsonb(counts) order by day desc) from counts),
  'rows',coalesce((select jsonb_agg(to_jsonb(page_rows) order by created_at desc,github_id desc) from page_rows),'[]'::jsonb),
  'matches',(select count(*) from matches),
  'pipeline',(select case when lr.started_at is null then null else jsonb_build_object(
    'status', lr.status,
    'last_run_at', coalesce(lr.completed_at, lr.started_at),
    'last_success_at', (select completed_at from latest_success),
    'candidates', lr.total,
    'prefiltered_count', lr.prefiltered_count,
    'llm_called_count', lr.llm_called_count,
    'auto_verified_count', lr.auto_verified_count,
    'auto_rejected_count', lr.auto_rejected_count,
    'estimated_cost_usd', lr.estimated_cost_usd,
    'model_id', lr.model_id,
    'prompt_version', lr.prompt_version
  ) end from latest_run lr)
);
$$;
revoke all on function public.bureau_public(date,date,text,text,integer) from public;
grant execute on function public.bureau_public(date,date,text,text,integer) to anon, authenticated, service_role;
