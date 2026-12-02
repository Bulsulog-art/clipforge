-- ============================================================
-- DentVideo: logo quality and the original logo (Liman).
-- NOT applied automatically. Apply by hand after 0031 (Liman SQL editor or
-- psql), then run the checks at the bottom. Additive and idempotent; safe to
-- run twice. Existing rows are untouched (both columns start empty).
--
-- Every logo a clinic uploads is normalised for the videos (trimmed, a solid
-- background removed, a photo cropped to its sign or made a badge, a plate
-- chosen for contrast: worker/src/remotion/logo-normalise.ts) and scored
-- 0–100 with its reasons. Two columns on dentvid_clinics:
--
-- 1. logo_quality jsonb: the score, its reasons, what was fixed, whether the
--    clinic chose the cleaned logo or its original file, how it is drawn
--    (treatment and plate: decided once, when it was cleaned, so the logo
--    step, the live preview and every render agree), and which logo_path
--    it describes. Written by the server only: the web app after checking it
--    against logoQualitySchema (handlers/clinic-save.ts), or the worker when
--    a logo has none (the iPhone app, older uploads; dentvid/logo-quality.ts).
--    Shown to the clinic in Settings with a hint; logged for ops (the score
--    distribution query is at the bottom).
--
-- 2. logo_original_path text: the file the clinic chose, kept beside the
--    cleaned logo (logo_path) so it can go back to it. Same shape as a logo
--    path, in the owner's own folder.
--
-- Owners can read both (the existing owner-only row-level security, 0001,
-- tightened in 0008) but not set them: the guard below keeps their old values
-- on any owner write, as 0002 does for billing. The service role (the app's
-- server and the worker) writes them after its own checks.
-- Before this migration the app and the worker work as before: the app saves
-- the logo without them (a failed write of these columns is logged, never
-- fails the save), and the worker measures the logo at every render.
-- ============================================================

-- Never wait behind a long transaction holding the clinics table: fail fast and re-run.
set lock_timeout = '5s';

alter table public.dentvid_clinics add column if not exists logo_quality jsonb;
alter table public.dentvid_clinics add column if not exists logo_original_path text;

-- Shape checks: what the app writes, bounded (also for the service role).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'dentvid_clinics_logo_quality_check') then
    alter table public.dentvid_clinics
      add constraint dentvid_clinics_logo_quality_check check (
        -- coalesce(…, false): a CHECK passes when its result is NULL, so {"mode":"cleaned"} with no
        -- score (NULL between 0 and 100) would otherwise be accepted.
        logo_quality is null or coalesce(
          jsonb_typeof(logo_quality) = 'object'
          and pg_column_size(logo_quality) <= 4096
          and jsonb_typeof(logo_quality -> 'score') = 'number'
          and (logo_quality ->> 'score')::numeric between 0 and 100
          and coalesce(logo_quality ->> 'mode', '') in ('cleaned', 'original'),
          false
        )
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'dentvid_clinics_logo_original_path_check') then
    alter table public.dentvid_clinics
      add constraint dentvid_clinics_logo_original_path_check check (
        logo_original_path is null
        or logo_original_path ~ ('^' || owner_id::text || '/logo-[0-9]{10,16}\.(png|jpg|jpeg|webp)$')
      );
  end if;
end;
$$;

comment on column public.dentvid_clinics.logo_quality is 'Logo quality (0-100, reasons, fixes, cleaned/original) for logo_path; set by the app server or the worker (0032).';
comment on column public.dentvid_clinics.logo_original_path is 'The logo file as the clinic chose it, kept beside the cleaned logo_path so it can go back to it (0032).';

-- Owners cannot set either column (pinned to the old value; null on insert).
create or replace function public.dentvid_clinics_guard_logo_quality()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.logo_quality := null;
      new.logo_original_path := null;
    else
      new.logo_quality := old.logo_quality;
      new.logo_original_path := old.logo_original_path;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists dentvid_clinics_guard_logo_quality on public.dentvid_clinics;
create trigger dentvid_clinics_guard_logo_quality
  before insert or update on public.dentvid_clinics
  for each row execute function public.dentvid_clinics_guard_logo_quality();

-- Belt and braces: RLS stays on (a no-op when it already is).
alter table public.dentvid_clinics enable row level security;

-- Checks (run after applying) -------------------------------------------------
-- Both columns exist (expect 2 rows: logo_original_path text, logo_quality jsonb):
-- select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'dentvid_clinics' and column_name in ('logo_quality', 'logo_original_path') order by 1;
--
-- Every existing clinic passes both checks, exactly as the constraints state them (expect 0):
-- select count(*) from public.dentvid_clinics
--  where not coalesce(logo_quality is null or (
--          jsonb_typeof(logo_quality) = 'object'
--          and pg_column_size(logo_quality) <= 4096
--          and jsonb_typeof(logo_quality -> 'score') = 'number'
--          and (logo_quality ->> 'score')::numeric between 0 and 100
--          and coalesce(logo_quality ->> 'mode', '') in ('cleaned', 'original')), false)
--     or not coalesce(logo_original_path is null
--          or logo_original_path ~ ('^' || owner_id::text || '/logo-[0-9]{10,16}\.(png|jpg|jpeg|webp)$'), false);
--
-- A quality without a score is refused (expect: violates check constraint dentvid_clinics_logo_quality_check):
-- begin; update public.dentvid_clinics set logo_quality = '{"mode":"cleaned"}' where id = (select id from public.dentvid_clinics limit 1); rollback;
--
-- The guard runs with an empty search_path (expect {search_path=""}):
-- select proconfig from pg_proc where proname = 'dentvid_clinics_guard_logo_quality';
--
-- The guard trigger is on the table (expect 1 row, enabled 'O'):
-- select tgname, tgenabled from pg_trigger where tgrelid = 'public.dentvid_clinics'::regclass and tgname = 'dentvid_clinics_guard_logo_quality';
--
-- An owner cannot set them (as the owner, in a transaction you roll back; expect the old values back):
-- (the claims are set first, as postgres, so the subquery can see a row; then the role is switched)
-- begin; select set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.dentvid_clinics limit 1), 'role', 'authenticated')::text, true); set local role authenticated;
-- update public.dentvid_clinics set logo_quality = '{"score":100,"mode":"cleaned"}', logo_original_path = 'x' where owner_id = auth.uid() returning logo_quality, logo_original_path;
-- rollback;
--
-- A path in someone else's folder is refused even for the service role (expect: violates check constraint;
-- in a transaction you roll back, so nothing changes even if it were accepted):
-- begin;
-- update public.dentvid_clinics set logo_original_path = '00000000-0000-4000-8000-000000000000/logo-1733100000000.png' where id = (select id from public.dentvid_clinics limit 1);
-- rollback;
--
-- Row-level security is on, with the owner-only policies (expect t, then "dentvid clinic self read/insert/update" on auth.uid() = owner_id):
-- select relrowsecurity from pg_class where oid = 'public.dentvid_clinics'::regclass;
-- select policyname, cmd, qual from pg_policies where schemaname = 'public' and tablename = 'dentvid_clinics';
--
-- Ops: the score distribution (grade, count, average) and the commonest reasons:
-- select logo_quality ->> 'grade' as grade, count(*), round(avg((logo_quality ->> 'score')::numeric)) as avg_score,
--        count(*) filter (where logo_quality ->> 'mode' = 'original') as kept_original
--   from public.dentvid_clinics where logo_quality is not null group by 1 order by 3 desc;
-- select r as reason, count(*) from public.dentvid_clinics, jsonb_array_elements_text(logo_quality -> 'reasons') r group by 1 order by 2 desc;
-- select width_bucket((logo_quality ->> 'score')::numeric, 0, 100, 10) * 10 as up_to, count(*) from public.dentvid_clinics where logo_quality is not null group by 1 order by 1;
