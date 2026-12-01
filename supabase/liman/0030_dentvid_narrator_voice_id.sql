-- ============================================================
-- DentVideo: the clinic's own narrator voice in the profile guard (Liman).
-- NOT applied automatically. Apply by hand after 0022 (Liman SQL editor or
-- psql), then run the checks at the bottom. Additive and idempotent; safe to
-- run twice.
--
-- Clinics now hear a short sample of the female and the male voice for their
-- language and pick one (settings and the sign-up's preview step). The app
-- stores the pick as profile.narratorVoiceId next to profile.narratorVoice;
-- the worker narrates with it when it is one of the language's two voices
-- and otherwise falls back to the language default with a log
-- (worker/src/dental/voice.ts narratorChoice / clinicVoice).
--
-- The guard allows only known profile keys, so before this migration an
-- owner write with "narratorVoiceId" is refused (23514). The app works either
-- way: on 23514 the clinic route saves the profile without it as the owner
-- and adds it with the service role, after checking it against the
-- language's list (web/src/lib/dentvid/handlers/clinic-save.ts).
--
-- Only dentvid_profile_ok changes: the function from 0022, unchanged, with one
-- more allowed key and its shape check. The trigger (0007) is unchanged. No
-- new table and no new column: the pick lives in the clinic's own row, whose
-- row-level security (0001, tightened in 0008) already lets an owner read and
-- write only their own clinic. The checks below confirm that.
-- ============================================================

create or replace function public.dentvid_profile_ok(p jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  k text;
  s jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return false;
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('name', 'city', 'country', 'language', 'services', 'tone', 'address', 'handle', 'bookingUrl', 'brandColor', 'closingLine', 'narratorVoice', 'narratorVoiceId') then
      return false;
    end if;
  end loop;

  if coalesce(jsonb_typeof(p -> 'name'), '') <> 'string' or not public.dentvid_plain_text(p ->> 'name', 1, 80) then
    return false;
  end if;
  if p ? 'city' and (coalesce(jsonb_typeof(p -> 'city'), '') <> 'string' or not public.dentvid_plain_text(p ->> 'city', 0, 60)) then
    return false;
  end if;
  if coalesce(jsonb_typeof(p -> 'country'), '') <> 'string' or (p ->> 'country') !~ '^[A-Za-z]{2}$' then
    return false;
  end if;
  if coalesce(jsonb_typeof(p -> 'language'), '') <> 'string'
     or (p ->> 'language') not in ('en', 'de', 'es', 'fr', 'it', 'pt', 'tr', 'ja', 'ar', 'pl') then
    return false;
  end if;
  if coalesce(jsonb_typeof(p -> 'services'), '') <> 'array' or jsonb_array_length(p -> 'services') not between 1 and 20 then
    return false;
  end if;
  for s in select jsonb_array_elements(p -> 'services') loop
    if jsonb_typeof(s) <> 'string' or not public.dentvid_plain_text(s #>> '{}', 2, 60) then
      return false;
    end if;
  end loop;
  if p ? 'tone' and (coalesce(jsonb_typeof(p -> 'tone'), '') <> 'string' or (p ->> 'tone') not in ('warm', 'expert', 'playful', 'calm')) then
    return false;
  end if;
  if p ? 'address' and (coalesce(jsonb_typeof(p -> 'address'), '') <> 'string' or (p ->> 'address') not in ('formal', 'informal')) then
    return false;
  end if;
  if p ? 'handle' and (coalesce(jsonb_typeof(p -> 'handle'), '') <> 'string' or (p ->> 'handle') !~ '^[A-Za-z0-9._-]{1,40}$') then
    return false;
  end if;
  if p ? 'bookingUrl' and (coalesce(jsonb_typeof(p -> 'bookingUrl'), '') <> 'string'
     or char_length(p ->> 'bookingUrl') > 298
     or (p ->> 'bookingUrl') !~* '^https://[^[:space:]"''<>\\]{3,}$') then
    return false;
  end if;
  if p ? 'brandColor' and (coalesce(jsonb_typeof(p -> 'brandColor'), '') <> 'string' or (p ->> 'brandColor') !~ '^#?[0-9A-Fa-f]{6}$') then
    return false;
  end if;
  -- The clinic's own closing line under its captions (plain text, 4–120).
  -- Whether it may go out in the clinic's market is checked by the app
  -- (web/src/lib/dentvid/closing-line.ts) and again by the worker.
  if p ? 'closingLine' and (coalesce(jsonb_typeof(p -> 'closingLine'), '') <> 'string' or not public.dentvid_plain_text(p ->> 'closingLine', 4, 120)) then
    return false;
  end if;
  -- Who narrates the videos (clinic settings). Unset means female.
  if p ? 'narratorVoice' and (coalesce(jsonb_typeof(p -> 'narratorVoice'), '') <> 'string' or (p ->> 'narratorVoice') not in ('female', 'male')) then
    return false;
  end if;
  -- The ElevenLabs voice the clinic picked (0030). Only the shape is checked
  -- here: which ids a language allows is the app's list (web voices.ts) and
  -- the worker's (dental/elevenlabs.ts allowedClinicVoice), and the worker
  -- falls back to the language's default voice for any other id.
  if p ? 'narratorVoiceId' and (coalesce(jsonb_typeof(p -> 'narratorVoiceId'), '') <> 'string' or (p ->> 'narratorVoiceId') !~ '^[A-Za-z0-9]{8,64}$') then
    return false;
  end if;
  return true;
end;
$$;

-- Belt and braces: RLS stays on (a no-op when it already is).
alter table public.dentvid_clinics enable row level security;

-- Checks (run after applying) -------------------------------------------------
-- select public.dentvid_profile_ok('{"name":"A","country":"TR","language":"tr","services":["İmplant"],"narratorVoice":"male","narratorVoiceId":"Q2IX97JeHBY3vNGzgM5s"}'::jsonb);  -- t
-- select public.dentvid_profile_ok('{"name":"A","country":"TR","language":"tr","services":["İmplant"],"narratorVoiceId":"bad id!"}'::jsonb);        -- f (not an id)
-- select public.dentvid_profile_ok('{"name":"A","country":"TR","language":"tr","services":["İmplant"],"narratorVoiceId":"short"}'::jsonb);          -- f (too short)
-- select public.dentvid_profile_ok('{"name":"A","country":"TR","language":"tr","services":["İmplant"],"narratorVoiceId":42}'::jsonb);               -- f (not a string)
-- select public.dentvid_profile_ok('{"name":"A","country":"DE","language":"de","services":["PZR"],"narratorVoice":"robot"}'::jsonb);                 -- f (0022 still)
-- select public.dentvid_profile_ok('{"name":"A","country":"DE","language":"de","services":["PZR"],"logo":"/etc/passwd"}'::jsonb);                    -- f (still)
--
-- Every existing clinic still passes the guard (expect 0):
-- select count(*) from public.dentvid_clinics where not public.dentvid_profile_ok(profile);
--
-- Row-level security on the clinic row is on, with the owner-only policies (expect t, then 3 rows
-- "dentvid clinic self read/insert/update", each with auth.uid() = owner_id):
-- select relrowsecurity from pg_class where oid = 'public.dentvid_clinics'::regclass;
-- select policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'dentvid_clinics';
