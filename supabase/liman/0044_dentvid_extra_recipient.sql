-- ============================================================
-- DentVideo: a second recipient for the Monday email (Liman).
-- Additive only.
-- NOT applied automatically. Apply by hand after 0043 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- dentvid_extra_recipients: at most one row per clinic.
--   email         the address the clinic's owner typed in Settings (usually
--                 the team member who posts), stored lower case.
--   status        'pending' until the holder of the address pressed the
--                 button on the page its confirmation link opens; only a
--                 'confirmed' address gets the Monday email.
--   requested_at  when the owner asked; the confirmation link works for 14
--                 days from here (web/src/lib/dentvid/extra-recipient.ts).
--
-- This is a third person's email address. It is used for exactly two things:
-- the one confirmation email, and, after confirmation, a copy of the clinic's
-- "your videos are ready" email. Every one of those emails carries a link
-- that stops them, and stopping DELETES the row. The owner removing or
-- changing the address also deletes or replaces it. Deleting the clinic or
-- the account deletes it (on delete cascade).
--
-- Written ONLY by the API with the service role; the owner may read its own
-- row (RLS). There is no insert/update/delete policy, so a direct REST write
-- with a user token is refused.
--
-- Until this is applied the app keeps working: Settings does not show the
-- card, the API answers "not available yet" (503), and the Monday email goes
-- to the owner exactly as before.
-- ============================================================

create table if not exists public.dentvid_extra_recipients (
  clinic_id     uuid primary key references public.dentvid_clinics(id) on delete cascade,
  owner_id      uuid not null references auth.users(id) on delete cascade,
  email         text not null check (email = lower(email) and char_length(email) between 6 and 254 and email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$'),
  status        text not null default 'pending' check (status in ('pending', 'confirmed')),
  requested_at  timestamptz not null default now(),
  confirmed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  constraint dentvid_extra_recipients_confirmed_at check ((status = 'confirmed') = (confirmed_at is not null))
);

create index if not exists dentvid_extra_recipients_owner_idx on public.dentvid_extra_recipients (owner_id);

alter table public.dentvid_extra_recipients enable row level security;
revoke all on public.dentvid_extra_recipients from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_extra_recipients from authenticated;

drop policy if exists "dentvid extra recipients self read" on public.dentvid_extra_recipients;
create policy "dentvid extra recipients self read" on public.dentvid_extra_recipients for select using (auth.uid() = owner_id);

comment on table public.dentvid_extra_recipients is
  'DentVideo: the one extra address a clinic chose for its Monday email. Gets nothing until confirmed by its holder; stopping deletes the row. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_extra_recipients';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_extra_recipients';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_extra_recipients' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_extra_recipients;  -- 0 right after applying
-- The guards, inside a transaction that is rolled back (use a real clinic id and its owner). A failed statement
-- aborts a transaction, so each insert has its own savepoint and every one of them runs:
--   begin;
--   savepoint s;
--   insert into public.dentvid_extra_recipients (clinic_id, owner_id, email) values ('<clinic>', '<owner>', 'Team@Example.com');   -- fails: not lower case
--   rollback to savepoint s;
--   insert into public.dentvid_extra_recipients (clinic_id, owner_id, email) values ('<clinic>', '<owner>', 'a@b.co, c@d.co');     -- fails: not one address
--   rollback to savepoint s;
--   insert into public.dentvid_extra_recipients (clinic_id, owner_id, email, status) values ('<clinic>', '<owner>', 'team@example.com', 'confirmed');  -- fails: confirmed without confirmed_at
--   rollback to savepoint s;
--   insert into public.dentvid_extra_recipients (clinic_id, owner_id, email) values ('<clinic>', '<owner>', 'team@example.com');   -- ok, status pending
--   insert into public.dentvid_extra_recipients (clinic_id, owner_id, email) values ('<clinic>', '<owner>', 'other@example.com');  -- fails: one row per clinic
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real clinic: Settings, add an address you own, open the confirmation email, press the button; the card
-- says "confirmed". The next "videos ready" email also arrives there, with a stop link; pressing it removes the address.
