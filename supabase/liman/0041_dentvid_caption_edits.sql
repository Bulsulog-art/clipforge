-- ============================================================
-- DentVideo: the clinic edits a video's Instagram and TikTok / Shorts text
-- in the panel (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0040 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- NUMBER: 0041 was free on origin/main when this was written (0040 was the
-- last). Another branch in flight ("change presets") may also take 0041; the
-- one merged second must be renumbered to 0042 before it is applied.
--
-- dentvid_caption_edits: at most one row per video.
--   instagram / short  the clinic's text for that field, or null where it
--                      kept ours. Our generated text stays where it was
--                      (dentvid_items.copy), so "Back to our text" only
--                      deletes the clinic's version.
--   base               which version of our text the edit was written
--                      against (lib/dentvid/caption-edit.ts captionBase). When
--                      a change request remakes the video and its text, the
--                      old edit no longer matches and is ignored.
--
-- Every saved text passed the same fixed ad-rule checks as ours (hard rules,
-- the clinic's country rules, Türkiye's steering check and required notice,
-- fear and pressure), in the API, before it is written. That is why the table
-- is written ONLY by the API with the service role (owner_id and clinic_id
-- from the video row the signed-in owner can read); the owner may read its own
-- rows (RLS). There is no insert/update/delete policy, so a direct REST write
-- with a user token, which would skip the checks, is refused.
--
-- Until this is applied the app keeps working: videos show our text with no
-- "Edit text" button, and the API answers "not available yet" (503).
-- ============================================================

create table if not exists public.dentvid_caption_edits (
  item_id     uuid primary key references public.dentvid_items(id) on delete cascade,
  clinic_id   uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  instagram   text check (instagram is null or char_length(instagram) between 1 and 2200),
  short       text check (short is null or char_length(short) between 1 and 2200),
  base        text not null check (base ~ '^[0-9a-f]{16}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- A row with nothing edited is deleted by the API, never kept.
  constraint dentvid_caption_edits_something check (instagram is not null or short is not null)
);

create index if not exists dentvid_caption_edits_owner_idx on public.dentvid_caption_edits (owner_id);
create index if not exists dentvid_caption_edits_clinic_idx on public.dentvid_caption_edits (clinic_id);

alter table public.dentvid_caption_edits enable row level security;
revoke all on public.dentvid_caption_edits from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_caption_edits from authenticated;

drop policy if exists "dentvid caption edits self read" on public.dentvid_caption_edits;
create policy "dentvid caption edits self read" on public.dentvid_caption_edits for select using (auth.uid() = owner_id);

comment on table public.dentvid_caption_edits is
  'DentVideo: a clinic''s own Instagram / TikTok text for one video, checked against the ad rules before it is saved. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_caption_edits';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_caption_edits';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_caption_edits' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select count(*) from public.dentvid_caption_edits;  -- 0 right after applying: every video shows our text
-- The guards, inside a transaction that is rolled back (use a real video id, its clinic and its owner). A failed
-- statement aborts a transaction, so each insert has its own savepoint and every one of them runs:
--   begin;
--   savepoint s;
--   insert into public.dentvid_caption_edits (item_id, clinic_id, owner_id, base) values ('<item>', '<clinic>', '<owner>', '0123456789abcdef');                 -- fails: nothing edited
--   rollback to savepoint s;
--   insert into public.dentvid_caption_edits (item_id, clinic_id, owner_id, instagram, base) values ('<item>', '<clinic>', '<owner>', repeat('a', 2201), '0123456789abcdef');  -- fails: too long
--   rollback to savepoint s;
--   insert into public.dentvid_caption_edits (item_id, clinic_id, owner_id, instagram, base) values ('<item>', '<clinic>', '<owner>', 'Hi', 'not-a-hash');      -- fails: base
--   rollback to savepoint s;
--   insert into public.dentvid_caption_edits (item_id, clinic_id, owner_id, instagram, base) values ('<item>', '<clinic>', '<owner>', 'Hi', '0123456789abcdef');  -- ok
--   rollback to savepoint s;
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real clinic: open a video, "Edit text", change a word, "Check and save", reload: the text is kept;
-- try "best dentist in town": refused with a sentence naming "best"; "Back to our text" brings ours back.
