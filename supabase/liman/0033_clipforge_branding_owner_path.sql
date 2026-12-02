-- ============================================================
-- ClipForge: a branding row may only point at its own user's branding file (Liman).
-- NOT applied automatically. Review, then apply by hand (Liman SQL editor or psql)
-- and run the checks at the bottom. Idempotent; safe to run twice.
-- Same change for the cloud project: supabase/migrations/00033_clip_branding_owner_path.sql.
--
-- Why (PR #299 review, M2, security): clipforge.clip_branding is writable by its
-- user (policy "branding self all", 0017, plus the UPDATE grant to authenticated),
-- and logo_path is used with the SERVICE ROLE in three places: the worker signs
-- it and draws the image on the user's clips, GET /api/branding signs it and
-- returns the URL, DELETE /api/branding removes the object. A user could set
-- logo_path to any object in the private clipforge-faces bucket, other users'
-- face images included, and read it back or delete it.
--
-- The application checks the path in all three places since PR #308 (worker/src/lib/
-- branding-path.ts, web/src/lib/branding-path.ts). This constraint makes the row
-- itself unable to hold anything but `<user_id>/branding/<name>.<png|jpg|jpeg|webp>`,
-- which is what /api/branding/upload writes (`<user.id>/branding/logo.<ext>`).
--
-- NOT VALID: existing rows are not checked when it is added (new writes are).
-- Run the first check below; when it returns no rows, VALIDATE (last statement of
-- the checks). A row it returns was not written by the upload route: look at it
-- before deleting it.
-- ============================================================

-- Give up rather than queue behind a long transaction (and block the table's readers behind us).
set lock_timeout = '5s';
alter table clipforge.clip_branding drop constraint if exists clip_branding_logo_path_own;
alter table clipforge.clip_branding
  add constraint clip_branding_logo_path_own
  check (logo_path ~ ('^' || user_id::text || '/branding/[A-Za-z0-9_-]{1,64}\.(png|jpg|jpeg|webp)$'))
  not valid;

-- Checks (run after applying) -------------------------------------------------
-- Rows that would fail the guard (expect 0 rows; then validate below):
-- select user_id, logo_path from clipforge.clip_branding
--   where logo_path !~ ('^' || user_id::text || '/branding/[A-Za-z0-9_-]{1,64}\.(png|jpg|jpeg|webp)$');
--
-- The guard is there (expect 1 row, ending in NOT VALID until validated):
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'clipforge.clip_branding'::regclass and conname = 'clip_branding_logo_path_own';
--
-- It refuses another user's path and accepts the user's own. INSERTs for an existing profile
-- without a branding row (the table may hold no rows at all), each in a transaction that is rolled back:
-- begin;
--   insert into clipforge.clip_branding (user_id, logo_path)
--     select id, '00000000-0000-0000-0000-000000000000/faces/x.jpg' from clipforge.profiles
--     where id not in (select user_id from clipforge.clip_branding) limit 1;            -- ERROR 23514
-- rollback;
-- begin;
--   insert into clipforge.clip_branding (user_id, logo_path)
--     select id, id::text || '/branding/../x.png' from clipforge.profiles
--     where id not in (select user_id from clipforge.clip_branding) limit 1;            -- ERROR 23514
-- rollback;
-- begin;
--   insert into clipforge.clip_branding (user_id, logo_path)
--     select id, id::text || '/branding/logo.png' from clipforge.profiles
--     where id not in (select user_id from clipforge.clip_branding) limit 1;            -- INSERT 0 1
-- rollback;
--
-- When the first check returns no rows:
-- alter table clipforge.clip_branding validate constraint clip_branding_logo_path_own;
