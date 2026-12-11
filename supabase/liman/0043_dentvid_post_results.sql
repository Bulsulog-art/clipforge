-- ============================================================
-- DentVideo: the numbers a clinic types in for a posted video (Liman).
-- Additive only.
-- NOT applied automatically. Apply by hand after 0042 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- dentvid_post_results: at most one row per video.
--   views     how many views the clinic saw for the video in Instagram,
--             TikTok or wherever it posted it, typed in by hand.
--   mentions  optional: how many patients mentioned the video, as the clinic
--             counted them.
--
-- DentVideo never reads these from a social account; there is no connection
-- to one. They are the clinic's own numbers and are shown back only to that
-- clinic: on the video's card and in its monthly summary email
-- (web/src/lib/dentvid/post-results.ts). They are never compared with
-- another clinic's and no benchmark is computed from them.
--
-- Written ONLY by the API with the service role (owner_id and clinic_id from
-- the video row the signed-in owner can read); the owner may read its own
-- rows (RLS). There is no insert/update/delete policy, so a direct REST write
-- with a user token is refused. Deleting the video, the clinic or the account
-- deletes the row (on delete cascade).
--
-- Until this is applied the app keeps working: a posted video shows no "Add
-- results", the API answers "not available yet" (503), and the monthly summary
-- is exactly what it was.
-- ============================================================

create table if not exists public.dentvid_post_results (
  item_id     uuid primary key references public.dentvid_items(id) on delete cascade,
  clinic_id   uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  views       integer not null check (views between 0 and 1000000000),
  mentions    integer check (mentions is null or mentions between 0 and 100000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists dentvid_post_results_owner_idx on public.dentvid_post_results (owner_id);
create index if not exists dentvid_post_results_clinic_idx on public.dentvid_post_results (clinic_id);

alter table public.dentvid_post_results enable row level security;
revoke all on public.dentvid_post_results from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_post_results from authenticated;

drop policy if exists "dentvid post results self read" on public.dentvid_post_results;
create policy "dentvid post results self read" on public.dentvid_post_results for select using (auth.uid() = owner_id);

comment on table public.dentvid_post_results is
  'DentVideo: views (and optionally patient mentions) a clinic typed in for one of its posted videos. Never read from a social account. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_post_results';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_post_results';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_post_results' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_post_results;  -- 0 right after applying
-- The guards, inside a transaction that is rolled back (use a real video id, its clinic and its owner). A failed
-- statement aborts a transaction, so each insert has its own savepoint and every one of them runs:
--   begin;
--   savepoint s;
--   insert into public.dentvid_post_results (item_id, clinic_id, owner_id, views) values ('<item>', '<clinic>', '<owner>', -1);            -- fails: views
--   rollback to savepoint s;
--   insert into public.dentvid_post_results (item_id, clinic_id, owner_id, views) values ('<item>', '<clinic>', '<owner>', 1000000001);    -- fails: views
--   rollback to savepoint s;
--   insert into public.dentvid_post_results (item_id, clinic_id, owner_id, views, mentions) values ('<item>', '<clinic>', '<owner>', 10, -1);  -- fails: mentions
--   rollback to savepoint s;
--   insert into public.dentvid_post_results (item_id, clinic_id, owner_id, views, mentions) values ('<item>', '<clinic>', '<owner>', 1200, 3); -- ok
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real clinic: tick a video as posted, "Add results", type 1200, "Save results", reload: the number is kept;
-- "Remove results" clears it.
