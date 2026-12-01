# DentVideo narration (TTS)

DentVideo narrates every video with a text-to-speech voice. Two providers are
built in:

| Provider | When | Voices |
|---|---|---|
| OpenAI `tts-1-hd` | default, and the fallback | `nova` (female) / `onyx` (male); Arabic uses `shimmer` / `echo` (`worker/src/dental/voice.ts`) |
| ElevenLabs `eleven_multilingual_v2` | `DENTVID_TTS_PROVIDER=elevenlabs` | per language × narrator in `worker/src/dental/elevenlabs.ts` |

Every clinic picks its narrator in **Settings → Narrator voice: Female / Male**
(`profile.narratorVoice`, default female). The choice applies to both
providers, to new weekly videos and to restyles.

## Switching ElevenLabs on

ElevenLabs is built but **off** until the worker has a key. The owner has a
paid plan (Creator, 2026-12: about 130k credits a month), which allows
commercial use. **The free plan does not**: never switch on with a free key.

1. **Create an API key**: ElevenLabs → Developers → API keys → Create key.
   Restrict it to **Text to Speech** (access: on). Everything else can stay
   off. Copy the key once; it is not shown again.
2. **Add the narrator voices to the account** (ElevenLabs → Voices → Voice
   Library, search each name below or open
   `https://elevenlabs.io/app/voice-library?voiceId=<id>` → "Add to my
   voices"). The 16 voices in the map fit the Creator plan's 30 voice slots.
   Having them in "My voices" makes sure the API key's account can use them;
   a voice that disappears from the library makes that language fall back to
   OpenAI (logged), never break a video.
3. In Coolify, on the **worker** service (not web), set:
   ```
   DENTVID_TTS_PROVIDER=elevenlabs
   ELEVENLABS_API_KEY=<the key>
   DENTVID_ELEVEN_USD_PER_1K_CHARS=0.22   # Creator plan rate; optional, default 0.30
   ```
   Paste the key only into Coolify's environment field, never into a chat,
   commit or log.
4. Redeploy the worker. Nothing on the web side changes.
5. Check the first run's logs for `dentvid: narration tts metered` with
   `provider: "elevenlabs"`. A `dentvid: elevenlabs tts failed, narrated with
   openai` line means a video fell back (see below); `401` there means the key
   or its Text to Speech permission is wrong, `404` / `voice_not_found` means a
   voice from step 2 is missing.

To switch back, set `DENTVID_TTS_PROVIDER=openai` (or remove it) and redeploy.

### All settings

| Variable | Default | Meaning |
|---|---|---|
| `DENTVID_TTS_PROVIDER` | `openai` | `elevenlabs` to narrate with ElevenLabs |
| `ELEVENLABS_API_KEY` | none | needed for ElevenLabs; without it every video falls back to OpenAI |
| `DENTVID_ELEVEN_MODEL` | `eleven_multilingual_v2` | ElevenLabs model id |
| `DENTVID_ELEVEN_VOICE_<LANG>_<F\|M>` | the map below | per-language voice override, e.g. `DENTVID_ELEVEN_VOICE_DE_F=<voice id>` |
| `DENTVID_ELEVEN_USD_PER_1K_CHARS` | `0.30` | cost estimate for logs and the spend guard |
| `DENTVID_TTS_CHARS_PER_VIDEO` | `450` | characters budgeted per narration by the spend guard |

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

Elise (`EST9Ui6982FZPSi7gCHi`, warm natural US) was heard too and is kept only
as a commented alternative. Italian and Portuguese are profile languages but
not site languages; they still use Sarah and Max (TODO in the code).

These were chosen by description, use, accent label and a transcription
check, not by a human ear. **The owner should listen to the 14 takes before
switching on**, and swap any voice without a deploy with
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

### Pronunciation

The transcription check found no misread dental term, so no pronunciation
dictionary is used. If a clinic hears one, the fix for this model is to
respell the word in the narration text (aliases); phoneme (IPA) rules apply
only to some models.

Request sent per video:

```
POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128
xi-api-key: $ELEVENLABS_API_KEY
{ "text": "...", "model_id": "eleven_multilingual_v2",
  "voice_settings": { "stability": 0.6, "similarity_boost": 0.8, "style": 0, "use_speaker_boost": true } }
```

Voice settings for calm explainer narration: stability 0.6 (up from 0.5) so
the five videos of a week sound like the same unhurried person; similarity 0.8
stays close to the recorded speaker; style 0 so nothing sounds performed;
speed is the voice's own (the cuts follow silence detection). The samples were
generated with the voices' default settings, so the first real week is the
first time these exact settings are heard.

`language_code` is sent only to models that document language enforcement
(`eleven_turbo_v2_5`, `eleven_flash_v2_5`, `eleven_v3`); `eleven_multilingual_v2`
detects the language from the text.

## Timing and loudness

Nothing changes after synthesis. The same mastering chain runs on either
provider's audio (`worker/src/dental/audio-master.ts`: trimmed edges, shortened
long pauses, about -14 LUFS / -1 dBTP), so the loudness checks still apply. The
cuts between scenes are still placed by silence detection on the mastered voice
(`detectPauses` + `snapScenesToPauses`), so the plain endpoint is used, not
`/with-timestamps`. The per-language tempo factors were measured on `tts-1-hd`
only; ElevenLabs keeps its own pace (factor 1).

## Fallback

When ElevenLabs is selected but cannot narrate a video, that video is narrated
by OpenAI and the reason is logged at warn level
(`dentvid: elevenlabs tts failed, narrated with openai`). This happens when:

- `ELEVENLABS_API_KEY` is missing (no request is sent),
- the API answers non-2xx (bad key, quota used up, unknown voice, outage),
- the request takes longer than 60 s,
- the answer has no audio.

The next video tries ElevenLabs again. The OpenAI path keeps its own fallback
to `tts-1-hd`. Nothing fails silently, and the video is always narrated.

## Cost

A DentVideo narration is about **370–410 characters**. ElevenLabs bills one
credit per character on `eleven_multilingual_v2`, so:

```
cost per video ≈ characters × plan rate per character
```

| Plan (Nov 2026 list prices, check before buying) | Rate | Per video (~400 chars) | Per clinic week (5 videos) |
|---|---|---|---|
| Creator: $22 / 100k credits | $0.22 / 1k | ~$0.09 | ~$0.44 |
| Pro: $99 / 500k credits | ~$0.20 / 1k | ~$0.08 | ~$0.40 |
| OpenAI `tts-1-hd` (for comparison) | $0.03 / 1k | ~$0.012 | ~$0.06 |

100k credits cover about 250 videos, i.e. about 50 clinic weeks a month. Size
the plan to the number of active clinics × ~4.5 weeks × 5 videos × ~400
characters, plus restyles.

### Metering and spend guard

- Each narration logs `dentvid: narration tts metered` with `provider`, `model`,
  `chars` and `estUsd`.
- The characters are also counted in Redis (best effort): per month
  `dv:tts:chars:<provider>:month:YYYY-MM`, per clinic per day
  `dv:tts:chars:<provider>:clinic:<id>:YYYY-MM-DD`. Compare the monthly count
  with the plan's credit quota.
- The spend guard (`worker/src/dentvid/spend-guard.ts`) reserves money before
  a job runs. With ElevenLabs selected, every default estimate grows by the
  ElevenLabs surcharge per narration (450 chars × (ElevenLabs rate − OpenAI
  rate), about $0.12 at the default rate): week +5 narrations, top-up +3,
  restyle +1, recording +0. The per-clinic daily cap default grows with the
  estimates (never below $5), and the global caps grow per active clinic as
  before. An explicit `DENTVID_COST_*_USD` is taken as the whole estimate.
