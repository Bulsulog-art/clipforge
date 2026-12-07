# DentVideo narration (TTS) and transcription

**Since 2026-12-01 narration runs on ElevenLabs only** (owner decision: no
OpenAI spend). OpenAI `tts-1-hd` and the OpenAI fallback are gone, and so is
the OpenAI Whisper fallback for transcription.

| Work | Provider | Code |
|---|---|---|
| DentVideo narration | ElevenLabs `eleven_multilingual_v2`, a native voice per language × narrator | `worker/src/dental/elevenlabs.ts` |
| ClipForge narration (prompt-to-video, avatars) | ElevenLabs, the English Sarah / Max voices mapped from the plan's voice label | `worker/src/steps/tts.ts` |
| Transcription (DentVideo recordings, ClipForge) | local faster-whisper (`WHISPER_LOCAL_URL`), else ElevenLabs Speech-to-Text (Scribe) | `worker/src/steps/transcribe.ts` |

Every clinic picks its narrator in **Settings → Narrator voice** and in the
sign-up's preview step ("Choose the voice"): two cards, Female voice and Male
voice, each with a **Listen** button for a short sample of that voice in the
videos' language. The app stores `profile.narratorVoice` (female/male, default
female) and `profile.narratorVoiceId` (the voice heard, one of the language's
two in `ELEVEN_VOICES`; migration `0030_dentvid_narrator_voice_id.sql`, the
app works before it is applied). The choice applies to new weekly videos and
to changes; a video already made keeps its voice until the clinic asks for an
update (restyle), which re-voices it with the current choice. Unset: exactly
as before (female, the language default).

Resolution (`worker/src/dental/voice.ts clinicVoice`): the owner's
`DENTVID_ELEVEN_VOICE_<LANG>_<F|M>` override, then the clinic's voice when it
is allowed for its language (`elevenlabs.ts allowedClinicVoice`), then the
language default. A voice that is not allowed (another language's after a
language change, a voice since removed from the map) falls back to the
language default with the log `dentvid: narrator voice not allowed for the
language, used the language default`; the week is never failed for it.

### Voice samples

18 static files, `web/public/dentvideo/voices/<lang>-<female|male>.mp3` (16) and
`es-americas-<female|male>.mp3` (2, below), one
neutral brushing sentence per language (`web/src/lib/dentvid/voices.ts
VOICE_SAMPLE_TEXT`, shown under the cards as the transcript). Made once on
2026-12-01 with `worker/scripts/dentvid-voice-samples.ts` (owner-approved
spend: 1,644 characters of TTS plus about two minutes of Speech-to-Text),
with the production voice, model (Japanese on `eleven_v3`) and settings, then
mastered like a video's narration (-14 LUFS). Each was transcribed back with
Scribe: all 16 came back word for word; the only differences were spellings
("gum line", "2 minutos", 優しく / 磨く for やさしく / みがく). Nothing is generated
when a page loads; the browser downloads a sample only when Listen is tapped.
Italian and Portuguese have no native voice yet, so no sample (the cards say
so). **If a voice in `ELEVEN_VOICES` changes, remake its two samples** (delete
the files, run the script: it makes only missing files) and update
`voices.ts`; `voices.test.ts` fails while the web list and the worker map
differ.

**The cards follow the clinic's country for Spanish** (KM-87, 2026-12-02). A Spanish clinic
in the Americas (`AMERICAS_SPANISH`) hears and may pick only Ninoska and Enrique M. Nieto
(`es-americas-female.mp3`, `es-americas-male.mp3`); Spain, and every other country, Lydia and
Emilio. The web mirrors the worker's pair and country list (`VOICE_CATALOG_ES_AMERICAS`,
`AMERICAS_SPANISH` in `web/src/lib/dentvid/voices.ts`; `voices.test.ts` reads both from the
worker), and both sides allow a Spanish clinic only the pair its country is offered
(`allowedVoice(language, id, country)` on the web, `allowedClinicVoice(language, id, country)` in
the worker). The two samples were made once on 2026-12-02 with
`worker/scripts/dentvid-voice-samples.ts --only es-americas` (owner-approved: 204 characters of
TTS, the key read from the worker's Coolify environment into the script's process only), the same
sentence as the Castilian samples (it has nothing only Spain says, `variantRule`), the production
model and settings, mastered like the others (-14.6 and -14.5 LUFS integrated, -1.8 / -1.9 dBTP;
the other 16 measure -14.3 to -15.0). Transcribed back with local faster-whisper (small, no
cost): both word for word ("¡Hola!" for "Hola."). The accent was not judged by ear.

## Setting it up (owner)

The owner has a paid plan (Creator, 2026-12: about 130k credits a month),
which allows commercial use. **The free plan does not**: never use a free key.

1. **Create an API key**: ElevenLabs → Developers → API keys → Create key.
   Give it access to **Text to Speech**, **Speech to Text**, **Voices**
   (read and write: the script below adds library voices), **Models** (read:
   the web health check) and **User** (read: the daily quota check reads
   `/v1/user/subscription`). Everything else can stay off. Copy the key
   once; it is not shown again.
2. **Add the narrator voices to the account**:
   `cd worker && ELEVENLABS_API_KEY=… node scripts/elevenlabs-add-voices.mjs --dry-run`
   lists what is missing; without `--dry-run` it adds each missing Voice
   Library voice (`POST /v1/voices/add/{public_user_id}/{voice_id}`) and
   checks it with `GET /v1/voices/{voice_id}`. It generates no speech, so it
   uses no characters; each added voice takes one of the plan's voice slots
   (16 voices, the Creator plan has 30). By hand: ElevenLabs → Voices →
   Voice Library → search the name → "Add to my voices".
3. In Coolify, on the **worker** service (not web), set:
   ```
   ELEVENLABS_API_KEY=<the key>
   DENTVID_ELEVEN_USD_PER_1K_CHARS=0.22   # Creator plan rate; optional, default 0.30
   ```
   and remove `OPENAI_API_KEY`, `DENTVID_TTS_PROVIDER`, `DENTVID_TTS_MODEL*`
   and `LLM_PROVIDER` (all unused now). Paste the key only into Coolify's
   environment field, never into a chat, commit or log. On the web service,
   `ELEVENLABS_API_KEY` is optional: with it the deep health check lists
   ElevenLabs.
4. **Before deploying the worker: the sub-processor notice.** ElevenLabs is a
   new sub-processor in the DPA (it replaces OpenAI). The DPA promises clinics
   an email at least 30 days before a sub-processor is added or replaced.
5. Redeploy the worker. Check the first run's logs for
   `dentvid: narration tts metered` with `provider: "elevenlabs"`. A
   `401` means the key or its permissions are wrong, `404` / `voice_not_found`
   a voice from step 2 is missing.

### All settings

| Variable | Default | Meaning |
|---|---|---|
| `ELEVENLABS_API_KEY` | none | required: without it no video can be narrated (the week stops at the pre-flight) |
| `DENTVID_ELEVEN_MODEL` | `eleven_multilingual_v2` (Japanese: `eleven_v3`) | ElevenLabs model id for every language |
| `DENTVID_ELEVEN_MODEL_<LANG>` | none | per-language model, e.g. `DENTVID_ELEVEN_MODEL_JA=eleven_multilingual_v2`; wins over the global one |
| `DENTVID_ELEVEN_VOICE_<LANG>_<F\|M>` | the map below | per-language voice override, e.g. `DENTVID_ELEVEN_VOICE_DE_F=<voice id>` |
| `DENTVID_ELEVEN_USD_PER_1K_CHARS` | `0.30` | the plan's price per 1,000 credits: cost estimate for logs, and the spend guard's reservation (which takes a character for a credit) |
| `DENTVID_ELEVEN_CREDITS_PER_CHAR` | `0.44` | credits ElevenLabs bills per character (measured 2026-12-06); the logged estimate only, never a reservation or cap |
| `DENTVID_TTS_CHARS_PER_VIDEO` | `450` | characters budgeted per narration by the spend guard |
| `WHISPER_LOCAL_URL` | none | the local faster-whisper service; without it every transcription goes to ElevenLabs |
| `WHISPER_NO_FALLBACK` | none | `1`: local whisper only, never ElevenLabs |
| `ELEVENLABS_STT_MODEL` | `scribe_v1` | ElevenLabs Speech-to-Text model id |

## Voice map

One native voice per DentVideo language and narrator (`ELEVEN_VOICES` in
`worker/src/dental/elevenlabs.ts`). English keeps the two voices the owner
listened to and approved. The others were picked on 2026-12-01 from the
ElevenLabs Voice Library, filtered by language and the "informative /
educational" use case, ranked by a year of real use, and judged on the
labelled accent (the market's standard one, not a regional one), age (adult,
not "young/energetic") and description (calm, warm, explainer, not news
anchor or advertising). One sample per voice was generated with
`eleven_multilingual_v2` from a real DentVideo script line in that language
(`worker/src/dental/fixtures/published-samples.json` and the web previews),
then transcribed back with ElevenLabs Scribe: all 14 came back word for word,
dental terms included (implant / diş eti, Zahnschmelz, sarro / encía, tartre /
émail, 知覚過敏, التقويم الشفاف, wybielanie). The takes are in the ElevenLabs
flow "DentVideo narrator voices" for the owner to listen to.

| Lang | Narrator | Voice | Id | Why |
|---|---|---|---|---|
| en | Female | Sarah Explains | `Nhs7eitvQWFTQBsf0yiT` | owner approved; clear explainer, US |
| en | Male | Max | `Gfpl8Yo74Is0W6cPUWWT` | owner approved; friendly eLearning, US |
| tr | Female | Burcu | `ZgndNiUCwSn9oAFrs6rJ` | Istanbul, trained narrator for educational content, late 30s |
| tr | Male | Cavit | `Q2IX97JeHBY3vNGzgM5s` | calm, composed, middle-aged; the other top Turkish male voices are epic/cinematic |
| de | Female | Carla Blum | `rKiu7lQ4c5P3az3745s3` | standard German, explainer and e-learning, warm and calm |
| de | Male | Helmut | `TUKJhQmz3RPYBNAgC5A1` | standard German, warm and trustworthy narrator |
| es | Female | Lydia | `SDVJaMLoJa7wc3s2sn7d` | Castilian (es-peninsular), educational, warm and clear |
| es | Male | Emilio | `ZCh4e9eZSUf41K4cmCEL` | Spain, warm e-learning narrator |
| fr | Female | Koraly (E-learning) | `QbsdzCokdlo98elkq4Pc` | Parisian, e-learning instructor; most French e-learning voices are Québécois |
| fr | Male | Adam (Formation) | `TGAegA0zNRi8I6nUdq3i` | French-language trainer voice for tutorials and education, balanced and clear; the accent is not labelled, so listen first |
| ja | Female | Sakura | `EGPLqH9Wz2tNLu58EJVR` | standard Japanese, calm and trustworthy narration |
| ja | Male | Nao | `tBfOvWrqvlfBiyUGpSAS` | standard Japanese, calm, educational |
| ar | Female | Razan | `EUojVLG1QfxaqqH4ce6s` | Modern Standard Arabic, educational, calm (DentVideo writes MSA, so no Gulf or Egyptian voice) |
| ar | Male | Yousef | `ZCXYdzd5Evtsll2EdoCi` | Modern Standard Arabic, calm and reassuring |
| pl | Female | Arleta | `F9eb9uZYeJuHuO7Uvs1R` | standard Polish, calm instructor |
| pl | Male | Ryszard | `4JO8nSrlCNlFYx6PlAhC` | standard Polish, e-learning, measured pace |

**Spanish in the Americas** (`ELEVEN_VOICES_ES_AMERICAS`, KM-87). Lydia and Emilio are Castilian
(labelled "peninsular", es-ES). The first Practice week (2026-12-02, a US clinic with Spanish as its
second language) was narrated in Castilian, which a US or Mexican practice's patients hear as imported.
Every Spanish narration of a clinic in the Americas (`AMERICAS_SPANISH` in `dental/locale.ts`: US, CA,
MX, Central and South America, the Caribbean) now uses:

| Narrator | Voice | Id | Why |
|---|---|---|---|
| Female | Ninoska (Spanish Teacher) | `zl1Ut8dvwcVSuQSB9XkG` | neutral Latin American, middle-aged, educational; warm, clear |
| Male | Enrique M. Nieto | `gbTn1bmCvNgk0QEAVyfM` | Mexican, middle-aged narrator; credible, unhurried |

Picked like the map above (Voice Library, informative/educational, adult, by a year of use) from 12
female and 12 male Latin American and Mexican voices; four candidates spoke the same dental line
("Si sus encías sangran al cepillarse, no deje de cepillarse: avísele a su dentista.", 82 characters
each) and local Whisper heard all four word for word. **Not yet heard by the owner**: swap without a
deploy with `DENTVID_ELEVEN_VOICE_ES_AMERICAS_<F|M>` (checked before `DENTVID_ELEVEN_VOICE_ES_<F|M>`).
Library voices speak through the API without being added (tried 2026-12-02); `elevenlabs-add-voices.mjs`
lists both, so `--dry-run` shows whether they are in the account. Spain, and every country not listed,
keeps Lydia and Emilio. A Lydia or Emilio id stored by a clinic in the Americas (the cards played the
Castilian samples to every Spanish clinic until 2026-12-02) is not offered to it any more: it is
narrated by the Latin American voice of the same narrator, with the usual "narrator voice not allowed"
log, and its next save stores the voice the cards now play.

Elise (`EST9Ui6982FZPSi7gCHi`, warm natural US) was heard too and is kept only
as a commented alternative. Italian and Portuguese are profile languages but
not site languages; they still use Sarah and Max (TODO in the code).

These were chosen by description, use, accent label and a transcription
check, not by a human ear. **The owner should listen to the 14 takes before
the first deploy**, and swap any voice without a deploy with
`DENTVID_ELEVEN_VOICE_<LANG>_<F|M>=<voice id>` in Coolify. To make a swap
permanent, change `ELEVEN_VOICES` and the voice-map test.

### Model

`eleven_multilingual_v2` stays the model. It speaks all eight languages with
these voices, takes `voice_settings` with speaker boost, and was the model the
samples were judged on. `eleven_v3` / `eleven_v4` are more expressive and read
audio tags, but expressiveness is what a calm clinical explainer does not
need, and a take varies more between runs. `eleven_flash_v2_5` and
`eleven_turbo_v2_5` are cheaper and faster but lower quality. Change it with
`DENTVID_ELEVEN_MODEL` only after listening to a week of videos on the new
model.

**Japanese is the exception: `eleven_v3`** (`ELEVEN_MODEL_BY_LANGUAGE`, KM-69).
The first real Japanese render on this stack (2026-12-01) was garbled on v2:
transcribed back, 冷たい水 came out as 冷たい、誰が, 歯石や着色 as 歯石やセキュロ,
根元 as 小物根 and 歯科医に診て as 歯科医院くに来て. Two other Japanese library
voices (Konoha, Kyoko) on v2 garbled the same words, so it is the model's
kanji readings, not the voice. The same voice and text on `eleven_v3` with
`language_code: "ja"` came back word for word (`eleven_turbo_v2_5` nearly:
水 → 混ぜ). v3 takes stability 0, 0.5 or 1 only, so Japanese is sent 0.5.
One take was checked: listen to a Japanese week before relying on it, and set
`DENTVID_ELEVEN_MODEL_JA` to go back without a deploy.

### Pronunciation

The transcription check found no misread dental term in the eight languages
on v2 except Japanese (above), so no pronunciation dictionary is used. If a clinic hears one, the fix for this model is to
respell the word in the narration text (aliases); phoneme (IPA) rules apply
only to some models.

Request sent per video:

```
POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128
xi-api-key: $ELEVENLABS_API_KEY
{ "text": "...", "model_id": "eleven_multilingual_v2",
  "voice_settings": { "stability": 0.6, "similarity_boost": 0.8, "style": 0, "use_speaker_boost": true },
  "apply_text_normalization": "on",   <DentVideo only>
  "seed": <FNV-1a of "<clinic id>|<week>", 0..4294967295; DentVideo only> }
```

Since 2026-12-04 (elite pipeline, speech layer v2, KM-137 to KM-139):
- `apply_text_normalization: "on"` is sent to `eleven_multilingual_v2` only. ElevenLabs
  documents "on" for turbo/flash v2.5 as Enterprise-only, and it is unverified on `eleven_v3`
  (Japanese), so those keep the API default ("auto"). It is the safety net behind our own
  `speech-text.ts`, which runs first. It is opt-in (`ElevenConfig.normalize`, set by
  `resolveVoice`): ClipForge narration is unchanged, and `steps/tts.test.ts` pins its body.
- A seed per clinic and week (`elevenSeed`, key `voiceSeedKey` = clinic id + the video's own
  week): best-effort determinism per ElevenLabs, so a re-voiced video of that week sounds closer
  to its siblings. The week render, a restyle and a change request all send the original week's
  seed; a video with no valid week sends none.
- Turkish times and grouped numbers are left as written: `.` is a decimal mark only before
  exactly one digit (`15.30'da`, `9.00-18.00` stay), and nothing starting with 0, after `+`, or
  next to another digit group (`0532 123 45 67`, `1 500 lira`) is converted; `2. Molar` (an
  ordinal followed by a word) is not read as a cardinal; `3,5'e` → `üç buçuğa`.
- Turkish digits are spelled out with their case suffix joined (`%80'i` → `yüzde sekseni`,
  `3. gün` → `üçüncü gün`, `3,5` → `üç buçuk`); Polish numbers before a known noun take its case
  (`po 2 tygodniach` → `po dwóch tygodniach`). `spoken-numbers.ts`.
- Respellings and known acronyms live in one lexicon per language (`lexicon.ts`), each with how
  it was verified (local faster-whisper round trip, the owner's ear, or not yet).
- What the voice would still misread (the other language's decimal mark, Roman numerals,
  unknown capitals, links and emoji, stray symbols) goes back to the narrator
  (`spokenFormProblems`, KM-139).
None of this has been heard yet: the paid voice eval V1 is the check.

Voice settings for calm explainer narration: stability 0.6 (up from 0.5) so
the five videos of a week sound like the same unhurried person; similarity 0.8
stays close to the recorded speaker; style 0 so nothing sounds performed;
speed is the voice's own (the cuts follow silence detection). The samples were
generated with the voices' default settings, so the first real week is the
first time these exact settings are heard.

`language_code` is sent only to models that document language enforcement
(`eleven_turbo_v2_5`, `eleven_flash_v2_5`, `eleven_v3`); `eleven_multilingual_v2`
detects the language from the text.

### Turkish samples, 2026-12-03 (KM-130, KM-134)

The owner found the Turkish samples' voice "çok yapay". Those files were made on 2026-11-15/17 with
OpenAI `tts-1-hd` (`nova`, an English voice), not with the ElevenLabs voices above; nothing a clinic
gets today sounds like them. Measured on the audio (free, local): rate and pitch movement were
normal; the scripts were chopped into 5-6-word sentences, so every few words the voice fell and
paused. The fix is in the text, not the settings: the narrator joins points the way people speak
(most Turkish sentences 8-14 words, no list after a colon), with an extra pass when a draft is
chopped (`script-logic.ts`, `narrate.ts voiceSlips`). The settings were left as they are because
none has been heard on Turkish yet; a two-take stability check (0.6 vs 0.5) is proposed before the
samples are re-rendered. Details and the rewritten scripts: `docs/TR_SAMPLE_REWRITES.md`.

## Timing and loudness

Nothing changes after synthesis. The same mastering chain runs on the audio (`worker/src/dental/audio-master.ts`: trimmed edges, shortened
long pauses, about -14 LUFS / -1 dBTP), so the loudness checks still apply. The
cuts between scenes are still placed by silence detection on the mastered voice
(`detectPauses` + `snapScenesToPauses`), so the plain endpoint is used, not
`/with-timestamps`. The per-language tempo factors were measured on OpenAI `tts-1-hd`
only; ElevenLabs keeps its own pace (factor 1).

## When ElevenLabs fails

There is no other provider. A failed synthesis (missing key: nothing is
sent; non-2xx: bad key, quota used up, unknown voice, outage; no answer within
60 s; an empty body) is tried **once more**; if that fails too the video
fails with `narration failed on ElevenLabs after 2 tries: …`
(`worker/src/remotion/voiceover.ts`). A silent video is never made:

- **Weekly run:** the narration is tried twice in place
  (`NARRATION_TRIES`), the topic is re-attempted once, and the voice-down
  breaker stops paying for scripts once two topics could not be voiced. A
  week with no usable video is retried with backoff, and the owner gets the
  week-failed alert with the error. A refusal (quota used up, bad key) is
  remembered for 6 hours under "ElevenLabs" so the next weeks stop at the
  pre-flight before spending, and the owner gets the urgent
  "ElevenLabs is refusing" alert.
- **Change and restyle:** tried twice; the card says the update did not work
  and the old video stays.
- **Pre-flight and daily check** (`worker/src/dentvid/provider-health.ts`):
  `GET /v1/user/subscription` (free): a bad key or used-up character quota
  stops weeks before they spend and alerts the owner.

## Cost

A DentVideo narration is about **370–410 characters**. ElevenLabs bills
**0.44 credits per character**, not one. Measured in the paid voice eval of
2026-12-06 (V1), on `eleven_multilingual_v2` and on v4 alike: 468 characters
were billed 206 credits, 249 → 110, 329 → 145, 209 → 92, 363 → 160, 288 → 127.
The estimate used to take a character for a credit, about 2.3x too high
(`docs/KNOWN_MISTAKES.md` KM-149). So:

```
credits per video ≈ characters × 0.44        (ELEVEN_CREDITS_PER_CHAR, worker/src/dental/elevenlabs.ts)
cost per video    ≈ credits × plan rate per credit
```

| Plan (Nov 2026 list prices, check before buying) | Rate per 1k credits | Per video (~400 chars, ~176 credits) | Per clinic week (5 videos) |
|---|---|---|---|
| Creator: $22 / 100k credits | $0.22 | ~$0.04 | ~$0.19 |
| Pro: $99 / 500k credits | ~$0.20 | ~$0.035 | ~$0.17 |
| OpenAI `tts-1-hd` (no longer used, for comparison; billed per character) | $0.03 / 1k characters | ~$0.012 | ~$0.06 |

At the measured factor 100k credits cover about 570 videos, i.e. about 113
clinic weeks a month: **about 26 Starter clinics** (4.3 Mondays a month each).

**What did not change (on purpose).** The correction is to the estimate only:
the metered cost in the logs (`estUsd`), the CLI and the benches. Everything
that caps or warns still takes a character for a credit, so it is on the safe
side by the same 2.3x:

- the spend guard's reservations and every cap built on them (below): no
  reservation was lowered, so no more jobs fit under the same caps;
- the look-ahead alert (below): it warns earlier than it must;
- the planning numbers in the rest of this section and in `docs/CAPACITY.md`:
  they were worked out at one credit a character and are kept as the
  conservative figure. At 0.44 a plan lasts about 2.3 times as long.

`DENTVID_ELEVEN_CREDITS_PER_CHAR` changes the factor for the estimate (a model
that bills differently); it never reaches a reservation. Re-measure after a
model or plan change: the text-to-speech response carries the credits billed
in its `character-cost` header (that is where the six pairs above come from).

Planning at one credit a character (conservative): 100k credits cover about 250
videos, i.e. about 50 clinic weeks a month: **about 11 paying clinics** (4.3
Mondays a month each), not 50. Size the plan to
the number of active clinics × ~4.3 weeks × 5 videos × ~400 characters, plus
top-ups and restyles. Measured 2026-12-02: Creator plan, 129,774 characters a
month (with rollover), usage-based billing off, so about 13 paying clinics at
the spend guard's 450 characters per narration; Pro (500k) carries ~50.

**Practice (2026-12-02): 14 narrations a week, not 5.** Practice makes 7 videos a week and every
one again in the clinic's second language, narrated by that language's voice of the clinic's
narrator (female/male, `ELEVEN_VOICES`; the first language's voice pick decides the gender). Only
the 8 languages with a native voice pair are offered as a second language (not Italian or
Portuguese). Per Practice clinic: ~5,070 characters a week at the measured 362 a narration, 6,300
at the guard's 450; ~22,000 / **27,300 a month**. The Creator plan (129,774) therefore carries
**4 Practice clinics** (5 at the measured length) or 13 Starter clinics; Pro (500k) about 18 Practice
clinics (all of these at one credit a character, see above). Cost per Practice clinic-week ≈
$0.49–0.61 on Creator at the measured 0.44 credits a character ($1.11–1.39 at one). Details and the mix rule:
docs/CAPACITY.md "the new Practice plan". A second-language narration that fails is tried twice in
place like any week video's; two that fail stop the run's other versions before they pay for text
(their own voice-down breaker), and the first-language week is never affected.

**Look-ahead alert (2026-12-02).** Once a day, with the digest, the worker reads
the plan's count, limit and reset date (free `GET /v1/user/subscription`) and
the paying clinics' narrations a week by plan (Starter 5, Practice 14), and emails the owner (`ttsQuotaLow`, one a day)
when the characters left will not cover every paying clinic's weekly batch
until the reset, or when the plan's monthly limit carries fewer clinics than
are paying: *urgent* when even the next batch is not covered, else a
*warning* (`worker/src/dentvid/provider-health.ts` `dailyTtsQuotaCheck`,
tests `tts-quota.test.ts`). Before this, the only signal was the refusal
once the quota was already used up, i.e. after week videos had started
failing.

### Metering and spend guard

- Each narration logs `dentvid: narration tts metered` with `provider`, `model`,
  `chars` and `estUsd` (the characters × 0.44 credits × the plan rate; before
  2026-12-06 it was logged at one credit a character, 2.3x too high).
- The characters are also counted in Redis (best effort): per month
  `dv:tts:chars:<provider>:month:YYYY-MM`, per clinic per day
  `dv:tts:chars:<provider>:clinic:<id>:YYYY-MM-DD`. Compare the monthly count
  with the plan's credit quota.
- The spend guard (`worker/src/dentvid/spend-guard.ts`) reserves money before
  a job runs. Every default estimate grows by the ElevenLabs surcharge per
  narration (450 chars × (ElevenLabs rate − the $0.03 / 1k already in the base
  estimates), about $0.12 at the default rate; still one credit a character,
  `RESERVED_CREDITS_PER_CHAR`, not the measured 0.44): week +5 narrations, top-up +3,
  restyle +1, change +1, recording +0. The per-clinic daily cap and the
  global daily cap (40 clinics' weeks when the clinic count is unknown) grow
  with the estimates. An explicit `DENTVID_COST_*_USD` is taken as the whole estimate.

## Transcription

`transcribe()` (`worker/src/steps/transcribe.ts`) is used for DentVideo's
uploaded recordings and ClipForge's source videos:

1. **Local faster-whisper** (`worker/whisper-service`, `WHISPER_LOCAL_URL`):
   runs on our own server, no per-minute cost.
2. **ElevenLabs Speech-to-Text** when the local service is not configured or
   fails: `POST /v1/speech-to-text` with `model_id=scribe_v1`, the clinic's
   language as `language_code` and word timestamps. Only spoken words are
   kept (spacing and audio-event tokens are dropped). Billed per audio minute
   on the ElevenLabs plan; the spend guard's recording estimate covers it.

There is no OpenAI fallback any more.
