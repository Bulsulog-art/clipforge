-- DentVideo: logo quality across clinics. READ-ONLY report (needs migration 0032).
--
-- Every logo is scored 0–100 by the logo pipeline (worker/src/remotion/logo-normalise.ts)
-- in the browser when it is chosen, or by the worker at its first render when it came
-- another way (the iPhone app, logos stored before the pipeline). The score, its reasons
-- and what was fixed are in dentvid_clinics.logo_quality. The worker also logs one line
-- per job ("dentvid: logo quality", with score, grade, reasons, fixes).
--
--   psql "$LIMAN_DB_URL" -f scripts/dentvideo-logo-quality.sql

\set ON_ERROR_STOP on
begin read only;

-- 1. Distribution: deciles of the score (0–9, 10–19, … 100).
select least(floor((logo_quality ->> 'score')::numeric / 10) * 10, 100) as score_from, count(*) as clinics
  from public.dentvid_clinics where logo_quality is not null group by 1 order by 1;

-- 2. By grade, with how many kept their original file and who measured it.
select logo_quality ->> 'grade' as grade, count(*) as clinics, round(avg((logo_quality ->> 'score')::numeric)) as avg_score,
       count(*) filter (where logo_quality ->> 'mode' = 'original') as kept_original,
       count(*) filter (where logo_quality ->> 'by' = 'worker') as measured_by_worker
  from public.dentvid_clinics where logo_quality is not null group by 1 order by 3 desc;

-- 3. Why scores are lost, and what the pipeline fixed.
select 'reason' as kind, r as code, count(*) from public.dentvid_clinics, jsonb_array_elements_text(logo_quality -> 'reasons') r group by 1, 2
union all
select 'fix', f, count(*) from public.dentvid_clinics, jsonb_array_elements_text(logo_quality -> 'fixes') f group by 1, 2
order by 1, 3 desc;

-- 4. Clinics with a logo but no score yet (measured at their next render).
select count(*) as unscored from public.dentvid_clinics where logo_path is not null and logo_quality is null;

-- 5. The poorest logos of paying clinics: worth a friendly note asking for a better file.
select id, plan, (logo_quality ->> 'score')::int as score, logo_quality -> 'reasons' as reasons
  from public.dentvid_clinics where logo_quality is not null and plan = 'active' and (logo_quality ->> 'score')::int < 45
  order by 3 limit 20;

rollback;
