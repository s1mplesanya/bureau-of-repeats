\set ON_ERROR_STOP on
begin;

-- Verify 2-stage AI pipeline migration: AI metadata storage, automated review protection,
-- backwards-compatible 4-arg and extended 6-arg finalize_collection, and anon RLS isolation.
insert into public.collection_runs (started_at, completed_at, window_start, window_end, status)
values ('2026-12-13 08:00Z', null, '2026-12-11 00:00Z', '2026-12-13 08:00Z', 'running');

select public.ingest_repositories('[
  {"github_id":101,"full_name":"o/habit-ok","created_at":"2026-12-13T01:00:00Z","category":"habit"},
  {"github_id":102,"full_name":"o/empty-repo","created_at":"2026-12-13T02:00:00Z","category":"todo"},
  {"github_id":103,"full_name":"o/human-locked","created_at":"2026-12-13T03:00:00Z","category":"expense"}
]');

-- Human moderator verifies 103 first; automated AI/prefilter must NOT overwrite it.
select public.review_repositories(array[103]::bigint[], 'verified', 'expense', 'Human check', 'admin-uuid', null);

select public.record_ai_classifications('[
  {
    "github_id": 101,
    "ai_status": "verified",
    "ai_category": "habit",
    "ai_confidence": 0.96,
    "ai_evidence": ["src/HabitGrid.tsx implements streak UI"],
    "summary_ru": "Трекер привычек с сериями.",
    "summary_en": "Habit tracker with daily streaks.",
    "prompt_version": "cls-v1.0.0",
    "model_id": "openai:gpt-6-luna@low",
    "prefilter_reason": null,
    "ai_coach": false,
    "ai_origin": "unknown"
  },
  {
    "github_id": 102,
    "ai_status": "rejected",
    "ai_category": null,
    "ai_confidence": 1.0,
    "ai_evidence": ["Repository git tree contains no files."],
    "summary_ru": null,
    "summary_en": null,
    "prompt_version": "cls-v1.0.0",
    "model_id": "prefilter-v1",
    "prefilter_reason": "empty_repo",
    "ai_coach": false,
    "ai_origin": "unknown"
  }
]');

do $$
declare
  rid bigint;
begin
  select id into rid from public.collection_runs order by id desc limit 1;
  perform public.finalize_collection(
    rid,
    3,
    '[{"id":101,"category":"habit"}]'::jsonb,
    'ai:openai:gpt-6-luna@low@cls-v1.0.0',
    '[{"id":102,"reviewer":"prefilter:prefilter-v1","reason":"Empty repo"},{"id":103,"reviewer":"ai:openai:gpt-6-luna@low","reason":"Should not override human"}]'::jsonb,
    '{"prefiltered_count":1,"llm_called_count":1,"estimated_cost_usd":0.00018,"model_id":"openai:gpt-6-luna@low","prompt_version":"cls-v1.0.0"}'::jsonb
  );
end;
$$;

do $$
declare
  s101 text;
  s102 text;
  s103 text;
  av integer;
  ar integer;
begin
  select status into s101 from public.repositories where github_id = 101;
  select status into s102 from public.repositories where github_id = 102;
  select status into s103 from public.repositories where github_id = 103;
  select auto_verified_count, auto_rejected_count into av, ar from public.collection_runs order by id desc limit 1;
  if s101 <> 'verified' or s102 <> 'rejected' or s103 <> 'verified' then
    raise exception 'Unexpected statuses: 101=%, 102=%, 103=%', s101, s102, s103;
  end if;
  if av <> 1 or ar <> 1 then
    raise exception 'Unexpected telemetry counts: auto_verified=%, auto_rejected=%', av, ar;
  end if;
end;
$$;

set local role anon;
do $$
declare
  pub jsonb;
begin
  if has_function_privilege(current_user, 'public.record_ai_classifications(jsonb)', 'execute')
    or has_function_privilege(current_user, 'public.finalize_collection(bigint,integer,jsonb,text,jsonb,jsonb)', 'execute') then
    raise exception 'Anonymous user has access to internal AI pipeline RPCs';
  end if;
  pub := public.bureau_public('2026-12-13', null, null, null, 0);
  if (pub->'pipeline'->>'status') <> 'success' or (pub->'pipeline'->>'prefiltered_count')::int <> 1 then
    raise exception 'Unexpected public pipeline telemetry: %', pub->'pipeline';
  end if;
end;
$$;

rollback;
