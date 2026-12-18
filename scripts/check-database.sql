\set ON_ERROR_STOP on
begin;
insert into public.collection_runs (started_at,completed_at,window_start,window_end,status)
values ('2026-11-26 12:00Z','2026-11-26 12:01Z','2026-11-25 00:00Z','2026-11-26 12:00Z','success'),
       ('2026-11-27 13:00Z','2026-11-27 13:01Z','2026-11-25 00:00Z','2026-11-27 13:00Z','partial');
select public.ingest_repositories('[{"github_id":1,"full_name":"o/habit","created_at":"2026-11-26T01:00:00Z","category":"habit"},{"github_id":2,"full_name":"o/todo","created_at":"2026-11-26T02:00:00Z","category":"todo"},{"github_id":3,"full_name":"o/later","created_at":"2026-11-26T13:00:00Z","category":"habit"}]');
select public.review_repositories(array[1,3]::bigint[],'verified',null,null,'test');
select public.ingest_repositories('[{"github_id":1,"full_name":"o/habit","created_at":"2026-11-27T03:00:00Z","category":"expense"}]');
set local role anon;
do $$
declare data jsonb;
begin
  data := public.bureau_public('2026-11-27','2026-11-26',null,null,0);
  if (data->>'matches')::int<>1 or (data#>>'{days,1,habit}')::int<>1 or data#>>'{days,0,updated_at}' is not null
    or (data#>>'{days,2,total}')::int<>0 or data#>>'{days,2,updated_at}' is null then
    raise exception 'Unexpected bulletin: %', data;
  end if;
  if has_table_privilege(current_user,'public.repositories','select')
    or has_function_privilege(current_user,'public.ingest_repositories(jsonb)','execute')
    or has_function_privilege(current_user,'public.review_repositories(bigint[],text,text,text,text,bigint)','execute') then
    raise exception 'Anonymous user can access moderation or candidate data';
  end if;
end;
$$;
rollback;
