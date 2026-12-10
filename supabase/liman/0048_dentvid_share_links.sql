-- ============================================================
-- DentVideo: links for the waiting-room screen and for one video sent to a
-- patient (Liman). Additive only.
-- NOT applied automatically. Apply by hand after 0044 (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
-- It does not depend on 0043 or 0044.
--
-- dentvid_share_links: a link the clinic made in the app.
--   kind 'playlist'  one per clinic: a page that plays the clinic's APPROVED
--                    videos in a loop, for a waiting-room screen.
--   kind 'video'     one per video: a page with that one approved video, which
--                    the clinic sends to a patient itself (aftercare).
--
-- The address is "<id>.<signature>" (web/src/lib/dentvid/share-links.ts): the
-- id is this row's random uuid and the signature an HMAC of it with a server
-- secret, so a link cannot be guessed or built from a clinic or video id.
-- Nothing secret is stored here. Revoking a link sets revoked_at: its address
-- stops working at once and never works again; a new link is a new row.
--
-- The pages read only what they show: the clinic's logo and its approved
-- videos (title, file). They set no cookie, load no measurement script and
-- store nothing about the person watching; this table has no view count and
-- no visitor data on purpose.
--
-- Written ONLY by the API with the service role (clinic_id and owner_id from
-- the session, item_id from a video that owner can read); the owner may read
-- its own rows (RLS). There is no insert/update/delete policy.
--
-- Until this is applied the app keeps working: Settings shows no
-- "Waiting-room screen" card, videos have no "Link for a patient", and the
-- API answers "not available yet" (503).
-- ============================================================

create table if not exists public.dentvid_share_links (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('playlist', 'video')),
  -- The one video of a 'video' link; a playlist has none. Deleting the video removes its links.
  item_id     uuid references public.dentvid_items(id) on delete cascade,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  constraint dentvid_share_links_kind_item check ((kind = 'playlist' and item_id is null) or (kind = 'video' and item_id is not null))
);

-- One live playlist link per clinic, one live link per video: a second "create" returns the first.
create unique index if not exists dentvid_share_links_playlist_live on public.dentvid_share_links (clinic_id) where kind = 'playlist' and revoked_at is null;
create unique index if not exists dentvid_share_links_video_live on public.dentvid_share_links (item_id) where kind = 'video' and revoked_at is null;
create index if not exists dentvid_share_links_owner_idx on public.dentvid_share_links (owner_id);

alter table public.dentvid_share_links enable row level security;
revoke all on public.dentvid_share_links from anon;
revoke insert, update, delete, truncate, references, trigger on public.dentvid_share_links from authenticated;

drop policy if exists "dentvid share links self read" on public.dentvid_share_links;
create policy "dentvid share links self read" on public.dentvid_share_links for select using (auth.uid() = owner_id);

comment on table public.dentvid_share_links is
  'DentVideo: a clinic''s waiting-room playlist link and its per-video links for patients. No visitor data. Written only by the API with the service role.';

-- Checks (run after applying) ---------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname = 'dentvid_share_links';  -- t
-- select policyname, cmd from pg_policies where tablename = 'dentvid_share_links';  -- one row, cmd SELECT
-- select grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants
--  where table_name = 'dentvid_share_links' and grantee in ('anon', 'authenticated') group by grantee;
--   → authenticated SELECT only; no anon row
-- select indexname from pg_indexes where tablename = 'dentvid_share_links' order by 1;
--   → dentvid_share_links_owner_idx, dentvid_share_links_pkey, dentvid_share_links_playlist_live, dentvid_share_links_video_live
-- select count(*) from public.dentvid_share_links;  -- 0 right after applying: no link exists until a clinic makes one
-- The guards, inside a transaction that is rolled back (use a real clinic id, its owner and one of its video ids):
--   begin;
--   savepoint s;
--   insert into public.dentvid_share_links (clinic_id, owner_id, kind) values ('<clinic>', '<owner>', 'video');                  -- fails: a video link needs its video
--   rollback to savepoint s;
--   insert into public.dentvid_share_links (clinic_id, owner_id, kind, item_id) values ('<clinic>', '<owner>', 'playlist', '<item>');  -- fails: a playlist names no video
--   rollback to savepoint s;
--   insert into public.dentvid_share_links (clinic_id, owner_id, kind) values ('<clinic>', '<owner>', 'playlist');               -- ok
--   savepoint s;
--   insert into public.dentvid_share_links (clinic_id, owner_id, kind) values ('<clinic>', '<owner>', 'playlist');               -- fails: one live playlist link per clinic
--   rollback to savepoint s;
--   update public.dentvid_share_links set revoked_at = now() where clinic_id = '<clinic>' and kind = 'playlist';
--   insert into public.dentvid_share_links (clinic_id, owner_id, kind) values ('<clinic>', '<owner>', 'playlist');               -- ok: the old one is revoked
--   rollback;
-- Existing tables and rows are untouched: nothing else is altered here.
-- Then, as a real clinic: Settings → "Waiting-room screen" → "Create link"; open it in a private window: the
-- approved videos play in a loop, no header, no cookie banner. "Turn off link": the same address now says the
-- link is no longer active.
