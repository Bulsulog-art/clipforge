-- ============================================================
-- DentVideo: logos are no longer uploaded straight to storage with the user's own token (Liman).
-- NOT applied automatically. Requires 0008 and 0020. Apply by hand (Liman SQL editor or psql)
-- after the web deploy, then run the checks at the bottom. Idempotent; safe to run twice.
-- Changes no data: objects already stored are not touched (an INSERT policy is checked only when a
-- row is inserted).
--
-- Why (security round 2026-12-03, D1b; docs/SECURITY.md): D1 made POST /api/dentvideo/logo count
-- the owner's folder again after the file lands, so parallel uploads cannot pass the storage quota
-- (unpaid: 20 files, 50 MB). The 0020 insert policy still let a signed-in DentVideo account upload a
-- logo (up to 5 MB) straight to storage with its own token, and there the quota
-- (dentvid_storage_within_quota) is checked against what is ALREADY stored: uploads sent at once all
-- pass it. A script with a free account could store several times its quota per account that way,
-- bypassing the route's re-count and its 30-per-10-minutes limit.
--
-- No client uploads logos that way (checked 2026-12-03): the web sends logos through POST
-- /api/dentvideo/logo, the iPhone app through POST mobile/v1/logo (both store with the service
-- role after the server's checks), demo logos are stored by the admin route with the service role,
-- and upload-url signs only recordings. So the logo branch is dropped; the recordings branch stays
-- exactly as in 0020 (paying Practice clinics; web/src/components/dentvid/record-upload.tsx falls
-- back to a direct upload when the signed URL fails).
--
-- Not closed by this file: recordings uploaded directly at once by a paying Practice clinic still
-- see the same pre-upload quota (3000 files / 25 GB). Paying accounts only; left as a residual.
-- ============================================================

set lock_timeout = '5s';

drop policy if exists "dentvid storage member insert" on storage.objects;

create policy "dentvid storage member insert" on storage.objects for insert
  with check (
    bucket_id = 'dentvid'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select public.dentvid_is_member(auth.uid()))
    and name ~ ('^' || auth.uid()::text || '/recordings/[0-9]{10,16}\.(mp4|mov|webm|m4v)$')
    and (select public.dentvid_can_record(auth.uid()))
    and public.dentvid_storage_within_quota(auth.uid())
  );

-- Checks (run after applying) -------------------------------------------------
-- The policy has no logo branch any more (expect: f, t):
-- select with_check ilike '%logo%' as has_logo, with_check ilike '%recordings%' as has_recordings
--   from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'dentvid storage member insert';
--
-- Logos already stored are untouched (run before and after; the two counts must match):
-- select count(*) from storage.objects where bucket_id = 'dentvid' and name ~ '/logo(-[0-9]+)?\.[a-z]+$';
--
-- As a user (claims set first as postgres, then the role switched; rolled back). Take the owner of
-- a clinic (any plan) for the first insert and a paying Practice clinic's owner for the second:
-- begin;
--   select set_config('request.jwt.claims', json_build_object('sub', '<owner id>', 'role', 'authenticated')::text, true);
--   set local role authenticated;
--   insert into storage.objects (bucket_id, name) values ('dentvid', '<owner id>/logo-1731081600000.png');       -- ERROR 42501 (row-level security)
--   insert into storage.objects (bucket_id, name) values ('dentvid', '<owner id>/recordings/1731081600000.mp4'); -- INSERT 0 1 for a paying Practice clinic
-- rollback;
--
-- Then, from the apps: change the logo on the web and in the iPhone app (both still work: they go
-- through the server), and upload a recording from the web as a Practice clinic.
