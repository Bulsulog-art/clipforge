-- Stuck-job reaper refunds (security round 2026-12-03, C7). Sets up one job per case, runs
-- clipforge.reap_stuck_jobs() twice, and prints per case: what the ledger says the user got back
-- beyond what they paid (net; 0 = paid and fully refunded, > 0 = credits minted, < 0 = still owed)
-- and the job's status. run-clipforge-money.sh compares it with the expected lines.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'reaper@example.test') on conflict do nothing;
insert into clipforge.profiles (id, email) values ('11111111-1111-4111-8111-111111111111', 'reaper@example.test') on conflict do nothing;

create temp table cases (name text, id uuid, tbl text);
insert into cases values
  ('A retried job, refunded by the worker before', 'aaaaaaaa-0000-4000-8000-000000000001', 'video_jobs'),
  ('B generate, narration refunded, then stuck',   'aaaaaaaa-0000-4000-8000-000000000002', 'video_jobs'),
  ('C clips job with a long-source charge, stuck', 'aaaaaaaa-0000-4000-8000-000000000003', 'video_jobs'),
  ('D ordinary stuck job',                          'aaaaaaaa-0000-4000-8000-000000000004', 'video_jobs'),
  ('E stuck translation',                           'aaaaaaaa-0000-4000-8000-000000000005', 'clip_derivatives'),
  ('F job running for 10 minutes',                  'aaaaaaaa-0000-4000-8000-000000000006', 'video_jobs'),
  ('G reaped before, retried, stuck again',         'aaaaaaaa-0000-4000-8000-000000000007', 'video_jobs');

insert into clipforge.video_jobs (id, user_id, source_type, status, created_at)
select id, '11111111-1111-4111-8111-111111111111', 'upload', 'queued', now() - interval '2 hours'
  from cases where tbl = 'video_jobs';
update clipforge.video_jobs set status = 'rendering', source_type = 'generate' where id = 'aaaaaaaa-0000-4000-8000-000000000002';
update clipforge.video_jobs set status = 'transcribing' where id = 'aaaaaaaa-0000-4000-8000-000000000003';
update clipforge.video_jobs set created_at = now() - interval '10 minutes' where id = 'aaaaaaaa-0000-4000-8000-000000000006';
insert into clipforge.video_jobs (id, user_id, source_type, status, created_at)
  values ('aaaaaaaa-0000-4000-8000-0000000000ff', '11111111-1111-4111-8111-111111111111', 'upload', 'ready', now() - interval '3 hours');
insert into clipforge.clips (id, job_id, user_id, index_in_job, start_seconds, end_seconds)
  values ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000ff', '11111111-1111-4111-8111-111111111111', 0, 0, 30);
insert into clipforge.clip_derivatives (id, source_clip_id, user_id, kind, status, created_at)
  values ('aaaaaaaa-0000-4000-8000-000000000005', 'cccccccc-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'translation', 'processing', now() - interval '2 hours');

-- The ledger each case starts from, written the way the functions write it.
create temp table seed (reference text, kind clipforge.credit_event_kind, amount int);
insert into seed values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'consume', -1),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'admin_grant', 1),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'consume', -3),
  ('aaaaaaaa-0000-4000-8000-000000000002:narration', 'admin_grant', 2),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'consume', -1),
  ('aaaaaaaa-0000-4000-8000-000000000003:length', 'consume', -2),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'consume', -1),
  ('aaaaaaaa-0000-4000-8000-000000000005', 'consume', -2),
  ('aaaaaaaa-0000-4000-8000-000000000006', 'consume', -1),
  ('aaaaaaaa-0000-4000-8000-000000000007', 'consume', -1),
  ('aaaaaaaa-0000-4000-8000-000000000007', 'refund', 1);
insert into clipforge.credit_events (user_id, kind, amount, reason, reference, balance_after)
select '11111111-1111-4111-8111-111111111111', kind, amount, 'seed', reference, 0 from seed;

select clipforge.reap_stuck_jobs() is not null as first_pass \gset
select clipforge.reap_stuck_jobs() as second_pass \gset

\pset tuples_only on
\pset format unaligned
select c.name || '|net=' || coalesce((select sum(amount) from clipforge.credit_events e
          where (e.reference = c.id::text or e.reference like c.id::text || ':%')
            and e.kind in ('consume', 'refund', 'admin_grant')), 0)
       || '|' || coalesce((select status::text from clipforge.video_jobs j where j.id = c.id),
                          (select status::text from clipforge.clip_derivatives d where d.id = c.id))
  from cases c order by c.name;
select 'second pass reaped|' || :second_pass;
