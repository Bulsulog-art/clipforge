-- ============================================================
-- DentVideo: the email log for accounts that have no clinic yet (Liman).
-- Additive only.
-- NOT applied automatically. Apply by hand after 0044 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- dentvid_email_log (0005) keeps "which lifecycle email did this clinic
-- already get" with unique (clinic_id, kind), and clinic_id is NOT NULL. An
-- account that signed up but never saved a clinic has no clinic id, so its
-- two reminders (web/src/lib/dentvid/account-nudge.ts) cannot be deduped
-- there. This is the same log keyed by the account:
--
--   nudge_clinic_first   the reminder about a day after sign-up
--   nudge_clinic_last    the last reminder, about four days after sign-up
--   opt_out              the account unsubscribed from reminders
--
-- One row per (user_id, kind): the row is inserted BEFORE the send (the
-- claim) and deleted again if the send fails, exactly like dentvid_email_log.
-- No address and no content is stored. Deleting the account deletes its rows
-- (on delete cascade).
--
-- Service role only: RLS on, no policy, no grant to anon or authenticated.
--
-- Until this is applied the app keeps working: the hourly run reports
-- "migration missing" for these reminders and sends none; every other email
-- is unchanged.
-- ============================================================

create table if not exists public.dentvid_account_email_log (
  user_id  uuid not null references auth.users(id) on delete cascade,
  kind     text not null check (kind in ('nudge_clinic_first', 'nudge_clinic_last', 'opt_out')),
  sent_at  timestamptz not null default now(),
  primary key (user_id, kind)
);

alter table public.dentvid_account_email_log enable row level security;
revoke all on public.dentvid_account_email_log from anon, authenticated;

comment on table public.dentvid_account_email_log is
  'DentVideo: which reminders an account without a clinic already got, and whether it unsubscribed. No addresses or content. Service role only.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_account_email_log';  -- t
-- select count(*) from pg_policies where tablename = 'dentvid_account_email_log';            -- 0
-- select count(*) from information_schema.role_table_grants
--  where table_name = 'dentvid_account_email_log' and grantee in ('anon', 'authenticated');  -- 0
-- select count(*) from public.dentvid_account_email_log;                                     -- 0 right after applying
-- The guards, inside a transaction that is rolled back (use a real user id):
--   begin;
--   savepoint s;
--   insert into public.dentvid_account_email_log (user_id, kind) values ('<user>', 'welcome');             -- fails: kind
--   rollback to savepoint s;
--   insert into public.dentvid_account_email_log (user_id, kind) values ('<user>', 'nudge_clinic_first');  -- ok
--   insert into public.dentvid_account_email_log (user_id, kind) values ('<user>', 'nudge_clinic_first');  -- fails: already claimed
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- dentvid_email_sends (0010) records these sends with clinic_id null; its kind check ('^[a-z_]{3,40}$') accepts both kinds:
--   select 'nudge_clinic_first' ~ '^[a-z_]{3,40}$', 'nudge_clinic_last' ~ '^[a-z_]{3,40}$';  -- t, t
