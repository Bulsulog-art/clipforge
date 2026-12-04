-- ============================================================
-- ClipForge: the stuck-job reaper refunds what a job still holds, never more (Liman).
-- NOT applied automatically. Review, then apply by hand (Liman SQL editor or psql) and run the
-- checks at the bottom. Idempotent (create or replace); safe to run twice.
-- Same change for the cloud project, if ClipForge still runs there:
-- supabase/migrations/00035_clipforge_reaper_refund.sql.
--
-- Why (security round 2026-12-03, C7; docs/SECURITY.md): 0017's reap_stuck_jobs refunds everything
-- ever consumed under the job's id, under kind 'refund'. The worker's failure refunds use kind
-- 'admin_grant', and grant_credits dedupes only per (reference, kind), so the two never see each
-- other:
--   * a clips or generate job failed (the worker refunded 1, 'admin_grant'); "Try again" queued it
--     again (free: consume_credits is idempotent per reference); the reaper went by created_at,
--     which is the ORIGINAL job's, so on its next pass (every 10 minutes) it timed the rerun out
--     and refunded 1 more. Repeatable per job: one paid credit came back as many.
--   * a generate job whose narration was refunded (reference '<id>:narration') and that then got
--     stuck was refunded its full charge, narration included, a second time;
--   * a clips job that also paid for a long source (reference '<id>:length') got only the upfront
--     credit back from the reaper (an under-refund).
-- Now: owed = consumed under the job's id and, for a video job, its sub-references ('<id>:%'),
-- minus what was already given back under them (kinds 'refund' and 'admin_grant'), counting only
-- the job owner's own ledger rows; only that is granted, under the job's id, kind 'refund' (as before).
-- Re-review 2 (C7b): the first version of this file summed every account's rows under the id and the
-- ':%' sub-references for all three tables, so a user-written avatar_jobs row that reused the id of
-- a finished, paid video job was refunded that job's full charge. A row whose id is also in another
-- of the three tables is now never refunded. On its own this file leaves one case, which 0034 closes
-- by taking away the users' insert on avatar_jobs, video_jobs and clip_derivatives: a row reusing the
-- id of the user's OWN deleted, paid job (1 credit per job; the old reaper gave 7 in the same test).
-- So this file is safe to apply before 0034, and 0034 finishes the job.
-- Test: scripts/db-tests/reaper-attack-scenarios.sql (run by scripts/db-tests/run.sh).
-- The workers do the same sum over their own job's references before their own refunds
-- (worker/src/lib/credit-ledger.ts), so the order of the two no longer matters.
-- Signature, default and grants are unchanged (create or replace keeps the ACL: service_role only).
-- ============================================================

set lock_timeout = '5s';

create or replace function clipforge.reap_stuck_jobs(p_older_than interval default '01:00:00'::interval)
returns integer language plpgsql security definer set search_path to 'clipforge', 'public' as $$
declare
  r record;
  reaped integer := 0;
  owed integer;
begin
  for r in
    select id, user_id, 'video_jobs'::text as tbl from clipforge.video_jobs
    where status in ('queued','transcribing','scoring','rendering','planning','gathering','uploading')
      and finished_at is null
      and created_at < now() - p_older_than
    union all
    select id, user_id, 'avatar_jobs' from clipforge.avatar_jobs
    where status in ('queued','synthesizing_voice','lipsyncing','rendering')
      and finished_at is null
      and created_at < now() - p_older_than
    union all
    select id, user_id, 'clip_derivatives' from clipforge.clip_derivatives
    where status in ('queued','processing')
      and finished_at is null
      and created_at < now() - p_older_than
  loop
    if r.tbl = 'video_jobs' then
      update clipforge.video_jobs
        set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
        where id = r.id;
    elsif r.tbl = 'avatar_jobs' then
      update clipforge.avatar_jobs
        set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
        where id = r.id;
    else
      update clipforge.clip_derivatives
        set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
        where id = r.id;
    end if;

    -- Only what THIS job was charged (re-review 2, C7b): the job owner's own ledger rows, under the
    -- job's id, plus the ':length' / ':narration' sub-references for a video job only (avatar and
    -- translation charges have none). And nothing at all when the id also names a row in another of
    -- the three tables: the server makes every id with gen_random_uuid(), so a shared id is a row a
    -- user wrote to collect another job's charge (a finished, paid one).
    -- consume rows carry a negative amount, grants a positive one: owed is minus their sum.
    if (select count(*) from (
          select 1 from clipforge.video_jobs where id = r.id
          union all select 1 from clipforge.avatar_jobs where id = r.id
          union all select 1 from clipforge.clip_derivatives where id = r.id) same_id) = 1 then
      select coalesce(-sum(amount), 0) into owed
        from clipforge.credit_events
        where user_id = r.user_id
          and (reference = r.id::text or (r.tbl = 'video_jobs' and reference like r.id::text || ':%'))
          and kind in ('consume', 'refund', 'admin_grant');
    else
      owed := 0;
    end if;
    if owed > 0 then
      perform clipforge.grant_credits(r.user_id, owed, 'refund', 'stuck job auto-refund', r.id::text);
    end if;
    reaped := reaped + 1;
  end loop;

  return reaped;
end;
$$;

-- Checks (run after applying) -------------------------------------------------
-- Still callable only by service_role (expect exactly one row: service_role):
-- select grantee from information_schema.routine_privileges
--  where routine_schema = 'clipforge' and routine_name = 'reap_stuck_jobs' and grantee <> 'postgres';
--
-- The new body is in place (expect true):
-- select pg_get_functiondef('clipforge.reap_stuck_jobs(interval)'::regprocedure) like '%admin_grant%';
--
-- The re-review 2 body (owner's rows only, no refund for an id shared between tables; expect true):
-- select pg_get_functiondef('clipforge.reap_stuck_jobs(interval)'::regprocedure) like '%same_id%user_id = r.user_id%';
--
-- Jobs that were refunded more than they paid so far (read-only; for the owner's records, expect
-- few or none; each row is one double refund that happened before this file):
-- select reference_root, sum(amount) as net
--   from (select split_part(reference, ':', 1) as reference_root, amount from clipforge.credit_events
--          where kind in ('consume', 'refund', 'admin_grant') and reference ~ '^[0-9a-f-]{36}(:|$)') e
--  group by 1 having sum(amount) > 0 order by 2 desc limit 50;
