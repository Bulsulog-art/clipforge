-- ============================================================
-- DentVideo: one replacement for a declined video (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0042 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
-- Numbered 0046 because PR #356 holds 0043-0045; it does not depend on them.
--
-- dentvid_replacements: when a dentist declines one of this week's videos,
-- the worker makes ONE new video on a different topic for the same week, so
-- the week stays at its size (worker/src/dentvid/replacement.ts,
-- web/src/lib/dentvid/replacement.ts).
--
--   source_item_id       the declined video. It is the primary key: a video
--                        is replaced at most once, whatever happens later
--                        (undo, decline again, a second tab).
--   slot                 1 or 2, unique per clinic and week: a clinic gets at
--                        most TWO replacements for one delivery week. The cap
--                        is this constraint, not a count made by the app, so
--                        two declines at the same moment cannot both take the
--                        last one. The worker's spend guard has the same cap
--                        (DENTVID_MAX_REPLACEMENTS_PER_CLINIC_WEEK).
--   replacement_item_id  the video that was made (status done). A replacement
--                        that is declined in turn is NOT replaced: the API and
--                        the worker both refuse a source that is itself a
--                        replacement, so there is no chain.
--   status / reason      queued → working → done | refused | failed.
--                        refused: 'checks' (the new video did not pass the
--                        reviews), 'no_plan', 'undone' (the decline was taken
--                        back before it ran), 'skipped' (the week is one the
--                        clinic skipped), 'not_possible'.
--                        failed: 'busy' (spend cap or provider down), 'technical'.
--
-- Written ONLY by the API and the worker with the service role (clinic_id and
-- owner_id from the declined video's own row); the owner may read its own rows
-- (RLS). There is no insert/update/delete policy, so a direct REST write with
-- a user token, which would skip the caps, is refused.
--
-- Until this is applied the app keeps working: a decline is a decline, no
-- replacement is offered or made, and nothing is spent.
-- ============================================================

create table if not exists public.dentvid_replacements (
  source_item_id       uuid primary key references public.dentvid_items(id) on delete cascade,
  clinic_id            uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id             uuid not null references auth.users(id) on delete cascade,
  -- The Monday the declined video (and so its replacement) belongs to.
  week_of              date not null check (extract(isodow from week_of) = 1),
  slot                 smallint not null check (slot in (1, 2)),
  status               text not null default 'queued' check (status in ('queued', 'working', 'done', 'refused', 'failed')),
  reason               text check (reason is null or reason in ('checks', 'no_plan', 'undone', 'skipped', 'not_possible', 'busy', 'technical')),
  replacement_item_id  uuid references public.dentvid_items(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  finished_at          timestamptz,
  constraint dentvid_replacements_week_slot unique (clinic_id, week_of, slot)
);

create index if not exists dentvid_replacements_owner_idx on public.dentvid_replacements (owner_id, week_of desc);
create index if not exists dentvid_replacements_made_idx on public.dentvid_replacements (replacement_item_id) where replacement_item_id is not null;

alter table public.dentvid_replacements enable row level security;
revoke all on public.dentvid_replacements from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_replacements from authenticated;

drop policy if exists "dentvid replacements self read" on public.dentvid_replacements;
create policy "dentvid replacements self read" on public.dentvid_replacements for select using (auth.uid() = owner_id);

comment on table public.dentvid_replacements is
  'DentVideo: one replacement video for a declined video, at most two per clinic and delivery week. Written only by the API and the worker with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_replacements';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_replacements';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_replacements' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_replacements;  -- 0 right after applying
-- The guards, inside a transaction that is rolled back (use three real video ids of ONE clinic, its id and its
-- owner). A failed statement aborts a transaction, so each insert has its own savepoint and every one runs:
--   begin;
--   savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item1>', '<clinic>', '<owner>', '2026-12-08', 1);  -- fails: not a Monday
--   rollback to savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item1>', '<clinic>', '<owner>', '2026-12-07', 3);  -- fails: slot
--   rollback to savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item1>', '<clinic>', '<owner>', '2026-12-07', 1);  -- ok
--   savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item1>', '<clinic>', '<owner>', '2026-12-07', 2);  -- fails: this video already has one (primary key)
--   rollback to savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item2>', '<clinic>', '<owner>', '2026-12-07', 1);  -- fails: slot 1 of that week is taken
--   rollback to savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item2>', '<clinic>', '<owner>', '2026-12-07', 2);  -- ok: the week's second
--   savepoint s;
--   insert into public.dentvid_replacements (source_item_id, clinic_id, owner_id, week_of, slot) values ('<item3>', '<clinic>', '<owner>', '2026-12-07', 2);  -- fails: the week's two are used
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real paying clinic: decline one of this week's videos; the card says a replacement is being made;
-- a few minutes later a new video on another topic is in the week, marked "Replacement". Decline that one too:
-- no further video is made for it.
