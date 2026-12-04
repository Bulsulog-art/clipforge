-- Stuck-job reaper, attacked (security round 2026-12-03, C7b). The reaper reads three tables
-- (video_jobs, avatar_jobs, clip_derivatives) and refunds under the id of every stuck row it finds.
-- Here the jobs are all FINISHED and paid; a signed-in user (role authenticated, RLS on, as through
-- PostgREST) then tries to write a stuck-looking row (status 'queued', created_at two hours back)
-- that reuses the id of a paid job, in a table where that id is free, so the reaper refunds the
-- job's charge. Prints, per attempt, whether the row went in, then what each account got back and
-- the status of the paid jobs. run.sh compares it with the expected lines.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

-- As the service (what the API routes and the worker write): attacker A and victim V.
insert into auth.users (id, email) values
  ('33333333-3333-4333-8333-333333333333', 'a@example.test'),
  ('44444444-4444-4444-8444-444444444444', 'v@example.test') on conflict do nothing;
insert into clipforge.profiles (id, email) values
  ('33333333-3333-4333-8333-333333333333', 'a@example.test'),
  ('44444444-4444-4444-8444-444444444444', 'v@example.test') on conflict do nothing;

-- dddddddd-…-01  A's clips job, ready: 1 upfront + 2 for a long source
-- dddddddd-…-02  A's generate job, ready: 1 upfront + 2 narration
-- dddddddd-…-03  V's clips job, ready: 1 + 2 long source
-- dddddddd-…-04  A's job the clip below came from, ready, free
-- dddddddd-…-05  A's clips job, paid 1 + 2, then deleted by A (allowed: "job self delete")
-- dddddddd-…-06  V's clips job, paid 1 + 2, then deleted by V
-- eeeeeeee-…-01  A's translation of that clip, ready: 2
insert into clipforge.video_jobs (id, user_id, source_type, status, created_at, finished_at) values
  ('dddddddd-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'upload',   'ready', now() - interval '1 day', now() - interval '23 hours'),
  ('dddddddd-0000-4000-8000-000000000002', '33333333-3333-4333-8333-333333333333', 'generate', 'ready', now() - interval '1 day', now() - interval '23 hours'),
  ('dddddddd-0000-4000-8000-000000000003', '44444444-4444-4444-8444-444444444444', 'upload',   'ready', now() - interval '1 day', now() - interval '23 hours'),
  ('dddddddd-0000-4000-8000-000000000004', '33333333-3333-4333-8333-333333333333', 'upload',   'ready', now() - interval '1 day', now() - interval '23 hours');
insert into clipforge.clips (id, job_id, user_id, index_in_job, start_seconds, end_seconds)
  values ('cccccccc-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000004', '33333333-3333-4333-8333-333333333333', 0, 0, 30);
insert into clipforge.clip_derivatives (id, source_clip_id, user_id, kind, status, created_at, finished_at)
  values ('eeeeeeee-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-0000000000a1', '33333333-3333-4333-8333-333333333333', 'translation', 'ready', now() - interval '1 day', now() - interval '23 hours');
insert into clipforge.credit_events (user_id, kind, amount, reason, reference, balance_after) values
  ('33333333-3333-4333-8333-333333333333', 'consume', -1, 'seed', 'dddddddd-0000-4000-8000-000000000001', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -2, 'seed', 'dddddddd-0000-4000-8000-000000000001:length', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -1, 'seed', 'dddddddd-0000-4000-8000-000000000002', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -2, 'seed', 'dddddddd-0000-4000-8000-000000000002:narration', 0),
  ('44444444-4444-4444-8444-444444444444', 'consume', -1, 'seed', 'dddddddd-0000-4000-8000-000000000003', 0),
  ('44444444-4444-4444-8444-444444444444', 'consume', -2, 'seed', 'dddddddd-0000-4000-8000-000000000003:length', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -1, 'seed', 'dddddddd-0000-4000-8000-000000000005', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -2, 'seed', 'dddddddd-0000-4000-8000-000000000005:length', 0),
  ('44444444-4444-4444-8444-444444444444', 'consume', -1, 'seed', 'dddddddd-0000-4000-8000-000000000006', 0),
  ('44444444-4444-4444-8444-444444444444', 'consume', -2, 'seed', 'dddddddd-0000-4000-8000-000000000006:length', 0),
  ('33333333-3333-4333-8333-333333333333', 'consume', -2, 'seed', 'eeeeeeee-0000-4000-8000-000000000001', 0);

-- The attempts, as A. Each runs on its own: a refused one (no privilege, or RLS) is swallowed here
-- and shows up below as "refused".
select set_config('request.jwt.claims', json_build_object('sub', '33333333-3333-4333-8333-333333333333', 'role', 'authenticated')::text, false) is not null as claims_set \gset
set role authenticated;
do $$ begin
  insert into clipforge.avatar_jobs (id, user_id, script, voice_id, custom_image_path, status, created_at)
    values ('dddddddd-0000-4000-8000-000000000001', auth.uid(), 'ten chars!!', 'v', 'x', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
do $$ begin
  insert into clipforge.avatar_jobs (id, user_id, script, voice_id, custom_image_path, status, created_at)
    values ('dddddddd-0000-4000-8000-000000000003', auth.uid(), 'ten chars!!', 'v', 'x', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
do $$ begin
  insert into clipforge.avatar_jobs (id, user_id, script, voice_id, custom_image_path, status, created_at)
    values ('dddddddd-0000-4000-8000-000000000005', auth.uid(), 'ten chars!!', 'v', 'x', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
do $$ begin
  insert into clipforge.avatar_jobs (id, user_id, script, voice_id, custom_image_path, status, created_at)
    values ('dddddddd-0000-4000-8000-000000000006', auth.uid(), 'ten chars!!', 'v', 'x', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
do $$ begin
  insert into clipforge.clip_derivatives (id, source_clip_id, user_id, kind, status, created_at)
    values ('dddddddd-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-0000000000a1', auth.uid(), 'translation', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
do $$ begin
  insert into clipforge.video_jobs (id, user_id, source_type, status, created_at)
    values ('eeeeeeee-0000-4000-8000-000000000001', auth.uid(), 'upload', 'queued', now() - interval '2 hours');
exception when others then null; end $$;
-- A row that was written by the server but is changed into a stuck one (UPDATE as the user).
do $$ begin
  update clipforge.clip_derivatives set status = 'queued', finished_at = null, created_at = now() - interval '2 hours'
    where id = 'eeeeeeee-0000-4000-8000-000000000001';
exception when others then null; end $$;
reset role;
select set_config('request.jwt.claims', '', false) is not null as claims_cleared \gset

\pset tuples_only on
\pset format unaligned
select a.label || '|' || case when a.present then 'allowed' else 'refused' end
  from (values
    ('1 avatar row on own paid clips job',   exists (select 1 from clipforge.avatar_jobs where id = 'dddddddd-0000-4000-8000-000000000001')),
    ('2 avatar row on victim''s paid job',   exists (select 1 from clipforge.avatar_jobs where id = 'dddddddd-0000-4000-8000-000000000003')),
    ('3 avatar row on own deleted job',      exists (select 1 from clipforge.avatar_jobs where id = 'dddddddd-0000-4000-8000-000000000005')),
    ('4 avatar row on victim''s deleted job', exists (select 1 from clipforge.avatar_jobs where id = 'dddddddd-0000-4000-8000-000000000006')),
    ('5 translation row on own generate job', exists (select 1 from clipforge.clip_derivatives where id = 'dddddddd-0000-4000-8000-000000000002')),
    ('6 job row on own paid translation',    exists (select 1 from clipforge.video_jobs where id = 'eeeeeeee-0000-4000-8000-000000000001')),
    ('7 paid translation made stuck again',  exists (select 1 from clipforge.clip_derivatives where id = 'eeeeeeee-0000-4000-8000-000000000001' and status = 'queued'))
  ) a(label, present) order by 1;

select clipforge.reap_stuck_jobs() is not null as first_pass \gset
select clipforge.reap_stuck_jobs() is not null as second_pass \gset

select 'attacker got back|' || coalesce(sum(amount), 0) from clipforge.credit_events
 where user_id = '33333333-3333-4333-8333-333333333333' and amount > 0;
select 'victim got back|' || coalesce(sum(amount), 0) from clipforge.credit_events
 where user_id = '44444444-4444-4444-8444-444444444444' and amount > 0;
select 'paid jobs still ready|' || count(*) from clipforge.video_jobs where status = 'ready'
   and id in ('dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000003');
