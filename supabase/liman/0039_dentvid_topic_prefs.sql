-- ============================================================
-- DentVideo: "Who chooses the topics?" (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0038 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- dentvid_topic_prefs: one row per clinic.
--   mode   'auto' (default)  DentVideo plans the week; up to 3 of the
--                            clinic's own topics are made first.
--          'own'             up to 5 of the clinic's topics fill the week
--                            first; DentVideo plans the rest.
--   avoid  up to 5 short phrases (2–60 characters) the weekly plan stays
--          away from.
--
-- Neither changes what a video may say. A topic the clinic picked or typed is
-- still a row in dentvid_topic_requests and goes through the strategist's
-- service and ad-rule filters and every reviewer; `avoid` only removes topics
-- from the plan (web/src/lib/dentvid/topic-prefs.ts,
-- worker/src/dentvid/topic-prefs.ts, worker/src/dental/strategist.ts).
--
-- Written ONLY by the API with the service role (clinic_id and owner_id from
-- the session); the owner may read its own row (RLS). There is no
-- insert/update/delete policy, so a direct REST write with a user token is
-- refused. A separate table, not dentvid_clinics.profile: the profile guard
-- (dentvid_profile_ok) lists the profile's keys and is left untouched.
--
-- Until this is applied the app keeps working: the topics card shows the
-- list of ideas and the free-text field but not the choice or the "leave
-- out" list, the API answers "not available yet" (503) to a change, and the
-- worker plans every week as before (auto, nothing left out).
-- ============================================================

create table if not exists public.dentvid_topic_prefs (
  clinic_id   uuid primary key references public.dentvid_clinics(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  mode        text not null default 'auto' check (mode in ('auto', 'own')),
  -- A JSON array of at most 5 strings; the API checks each one (2–60
  -- characters, plain text, no links), the size cap below bounds the row.
  avoid       jsonb not null default '[]'::jsonb
              check (jsonb_typeof(avoid) = 'array' and jsonb_array_length(avoid) <= 5 and pg_column_size(avoid) <= 2048),
  updated_at  timestamptz not null default now()
);

-- Every element of `avoid` is a string of 2–60 characters without control characters.
create or replace function public.dentvid_topic_avoid_ok(avoid jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(
    jsonb_typeof(e) = 'string'
    and char_length(e #>> '{}') between 2 and 60
    and (e #>> '{}') !~ '[[:cntrl:]]'
  ), true)
  from jsonb_array_elements(case when jsonb_typeof(avoid) = 'array' then avoid else '[]'::jsonb end) as e;
$$;

alter table public.dentvid_topic_prefs drop constraint if exists dentvid_topic_prefs_avoid_items;
alter table public.dentvid_topic_prefs add constraint dentvid_topic_prefs_avoid_items check (public.dentvid_topic_avoid_ok(avoid));

create index if not exists dentvid_topic_prefs_owner_idx on public.dentvid_topic_prefs (owner_id);

alter table public.dentvid_topic_prefs enable row level security;
revoke all on public.dentvid_topic_prefs from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_topic_prefs from authenticated;

drop policy if exists "dentvid topic prefs self read" on public.dentvid_topic_prefs;
create policy "dentvid topic prefs self read" on public.dentvid_topic_prefs for select using (auth.uid() = owner_id);

comment on table public.dentvid_topic_prefs is
  'DentVideo: who chooses a clinic''s weekly topics (auto / own) and the subjects to leave out. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_topic_prefs';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_topic_prefs';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_topic_prefs' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_topic_prefs;  -- 0 right after applying: every clinic is on the default
-- The guards, inside a transaction that is rolled back (use a real clinic id and its owner). A failed
-- statement aborts a transaction, so each insert has its own savepoint and every one of them runs:
--   begin;
--   savepoint s;
--   insert into public.dentvid_topic_prefs (clinic_id, owner_id, mode) values ('<clinic>', '<owner>', 'everything');      -- fails: mode check
--   rollback to savepoint s;
--   insert into public.dentvid_topic_prefs (clinic_id, owner_id, avoid) values ('<clinic>', '<owner>', '["x"]');            -- fails: avoid items
--   rollback to savepoint s;
--   insert into public.dentvid_topic_prefs (clinic_id, owner_id, avoid) values ('<clinic>', '<owner>', '["a1","a2","a3","a4","a5","a6"]');  -- fails: more than 5
--   rollback to savepoint s;
--   insert into public.dentvid_topic_prefs (clinic_id, owner_id, avoid) values ('<clinic>', '<owner>', '"Implants"');      -- fails: not an array
--   rollback to savepoint s;
--   insert into public.dentvid_topic_prefs (clinic_id, owner_id, mode, avoid) values ('<clinic>', '<owner>', 'own', '["Implants"]');  -- ok
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real clinic: open Settings, choose "I choose the topics", add a topic to leave out, reload: both are kept.
