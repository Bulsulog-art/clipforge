-- ============================================================
-- DentVideo: Practice's second language (Liman).
-- NOT applied automatically. Apply by hand after 0030 (Liman SQL editor or
-- psql), then run the checks at the bottom. Additive and idempotent; safe to
-- run twice.
--
-- Owner decision 2026-12-02: Practice makes 7 videos a week (Starter 5) and
-- every one of them again in a second language the clinic picks
-- (worker/src/dentvid/entitlements.ts). Two changes:
--
-- 1. dentvid_items.kind also allows 'translation': the second-language
--    version of a week video is its own item (its own file, caption, post kit,
--    subtitles, approval and posted tick), in the same week, with
--    topic.translationOf = the id of the video it translates and
--    topic.language = its language. Every existing query that counts or acts
--    on a week's videos filters kind = 'generated', so a version never counts
--    as one of the week's videos, never gets a change request, restyle or
--    approve-by-email link. Before this migration the worker's insert of a
--    version is refused (23514): the version is not stored, its files are
--    removed, the owner is told, and the week's own videos are unaffected
--    (worker/src/dentvid/jobs.ts makeTranslations).
--    No new column: kind and topic are already pinned for owners by the item
--    guard trigger (0004, last replaced in 0025), so an owner cannot turn a
--    video into a version or point a version elsewhere. Row-level security
--    (0001, tightened in 0008) already limits every item to its owner.
--
-- 2. The profile guard allows "secondLanguage" (one of the 8 languages with a
--    native voice, never the profile's own language). Before this migration
--    the app saves it with the service role after checking it
--    (web/src/lib/dentvid/handlers/second-language.ts), as for 0021/0022/0030.
--    The function from 0030, unchanged, with one more allowed key.
-- ============================================================

-- 1. Items: the second-language version kind ----------------------------------
do $$
declare
  c record;
begin
  -- The inline check from 0001 ("dentvid_items_kind_check"), whatever it is called on this database.
  for c in
    select conname from pg_constraint
     where conrelid = 'public.dentvid_items'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%kind%generated%recording%'
  loop
    execute format('alter table public.dentvid_items drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.dentvid_items
  add constraint dentvid_items_kind_check check (kind in ('generated', 'recording', 'translation'));

-- 2. Profile guard: secondLanguage --------------------------------------------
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
    if k not in ('name', 'city', 'country', 'language', 'services', 'tone', 'address', 'handle', 'bookingUrl', 'brandColor', 'closingLine', 'narratorVoice', 'narratorVoiceId', 'secondLanguage') then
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
  -- Practice's second language (0031). One of the languages with a native narrator voice pair
  -- (worker/src/dentvid/entitlements.ts SECOND_LANGUAGES; Italian and Portuguese have none yet),
  -- and never the videos' own language. Whether the plan includes it is the worker's decision when
  -- a week runs, so a pick left over after a downgrade is harmless.
  if p ? 'secondLanguage' and (coalesce(jsonb_typeof(p -> 'secondLanguage'), '') <> 'string'
     or (p ->> 'secondLanguage') not in ('en', 'de', 'es', 'fr', 'tr', 'ja', 'ar', 'pl')
     or (p ->> 'secondLanguage') = (p ->> 'language')) then
    return false;
  end if;
  return true;
end;
$$;

-- Belt and braces: RLS stays on (a no-op when it already is).
alter table public.dentvid_clinics enable row level security;
alter table public.dentvid_items enable row level security;

-- Checks (run after applying) -------------------------------------------------
-- The kind check allows the version kind, and only the three kinds (expect 1 row,
-- "CHECK ((kind = ANY (ARRAY['generated'::text, 'recording'::text, 'translation'::text])))"):
-- select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.dentvid_items'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%';
--
-- select public.dentvid_profile_ok('{"name":"A","country":"US","language":"en","services":["Cleanings"],"secondLanguage":"es"}'::jsonb);   -- t
-- select public.dentvid_profile_ok('{"name":"A","country":"TR","language":"tr","services":["İmplant"],"secondLanguage":"en"}'::jsonb);     -- t
-- select public.dentvid_profile_ok('{"name":"A","country":"US","language":"en","services":["Cleanings"],"secondLanguage":"en"}'::jsonb);   -- f (same as the language)
-- select public.dentvid_profile_ok('{"name":"A","country":"US","language":"en","services":["Cleanings"],"secondLanguage":"it"}'::jsonb);   -- f (no native voice)
-- select public.dentvid_profile_ok('{"name":"A","country":"US","language":"en","services":["Cleanings"],"secondLanguage":42}'::jsonb);     -- f (not a string)
-- select public.dentvid_profile_ok('{"name":"A","country":"DE","language":"de","services":["PZR"],"narratorVoiceId":"bad id!"}'::jsonb);  -- f (0030 still)
-- select public.dentvid_profile_ok('{"name":"A","country":"DE","language":"de","services":["PZR"],"logo":"/etc/passwd"}'::jsonb);         -- f (still)
--
-- Every existing clinic still passes the guard, and every existing item the kind check (expect 0, 0):
-- select count(*) from public.dentvid_clinics where not public.dentvid_profile_ok(profile);
-- select count(*) from public.dentvid_items where kind not in ('generated', 'recording', 'translation');
--
-- An owner still cannot change an item's kind or topic (the 0025 guard; expect the old values back):
-- select prosrc ~ 'new.kind\s*:= old.kind' and prosrc ~ 'new.topic\s*:= old.topic' from pg_proc where proname = 'dentvid_items_guard_owner';  -- t
--
-- Row-level security on both tables is on, with the owner-only policies (expect t, t, then the
-- "dentvid clinic self ..." and "dentvid item self read / approve" policies, each on auth.uid() = owner_id):
-- select relrowsecurity from pg_class where oid in ('public.dentvid_clinics'::regclass, 'public.dentvid_items'::regclass);
-- select tablename, policyname, cmd, qual from pg_policies where schemaname = 'public' and tablename in ('dentvid_clinics', 'dentvid_items');
