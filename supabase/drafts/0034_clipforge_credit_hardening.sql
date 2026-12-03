-- ============================================================
-- ClipForge: credit ledger per run, user-scoped idempotency, narrower client
-- writes (Liman). DRAFT for supabase/liman/0034_clipforge_credit_hardening.sql.
--
-- It is here, not in supabase/liman/, because the ClipForge round of
-- 2026-12-03 did not touch that folder. Review it, move it there, then apply
-- by hand (Liman SQL editor or psql) and run the checks at the bottom.
-- Idempotent; safe to run twice. Nothing here changes an existing row.
--
-- 1. reap_stuck_jobs (CF-COST-1 follow-up). The worker now charges a clips
--    job per run: `<job id>` for the first run, `<job id>:run2`, `:run3` ...
--    after a refunded failure, and `<ref>:length` for a long source's extra
--    credits (worker/src/clip-credits.ts). The reaper only looked at
--    reference = id and refunded every consume ever made under it, even one
--    the worker had already given back. It now refunds, per reference of the
--    job, what was consumed minus what was already granted back, scoped to
--    the job's own user.
-- 2. consume_credits / grant_credits idempotency (CF-SEC-5). The "already
--    charged / already granted" check matched the reference across ALL users.
--    Another account's event with the same reference string made a charge
--    silently free (consume) or a grant silently skipped. Now scoped to
--    p_user_id. EXECUTE stays service_role only (0017), re-asserted below.
-- 3. video_jobs inserts (CF-SEC-2). Every job is created by the web routes
--    with the service role (api/jobs, api/jobs/upload, api/generate, remix,
--    direct-upload/complete). A signed-in user could still insert a row
--    through PostgREST ("job self insert" + INSERT grant) with any
--    storage_path / source_url / source_asset_paths, which the worker then
--    read with the service role on a retry. The policy and the grant go.
--    The iOS app only reads video_jobs (ios/ClipForge/API.swift,
--    JobProgressService.swift).
-- 4. clips updates (CF-SEC-3). The "clip self update" policy let a user
--    rewrite any column of their own clip, job_id and storage_path included
--    (remix then followed job_id to another user's source). The only client
--    write is is_favorite (api/clips/[clipId]/favorite, api/clips/
--    bulk-favorite, both with the user's own client). Table-level UPDATE is
--    revoked first, then granted on is_favorite alone: a column REVOKE by
--    itself does nothing while the table grant exists.
--
-- Already done on Liman by 0017, so not repeated: profiles column grants
-- (CF-COST-2a: authenticated may update only display_name, avatar_url,
-- niche, brand_color, push_preferences) and EXECUTE on the credit functions
-- and reap_stuck_jobs for service_role only.
-- ============================================================

set lock_timeout = '5s';

-- ---------- 1. what a job still owes back ----------
-- Per reference of the job (`<base>`, `<base>:runN`, either with `:length`),
-- consumed minus already granted back, for this user only.
create or replace function clipforge.refund_open_job_charges(p_user_id uuid, p_base text, p_reason text)
returns integer language plpgsql security definer set search_path to 'clipforge', 'public' as $$
declare
  c record;
  total integer := 0;
begin
  for c in
    select reference,
           coalesce(-sum(amount) filter (where kind = 'consume'), 0)
             - coalesce(sum(amount) filter (where kind in ('refund', 'admin_grant')), 0) as owed
    from clipforge.credit_events
    where user_id = p_user_id
      and (reference = p_base or reference ~ ('^' || p_base || '(:run[0-9]+)?(:length)?$'))
    group by reference
  loop
    if c.owed > 0 then
      perform clipforge.grant_credits(p_user_id, c.owed, 'refund', p_reason, c.reference);
      total := total + c.owed;
    end if;
  end loop;
  return total;
end;
$$;

create or replace function clipforge.reap_stuck_jobs(p_older_than interval default '01:00:00'::interval)
returns integer language plpgsql security definer set search_path to 'clipforge', 'public' as $$
declare
  r record;
  reaped integer := 0;
begin
  for r in
    select id, user_id from clipforge.video_jobs
    where status in ('queued','transcribing','scoring','rendering','planning','gathering','uploading')
      and finished_at is null
      and created_at < now() - p_older_than
  loop
    update clipforge.video_jobs
      set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
      where id = r.id;
    perform clipforge.refund_open_job_charges(r.user_id, r.id::text, 'stuck job auto-refund');
    reaped := reaped + 1;
  end loop;

  for r in
    select id, user_id from clipforge.avatar_jobs
    where status in ('queued','synthesizing_voice','lipsyncing','rendering')
      and finished_at is null
      and created_at < now() - p_older_than
  loop
    update clipforge.avatar_jobs
      set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
      where id = r.id;
    perform clipforge.refund_open_job_charges(r.user_id, r.id::text, 'stuck job auto-refund');
    reaped := reaped + 1;
  end loop;

  for r in
    select id, user_id from clipforge.clip_derivatives
    where status in ('queued','processing')
      and finished_at is null
      and created_at < now() - p_older_than
  loop
    update clipforge.clip_derivatives
      set status = 'failed', error_message = 'Timed out — please try again', finished_at = now()
      where id = r.id;
    perform clipforge.refund_open_job_charges(r.user_id, r.id::text, 'stuck job auto-refund');
    reaped := reaped + 1;
  end loop;

  return reaped;
end;
$$;

-- ---------- 2. idempotency per user ----------
create or replace function clipforge.grant_credits(p_user_id uuid, p_amount integer, p_kind clipforge.credit_event_kind, p_reason text default null, p_reference text default null, p_metadata jsonb default '{}'::jsonb)
returns integer language plpgsql security definer set search_path to 'clipforge', 'public' as $$
declare
  new_balance integer;
begin
  if p_amount <= 0 then
    raise exception 'grant_credits requires positive amount';
  end if;

  if p_reference is not null then
    if exists (
      select 1 from clipforge.credit_events
      where user_id = p_user_id and reference = p_reference and kind = p_kind
    ) then
      return (select credits_balance from clipforge.profiles where id = p_user_id);
    end if;
  end if;

  update clipforge.profiles
  set credits_balance = credits_balance + p_amount,
      credits_lifetime_purchased = case
        when p_kind in ('purchase','subscription_grant') then credits_lifetime_purchased + p_amount
        else credits_lifetime_purchased
      end
  where id = p_user_id
  returning credits_balance into new_balance;

  if new_balance is null then
    raise exception 'profile not found: %', p_user_id;
  end if;

  insert into clipforge.credit_events (user_id, kind, amount, reason, reference, metadata, balance_after)
  values (p_user_id, p_kind, p_amount, p_reason, p_reference, p_metadata, new_balance);

  return new_balance;
end;
$$;

create or replace function clipforge.consume_credits(p_user_id uuid, p_amount integer, p_reason text default null, p_reference text default null)
returns integer language plpgsql security definer set search_path to 'clipforge', 'public' as $$
declare
  new_balance integer;
begin
  if p_amount <= 0 then
    raise exception 'consume_credits requires positive amount';
  end if;

  -- A BullMQ retry of the same run must not charge twice (this user's own
  -- events only).
  if p_reference is not null then
    if exists (
      select 1 from clipforge.credit_events
      where user_id = p_user_id and reference = p_reference and kind = 'consume'
    ) then
      return (select credits_balance from clipforge.profiles where id = p_user_id);
    end if;
  end if;

  update clipforge.profiles
  set credits_balance = credits_balance - p_amount,
      credits_lifetime_consumed = credits_lifetime_consumed + p_amount
  where id = p_user_id
    and credits_balance >= p_amount
  returning credits_balance into new_balance;

  if new_balance is null then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;

  insert into clipforge.credit_events (user_id, kind, amount, reason, reference, balance_after)
  values (p_user_id, 'consume', -p_amount, p_reason, p_reference, new_balance);

  return new_balance;
end;
$$;

revoke all on function clipforge.refund_open_job_charges(uuid, text, text) from public, anon, authenticated;
revoke all on function clipforge.reap_stuck_jobs(interval) from public, anon, authenticated;
revoke all on function clipforge.grant_credits(uuid, integer, clipforge.credit_event_kind, text, text, jsonb) from public, anon, authenticated;
revoke all on function clipforge.consume_credits(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function clipforge.refund_open_job_charges(uuid, text, text) to service_role;
grant execute on function clipforge.reap_stuck_jobs(interval) to service_role;
grant execute on function clipforge.grant_credits(uuid, integer, clipforge.credit_event_kind, text, text, jsonb) to service_role;
grant execute on function clipforge.consume_credits(uuid, integer, text, text) to service_role;

-- ---------- 3. no client inserts into video_jobs ----------
drop policy if exists "job self insert" on clipforge.video_jobs;
revoke insert on clipforge.video_jobs from authenticated, anon;

-- ---------- 4. clips: a client may change is_favorite only ----------
revoke update on clipforge.clips from authenticated, anon;
grant update (is_favorite) on clipforge.clips to authenticated;

-- Checks (run after applying) -------------------------------------------------
-- No client function access (expect 0 rows):
-- select p.proname, r.rolname from pg_proc p
--   join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'clipforge'
--   cross join (values ('anon'), ('authenticated')) as r(rolname)
--   where p.proname in ('consume_credits','grant_credits','reap_stuck_jobs','refund_open_job_charges')
--     and has_function_privilege(r.rolname, p.oid, 'execute');
--
-- video_jobs: no insert for clients, policy gone (expect false, false, 0):
-- select has_table_privilege('authenticated', 'clipforge.video_jobs', 'insert'),
--        has_table_privilege('anon', 'clipforge.video_jobs', 'insert'),
--        (select count(*) from pg_policies where schemaname = 'clipforge' and tablename = 'video_jobs' and policyname = 'job self insert');
--
-- clips: is_favorite only (expect true, false, false):
-- select has_column_privilege('authenticated', 'clipforge.clips', 'is_favorite', 'update'),
--        has_column_privilege('authenticated', 'clipforge.clips', 'job_id', 'update'),
--        has_column_privilege('authenticated', 'clipforge.clips', 'storage_path', 'update');
--
-- Existing rows untouched (compare with the same counts taken before applying):
-- select count(*), coalesce(sum(amount), 0) from clipforge.credit_events;
-- select status, count(*) from clipforge.video_jobs group by status order by status;
--
-- refund_open_job_charges nets out earlier refunds. In a transaction that is
-- rolled back, for one existing profile: a charge, its refund, a second-run
-- charge; the call must refund 1 (the :run2 charge) and nothing else.
-- begin;
--   select clipforge.consume_credits(id, 1, 'check', 'cf-check-0034') from clipforge.profiles where credits_balance >= 2 limit 1;
--   select clipforge.grant_credits(user_id, 1, 'admin_grant', 'check', 'cf-check-0034') from clipforge.credit_events where reference = 'cf-check-0034' limit 1;
--   select clipforge.consume_credits(user_id, 1, 'check', 'cf-check-0034:run2') from clipforge.credit_events where reference = 'cf-check-0034' limit 1;
--   select clipforge.refund_open_job_charges(user_id, 'cf-check-0034', 'check') from clipforge.credit_events where reference = 'cf-check-0034' limit 1;  -- 1
--   select clipforge.refund_open_job_charges(user_id, 'cf-check-0034', 'check') from clipforge.credit_events where reference = 'cf-check-0034' limit 1;  -- 0
-- rollback;
