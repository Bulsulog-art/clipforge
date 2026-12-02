# Practice: 7 videos a week, each also in a second language

*Owner-approved 2026-12-02. Prices unchanged: Practice $79 / €79 / 2.490 TL, Starter $49 / €49 / 1.490 TL.*

## What each plan makes

| | Starter | Practice | Group |
|---|---|---|---|
| Videos every Monday | 5 | **7** | 5 (unchanged, custom terms) |
| Second-language version of every video | no | **yes**, a language the clinic picks | no |
| Own recordings → branded clips, filming cards | no | yes (as before) | yes (as before) |

Source of truth: `worker/src/dentvid/entitlements.ts` (mirrored in `web/src/lib/dentvid/entitlements.ts`;
`entitlements.test.ts` on both sides pins them together and against migration 0031).

- **Read at run time.** The worker reads `plan_tier` when each week job runs: an upgrade counts from the
  next week job (the "make this week" button tops a Practice week up from 5 to 7), a downgrade or a
  cancellation stops the extras from the next week. Starter clinics are made exactly what they were.
- **Spanish in the Americas** (KM-87, first Practice week 2026-12-02): a clinic in the US, Canada, Mexico,
  Central or South America or the Caribbean gets its Spanish narrated by the Latin American voices
  (`ELEVEN_VOICES_ES_AMERICAS`, docs/TTS.md) and written in Latin American Spanish (`variantRule`, also given to
  the translator now). Spain keeps Lydia and Emilio. The voice cards in Settings and the sign-up play the
  Latin American samples to such a clinic and allow only those two voices (docs/TTS.md, "Voice samples").
- **One treatment per week** (KM-92): two topics about the same treatment (a crown after a root canal and
  root-canal pain) never make the same week unless the clinic asked for both; spares take over
  (`dental/families.ts spreadServiceFamilies`, 5- and 7-video weeks).
- **Second language.** One of the 8 languages with a native ElevenLabs voice pair (en, tr, de, es, fr, ja,
  ar, pl), never the videos' own language. Set in Settings → Second language (Practice only) or on the
  Practice card of the sign-up's plan step (saved right before checkout). `POST /api/dentvideo/second-language`
  writes only the caller's own clinic (owner_id from the session, RLS client; the service role only before
  0031, same filter). Stored as `profile.secondLanguage`; a form save keeps it; switching the videos to that
  language drops it.
- **How a version is made** (`worker/src/dental/translate.ts`): the approved video's texts (title, every
  on-screen line, the narration) are translated by Claude; scenes, timing, photos and stock clips are kept.
  The translation then gets the same deterministic script checks, compliance (hard rules + the clinic
  **country's** market rules) and clinical accuracy reviews as a new script, in that language, with fixes
  sent back to the translator (three rounds). The caption likewise; a market's required sentence (Türkiye)
  is added by code, word for word. Narrated with the second language's voice of the clinic's narrator,
  rendered with the same clips, measured by QA.
- **Failure isolation** (`worker/src/dentvid/jobs.ts makeTranslations`): the first-language videos are
  stored first. A version turned down by review is not stored; a technical failure (Claude, voice, render,
  upload, an insert refused before 0031) costs that version only and removes its files. The owner gets one
  `secondLanguageShort` email per clinic and week listing what was not made.
- **Owed versions are made on the next run** (security round 2026-12-02). Each week video is stored with
  `topic.secondLanguage` = the language it is owed a version in, in the same insert as the video. A run that
  stops after storing the videos and before their versions (worker restart, stalled job, every version failing
  on a provider outage) used to leave them unmade for good: the next run found the week delivered
  (`want === 0`) and returned. Now that run makes exactly the owed versions that have no stored version in that
  language (`owedVersions`, `resumeVersions` in `jobs.ts`): a complete week reads one query and makes nothing,
  reserves nothing and calls no provider; a version the reviewers turned down is remembered for 14 days
  (`dv:practice:declined:<clinic>:<week>:<video>`) and never paid for twice; a run that makes the rest of a
  short week also makes the versions an earlier run left owed. The provider pre-flight and the spend guard
  (`practice`) apply as for a full run; refused, nothing is made. Starter and weeks stored before this change
  (no mark) are untouched. Tests: `jobs-practice-resume.test.ts` (mutation-tested).
  The same run sends the week's "videos ready" email if the stopped run never did (J-08): it is marked owed
  just before the videos are stored and sent exactly once (`resumeReadyEmail`; `jobs-ready-resume.test.ts`).
- **In the library** a version is its own item (`kind = 'translation'`, `topic.translationOf`,
  `topic.language`): a "Spanish version" label, its own approval, caption, post kit, subtitles and posted
  tick; the download is named `…-es.mp4`. Every query that counts a week's videos filters
  `kind = 'generated'`, so versions never count as week videos, get no change request, restyle or
  approve-by-email link. The iPhone app (branch `claude/ios-dec02`) shows the
  same label in its own language, right under the original (`versionOf`, sent by
  `mobile/v1/items` for the clinic's own week videos only), with its own approval and post kit.

Cost and capacity: docs/CAPACITY.md "the first Practice week, measured" (2026-12-02: 45.5 minutes,
2.8 Starter weeks; Claude $1.18 and 5,728 ElevenLabs characters a week, ≈ $10.6 a clinic-month; the
ElevenLabs Creator plan covers 4–5 Practice clinics) and docs/TTS.md.

## Before release (owner)

1. Apply `supabase/liman/0031_dentvid_practice_second_language.sql` by hand and run its check queries
   (the app and worker work before it, but versions are not stored until it is applied).
2. ElevenLabs: move to Pro (or usage-based billing) before the 3rd Practice clinic pays.
   Listen to the two Latin American Spanish narrators (docs/TTS.md, KM-87) before a clinic in the
   Americas gets Spanish; swap either with `DENTVID_ELEVEN_VOICE_ES_AMERICAS_<F|M>` without a deploy.
3. Terms of Service and plan copy changed (Practice contents): no new sub-processor (Anthropic and
   ElevenLabs are already listed), prices unchanged. Decide whether existing Practice clinics get an email
   about the added videos (none is sent by this change).
4. Update the two Dodo product descriptions by hand in the Dodo dashboard (text below). The API was not called.
5. App Store: the in-app paywall strings (Localizable.xcstrings) carry the new Practice copy (pinned to
   the web's by the Core `WebParityTests`); the App Store product descriptions and the listing were
   updated on 2026-12-02 (`docs/APP_STORE_LISTING_DENTVIDEO.md` §2, §4) and go in with the next
   submission. The app's Settings has "Second language" for Practice (`POST mobile/v1/second-language`).

## Dodo product descriptions (proposal, to paste by hand)

Dodo caps descriptions at 1000 characters. No outcome claims, no discount, no guarantee.

**Starter** (`pdt_0NrVahwZsINvy3TNz2H35`)

> DentVideo Starter: every Monday, five finished patient-education videos for your dental clinic,
> narrated and captioned in your language, with your logo, colors and clinic name. Each script is
> software-checked for your country's health-advertising rules and for clinical accuracy before you
> see it; nothing is published without your approval, and you post from your own accounts. Monthly
> subscription, cancel anytime in Settings; access runs to the end of the paid period.

**Practice** (`pdt_0NrVai0xqpQKU8H3Zj3QN`)

> DentVideo Practice: everything in Starter, with seven finished patient-education videos every Monday
> instead of five, and every one of them also in a second language you choose (English, Spanish,
> Turkish, German, French, Japanese, Arabic or Polish), narrated and captioned in that language. The
> second-language version gets the same software checks for your country's health-advertising rules
> and clinical accuracy, and is delivered as a separate video for your approval. Practice also turns
> your own phone recordings into branded, captioned clips, with filming cards that tell you what to
> record. Nothing is published without your approval. Monthly subscription, cancel anytime in
> Settings; access runs to the end of the paid period.
