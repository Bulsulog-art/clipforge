-- ============================================================
-- DentVideo: skip an upcoming week (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0046 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
-- It does not depend on 0046: either applies on its own.
--
-- dentvid_skip_weeks: one row per clinic and Monday the clinic asked us not
-- to make videos for (the clinic is closed, on holiday). For such a week the
-- weekly dispatch queues nothing, the worker makes nothing even if a job
-- reaches it, the watchdogs do not count it as late, and no replacement or
-- top-up is made: nothing is spent (worker/src/dentvid/skip-weeks.ts).
--
-- What it is NOT: a billing pause. The subscription (Dodo Payments, merchant
-- of record) keeps running and is charged as usual; a skipped week is not
-- credited, refunded or made later. The app says exactly that where the
-- clinic skips a week (web/src/content/dentvideo-week-options.ts).
--
-- The limits live in the API (web/src/lib/dentvid/skip-weeks.ts): only weeks
-- whose videos are not being made yet (after the current delivery week), at
-- most 6 weeks ahead, at most 4 skipped weeks at a time. The table adds its
-- own bound: week_of is a Monday, and one row per clinic and week.
--
-- Written ONLY by the API with the service role (clinic_id and owner_id from
-- the session); the owner may read its own rows (RLS). There is no
-- insert/update/delete policy, so a direct REST write with a user token is
-- refused. A clinic that starts paying again gets its weeks: the first-week
-- path removes its skips from that week on (web/src/lib/dentvid/week-job.ts).
--
-- Until this is applied the app keeps working: Settings shows no "Skip a
-- week" card, the API answers "not available yet" (503), and every week is
-- made as before.
-- ============================================================

create table if not exists public.dentvid_skip_weeks (
  clinic_id   uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  week_of     date not null check (extract(isodow from week_of) = 1),
  created_at  timestamptz not null default now(),
  primary key (clinic_id, week_of)
);

create index if not exists dentvid_skip_weeks_owner_idx on public.dentvid_skip_weeks (owner_id, week_of);
create index if not exists dentvid_skip_weeks_week_idx on public.dentvid_skip_weeks (week_of);

alter table public.dentvid_skip_weeks enable row level security;
revoke all on public.dentvid_skip_weeks from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_skip_weeks from authenticated;

drop policy if exists "dentvid skip weeks self read" on public.dentvid_skip_weeks;
create policy "dentvid skip weeks self read" on public.dentvid_skip_weeks for select using (auth.uid() = owner_id);

comment on table public.dentvid_skip_weeks is
  'DentVideo: weeks a clinic asked us not to make videos for. Not a billing pause: the subscription keeps running. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_skip_weeks';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_skip_weeks';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_skip_weeks' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_skip_weeks;  -- 0 right after applying: every clinic gets every week
-- The guards, inside a transaction that is rolled back (use a real clinic id and its owner):
--   begin;
--   savepoint s;
--   insert into public.dentvid_skip_weeks (clinic_id, owner_id, week_of) values ('<clinic>', '<owner>', '2026-12-16');  -- fails: not a Monday
--   rollback to savepoint s;
--   insert into public.dentvid_skip_weeks (clinic_id, owner_id, week_of) values ('<clinic>', '<owner>', '2026-12-21');  -- ok
--   savepoint s;
--   insert into public.dentvid_skip_weeks (clinic_id, owner_id, week_of) values ('<clinic>', '<owner>', '2026-12-21');  -- fails: that week is already skipped
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real paying clinic: Settings → "Skip a week", skip the week after next, reload: it is kept and
-- the card says the plan keeps running. On the Saturday before that Monday the dispatch log counts one clinic
-- fewer, and no job "week:<clinic>:<that Monday>" is queued.
