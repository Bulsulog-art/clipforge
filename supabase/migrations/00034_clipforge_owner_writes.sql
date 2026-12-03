-- ============================================================
-- ClipForge: the rows the worker trusts are no longer writable by their own user (cloud project).
-- NOT applied automatically. Only if ClipForge still runs on the cloud project: review, then
-- apply by hand (the project's SQL editor) and run the checks at the bottom. Idempotent.
-- Same change for Liman: supabase/liman/0034_clipforge_owner_writes.sql. The cloud's 00001
-- granted every privilege to anon as well as authenticated, so both are revoked below.
--
-- Why (security round 2026-12-03, C1–C3; docs/SECURITY.md): 00001 lets a signed-in user
-- write rows that the web app and the worker later read with the SERVICE ROLE, which
-- ignores row-level security:
--   * clipforge.clips       policy "clip self update" + the table-wide UPDATE grant: every
--                           column, storage_path and job_id included. A user pointed their own
--                           clip at another account's job (remix: the victim's private source
--                           video was clipped into the attacker's account) or rendered file
--                           (translate, publish: the victim's video came back captioned, or was
--                           posted to the attacker's social account).
--   * clipforge.video_jobs  policy "job self insert": any row, any storage_path or source_url,
--                           as long as user_id is the caller's. "Try again" queued it: another
--                           account's raw upload, or any link at all past POST /api/jobs's
--                           YouTube/TikTok allow-list, straight to yt-dlp on our server.
--   * clipforge.clip_derivatives / publishes  policies "derivative self all" / "publish self all":
--                           source_clip_id / clip_id could name another account's clip.
--   * clipforge.avatar_jobs policy "avatar_job self insert" (security round 2026-12-03, re-review 2,
--                           C7b): any row with an id, status and created_at of the user's choosing.
--                           The stuck-job reaper refunds under the id of every 'queued' row older
--                           than an hour, so a row reusing the id of a finished, PAID clips or
--                           generate job got that job's charge back (12 credits for 4 rows in
--                           scripts/db-tests/reaper-attack-scenarios.sql). Nothing writes
--                           avatar_jobs any more (the avatar queue was removed; the web only
--                           reads it for the account export, with the service role).
-- The application checks all of this since the same round (worker/src/lib/clipforge-ownership.ts,
-- web/src/lib/retry-job.ts, the remix route), so the fix does not depend on this file. This
-- file removes the cause: nothing in the clients writes these columns.
--
-- What the clients do (checked 2026-12-03): the iOS app (ios/ClipForge/API.swift) and the web
-- pages only READ these four tables; the web's favourite routes update clips.is_favorite with
-- the user's own session; every other write is an API route or the worker, with the service role.
-- Deleting one's own clips and jobs stays allowed (no file is removed by it).
--
-- After this:
--   clips             authenticated: select, delete, and update of is_favorite only
--   video_jobs        authenticated: select, delete (no insert, no update)
--   clip_derivatives  authenticated: select only
--   publishes         authenticated: select only
--   avatar_jobs       authenticated: select, delete (no insert, no update)
-- ============================================================

-- Give up rather than queue behind a long transaction (and block the table's readers behind us).
set lock_timeout = '5s';

-- clips: a column grant alone does nothing while the table-wide UPDATE grant stands, so revoke
-- the table privilege first, then grant the one column the app writes as the user.
revoke insert, update on clipforge.clips from authenticated, anon;
grant update (is_favorite) on clipforge.clips to authenticated;

-- video_jobs: jobs are created only by the API routes (service role), after their checks.
drop policy if exists "job self insert" on clipforge.video_jobs;
revoke insert, update on clipforge.video_jobs from authenticated, anon;

-- clip_derivatives: read only for the owner.
drop policy if exists "derivative self all" on clipforge.clip_derivatives;
drop policy if exists "derivative self read" on clipforge.clip_derivatives;
create policy "derivative self read" on clipforge.clip_derivatives
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on clipforge.clip_derivatives from authenticated, anon;

-- publishes: read only for the owner.
drop policy if exists "publish self all" on clipforge.publishes;
drop policy if exists "publish self read" on clipforge.publishes;
create policy "publish self read" on clipforge.publishes
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on clipforge.publishes from authenticated, anon;

-- avatar_jobs: no client creates or changes these (C7b above). With this, the reaper (00035) sees only
-- rows the server wrote.
drop policy if exists "avatar_job self insert" on clipforge.avatar_jobs;
revoke insert, update on clipforge.avatar_jobs from authenticated, anon;

-- The cloud's 00001 default privileges gave anon and authenticated ALL on these tables (TRUNCATE,
-- REFERENCES and TRIGGER too, which row-level security does not filter). Liman's 0017 never granted
-- them; this brings the cloud to the same set: nothing for anon, and for authenticated only what
-- is listed in the header.
revoke all on clipforge.clips, clipforge.video_jobs, clipforge.clip_derivatives, clipforge.publishes, clipforge.avatar_jobs from anon;
revoke truncate, references, trigger on clipforge.clips, clipforge.video_jobs, clipforge.clip_derivatives, clipforge.publishes, clipforge.avatar_jobs from authenticated;

-- RLS is already on for all four tables (00001; clip_derivatives since 00003); nothing to change there.

-- Checks (run after applying) -------------------------------------------------
-- Table privileges left to the app's roles (expect: avatar_jobs DELETE, SELECT; clips DELETE, SELECT;
-- clip_derivatives SELECT; publishes SELECT; video_jobs DELETE, SELECT — all for authenticated,
-- nothing for anon):
-- select table_name, grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'clipforge' and table_name in ('avatar_jobs', 'clips', 'video_jobs', 'clip_derivatives', 'publishes')
--    and grantee in ('anon', 'authenticated') order by 1, 2, 3;
--
-- The one column a user may update on clips (expect exactly 1 row: is_favorite):
-- select column_name from information_schema.column_privileges
--  where table_schema = 'clipforge' and table_name = 'clips' and grantee = 'authenticated' and privilege_type = 'UPDATE';
--
-- Policies (expect for clip_derivatives / publishes only the "self read" SELECT policy, and no
-- "job self insert" or "avatar_job self insert"):
-- select tablename, policyname, cmd from pg_policies
--  where schemaname = 'clipforge' and tablename in ('avatar_jobs', 'clips', 'video_jobs', 'clip_derivatives', 'publishes') order by 1, 2;
--
-- As a user (claims set first as postgres, then the role switched; every block is rolled back):
-- begin;
--   select set_config('request.jwt.claims', json_build_object('sub', (select user_id from clipforge.clips limit 1), 'role', 'authenticated')::text, true);
--   set local role authenticated;
--   update clipforge.clips set is_favorite = is_favorite where user_id = auth.uid();   -- UPDATE n (still allowed)
--   update clipforge.clips set job_id = job_id where user_id = auth.uid();             -- ERROR 42501 permission denied
-- rollback;
-- begin;
--   select set_config('request.jwt.claims', json_build_object('sub', (select id from clipforge.profiles limit 1), 'role', 'authenticated')::text, true);
--   set local role authenticated;
--   insert into clipforge.video_jobs (user_id, source_type, status) values (auth.uid(), 'upload', 'failed');   -- ERROR 42501
-- rollback;
-- begin;
--   select set_config('request.jwt.claims', json_build_object('sub', (select id from clipforge.profiles limit 1), 'role', 'authenticated')::text, true);
--   set local role authenticated;
--   insert into clipforge.avatar_jobs (user_id, script, voice_id, custom_image_path) values (auth.uid(), 'ten chars!!', 'v', 'x');   -- ERROR 42501
-- rollback;
--
-- Then, from the app: mark a clip as favourite (web and iPhone), start an upload job, a remix,
-- a translation and a publish: each still works (they write with the service role).
