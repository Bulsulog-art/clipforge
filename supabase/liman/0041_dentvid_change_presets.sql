-- ============================================================
-- DentVideo: one-tap choices on a change request (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0040 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- Number: 0041 was free on origin/main when this was written. A parallel
-- branch ("caption edit") may also add a 0041; whichever merges second
-- renames its file to the next free number. The two files touch different
-- things, so their order does not matter.
--
-- "Ask for a change" gets four choices next to the note: shorter, calmer
-- tone, other voice, different photos (web lib/dentvid/clinic-requests.ts,
-- worker dental/change-presets.ts). Any mix, with or without a note, is ONE
-- request: one row, counted once against the week's three changes, exactly
-- as before. So:
--
-- 1. dentvid_change_requests.presets: the choices, as text codes.
-- 2. The note may now be empty, but only when at least one choice is made.
--    A row without choices keeps the old rule (3–300 characters).
--
-- RLS is unchanged: owners read their own rows, only the API and the worker
-- (service role) write. Existing rows all pass the new check: their presets
-- are '{}' and their notes already had 3–300 characters.
--
-- Until this is applied: a change with only a note works exactly as before;
-- a change with a choice is answered "Quick changes aren't available yet"
-- (code presets_unavailable) and nothing is stored or counted. The worker
-- reads requests without the column as having no choices.
-- Deploy order: this file first is best; web and worker tolerate it missing.
-- ============================================================

alter table public.dentvid_change_requests add column if not exists presets text[] not null default '{}';

-- Known choices only, at most four (the API refuses anything else and stores each once;
-- a check constraint cannot hold the subquery a "distinct" rule would need).
alter table public.dentvid_change_requests drop constraint if exists dentvid_change_requests_presets_check;
alter table public.dentvid_change_requests add constraint dentvid_change_requests_presets_check
  check (
    presets <@ array['shorter', 'calmer', 'voice', 'photos']::text[]
    and cardinality(presets) <= 4
  );

-- The note: 3–300 characters as before, or empty when a choice carries the request.
alter table public.dentvid_change_requests drop constraint if exists dentvid_change_requests_note_check;
alter table public.dentvid_change_requests add constraint dentvid_change_requests_note_check
  check (
    note !~ '[[:cntrl:]]'
    and (char_length(note) between 3 and 300 or (note = '' and cardinality(presets) > 0))
  );

comment on column public.dentvid_change_requests.presets is
  'One-tap choices on a change request: shorter, calmer, voice (the other narrator, this video only), photos (other library photos). Written by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select column_name, data_type, column_default, is_nullable from information_schema.columns
--  where table_name = 'dentvid_change_requests' and column_name = 'presets';
--   → presets | ARRAY | '{}'::text[] | NO
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--  where conrelid = 'public.dentvid_change_requests'::regclass and conname in ('dentvid_change_requests_note_check', 'dentvid_change_requests_presets_check');
--   → 2 rows
-- Existing rows still pass (both must be 0):
-- select count(*) from public.dentvid_change_requests where cardinality(presets) > 0;
-- select count(*) from public.dentvid_change_requests where char_length(note) not between 3 and 300;
-- RLS unchanged:
-- select relrowsecurity from pg_class where relname = 'dentvid_change_requests';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_change_requests';  -- one row, SELECT
-- select string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_change_requests' and grantee in ('anon', 'authenticated');  -- SELECT only
-- Then, as a real clinic: ask for a change with a note only (works as before), then with "Shorter" only.
