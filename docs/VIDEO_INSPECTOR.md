# Video inspector: every render is checked before the dentist sees it

Owner rule (2026-12-09): a clinic never gets a video with a wrong sentence, a bad narration or a
visible defect. Every check before this one read the *plan*; none looked at the finished file. The
inspector does: after the render, before the video is stored.

Code: `worker/src/dentvid/inspect/` plus a small hook in `worker/src/dentvid/jobs.ts`.

## Modes and rollout (`DENTVID_INSPECT`)

| Value | What it does |
|---|---|
| `shadow` (**the default when the variable is unset**, and for any unknown value) | The full inspection runs on every video. Findings and spend are logged and the owner gets one short digest per run. **Nothing is held, repaired or re-voiced: deliveries are exactly as without the inspector.** An inspector failure costs no delivery either |
| `on` (explicit opt-in; `enforce` is read the same) | Everything below: repair, re-voice, hold |
| `off` | No inspection, no spend. The test setup uses this |

Rollout: deploy with the variable unset (shadow), read the digests of real Monday videos for the
false-positive rate, tune, and only then set `DENTVID_INSPECT=on`. The rest of this document
describes `on` unless it says shadow.

The shadow digest (`gate.ts shadowDigest`): one owner alert per week run ("Video inspector (shadow
mode): report only, deliveries unchanged") with the number inspected, how many were clean, how
many would have been repaired or held, how many could not be inspected, the spend, and one line per
flagged video (category, severity, fix, problem). For the other render paths (a change request, a
restyle, a second-language version) a digest is sent only when the video would not have passed.
Digests go through the owner-alert channel, so its hourly budget applies on a busy Monday; every
inspection is also in the worker log ("video inspected (shadow: delivery unchanged)").

## What happens to a render

```
render ─ evidence (free) ─ inspection (Claude) ─ clean ───────────────────────────→ stored, shown
                                │
                                ├─ fixable here ─ repair ─ render ─ inspect again (at most 2 rounds)
                                ├─ text finding ─ writer + both reviewers again ─ new voice + render ─ inspect again
                                └─ anything else, or a bound reached ─────────────→ HELD + owner alert
```

1. **Evidence, free** (`evidence.ts`, `audio.ts`): frames at every card change (after the text has
   settled), every 1.5 s and the last frame, scaled to 540x960; the render plan; the subtitle cues;
   a transcript of the finished audio (ElevenLabs Scribe; see "Transcription" below: this is the one
   paid part of the evidence, about a third of a cent); measurements (black
   frames, dark frames, aspect ratio, loudness, true peak, silences); and the deterministic checks:
   the KNOWN_MISTAKES scanners over the text as rendered, dark scenes, card changes inside a spoken
   sentence, and the narration checks below.
2. **Inspection** (`inspector.ts`): one Claude call with the frames as images and the evidence as
   text. The system prompt carries the whole known-mistakes register (`register.ts`, generated from
   `docs/KNOWN_MISTAKES.md` by `scripts/sync-inspect-register.mjs`). The reply is JSON validated by
   zod (`schema.ts`): findings with category (text, caption, imagery, logo, frames, claims, polish,
   audio, script), severity, scene and time, and a concrete fix (`repick_clip`, `repick_photo`,
   `retime`, `rewrite`, `revoice`, `rerender`, `none`). The model also reads the script for
   awkward or unnatural sentences, grammar errors and wrong facts in the clinic's language
   (category `script`, fix `rewrite`).
3. **Repair** (`loop.ts`, `gate.ts`): another stock clip, other library photos, cards re-timed to
   the voice, the narration made again, a plain re-render, or a rewrite through the existing writer
   and both reviewers (`produceVideo` with the inspector's note, exactly as a clinic's change
   request). Then render and inspect again.
4. **Bounds, all in code:** at most 2 repair rounds per video (`DENTVID_INSPECT_ROUNDS` can only
   lower it), at most 1 paid re-voice, one plain re-render, and a hard spend cap per video
   (`DENTVID_INSPECT_USD_CAP`, default $0.90) checked before every paid step.
5. **Held**: whatever is not clean when a bound is reached, has a finding with no automatic fix, or
   could not be inspected at all.

### Narration checks (owner priority: no wrong sentence, no bad narration)

| Check | How | Fix |
|---|---|---|
| Missing, extra or garbled words | transcript of the final audio against the approved script, word by word (edit distance; numbers compared as spoken and as written). More than 8% of the words, or a run of more than 2, blocks | re-voice |
| Wrong language, accent switch | the transcriber's detected language against the script's | re-voice |
| Clinic name or treatment term mispronounced | the clinic's name and the topic's service must be heard as written | re-voice |
| Clipped start or end | the first or last script word missing from the transcript; or sound from the first sample / to the last | re-voice |
| Long silences | more than 1.6 s inside the narration, 1.5 s before it, 4.5 s after it | re-voice / re-time |
| Clicks | a burst of sound under 40 ms inside a pause | re-voice |
| Distortion | true peak above -0.5 dBTP | re-voice |
| Loudness | outside -14 LUFS ±1 | re-render (the loudness pass corrects it) |
| Speech rate | outside 70 to 135% of the language's normal rate | re-voice |
| Unnatural sentences, grammar, wrong facts | read by the model | rewrite (writer + reviewers) |

Limits, stated plainly:

- **No ElevenLabs word timings exist in the pipeline.** `dental/elevenlabs.ts` calls the plain
  text-to-speech endpoint, not `/with-timestamps`. The switch was considered on 2026-12-09 and
  **not made, because its price could not be confirmed**: the API reference, the capabilities page
  and <https://elevenlabs.io/pricing/api> do not state what `/with-timestamps` costs (text to
  speech is priced per character and no surcharge is listed, but "not listed" is not "the same").
  One narration through the dashboard's usage view would settle it. Note also that the alignment
  describes the *input text*, not what was actually pronounced, so it would add timings but not a
  second check of the words. The word comparison rests on the transcript.
- **The transcript is asked for in the script's language** (Scribe's `language_code`), which gives
  the best word accuracy. The price of that: a narration in the wrong language shows up as a large
  word mismatch (still a blocking finding, still re-voiced or held) rather than as the dedicated
  "wrong language" finding, which only a local whisper service reports.
- An accent switch that the transcriber still hears as the right language is not caught by
  measurement; the model cannot hear audio either. The thresholds above are first values and have
  not been tuned on real renders.

### Transcription

`evidence.ts finalTranscript`: **ElevenLabs Scribe is the primary engine** (`transcribeEleven` of
`steps/transcribe.ts`, the key production already has). The local faster-whisper service is used
only where `WHISPER_LOCAL_URL` is set (production has none: the VPS has two shared cores), and
Scribe takes over if it fails.

Price: <https://elevenlabs.io/pricing/api> (read 2026-12-09) lists Speech to Text, Scribe v2, at
**$0.20 per hour** of audio, so a 30-second video is $0.0017. The page does not list `scribe_v1`,
the model id the code asks for by default, so the inspector counts **$0.40 per hour** ($0.0033 for
30 s; `DENTVID_SCRIBE_USD_PER_HOUR` changes it). Each transcript is added to the video's spend
before the cap is checked, lands in the same metered entry as its inspection, and so is in the
daily cost monitor.

## Fail closed

"Could not check" is never "clean" (in `on`; in shadow the same cases are counted in the digest as
"could not be inspected" and the video is delivered as it would have been):

- Claude unreachable, an API error, a refusal, a cut-off reply, a reply that is not JSON, does not
  match the schema, counts fewer frames than were sent, or says "clean" next to a blocking finding:
  **not inspected, held, owner alerted**.
- No frames could be read: held.
- No transcript of a narrated video (Scribe answers an error, the key is missing, the quota is
  used up, or the transcript comes back empty): held. `DENTVID_INSPECT_TRANSCRIPT=optional` turns this into a note; do not set it without the
  owner's decision.
- The inspector is Claude-only. With `LLM_PROVIDER=openai` it makes no Anthropic call and holds
  every video. There is no OpenAI fallback.
- It never selects a Fable model: `lib/model-policy.ts` refuses one in the request builder and in
  the text adapter, `DENTVID_INSPECT_MODEL` falls back to the default for one, and
  `lib/model-policy.test.ts` fails if any worker source or config names one.

## What a held video means for the Monday week

**A bad video is never delivered. A clean week is five videos; a week with a held video is still
five whenever a replacement can be made, and four clean ones when it cannot.**

- `VideoGate.settle` is the single gate after `produceWeek`: a video goes on only with a clean
  verdict for the very file it would deliver. A held video becomes a rejected package with the
  internal reason in `error` (`held by the video inspector: ...`). It is stored as a row the clinic
  never sees (no video, no findings text), exactly like any technical failure.
- The week's existing **top-up** then makes another topic in its place (one round, inside the spend
  guard). The replacement is inspected like any other video.
- If the week still ends short, the existing **short-week alert** goes to the owner and the clinic
  gets the clean videos it has.
- Every held video also raises its own owner alert (`videoHeldAlert`, once per video and week):
  which video, why, the findings, what was tried, what it cost.
- If *every* video of a run is held (Claude is down), nothing is stored and the week job fails as
  transient: BullMQ retries it later, and the existing "delayed" path tells the owner if all
  attempts fail.
- Other render paths (a clinic's change request, "other voice / other photos", a restyle, a
  second-language version) have no top-up: `mustBeClean` throws, the clinic keeps the video it has
  (or that language version is not made), and the owner is alerted through that path's existing
  alert plus the held-video alert. These paths repair picture findings only (no paid re-voice).
- Not covered: clips cut from a clinic's own recording (`runDentvidRecording`). They are the
  clinic's footage, not a generated video.

## Cost

Model: `claude-sonnet-5-5`, effort `high` (the model the reviewers use). Prices from
<https://platform.claude.com/docs/en/about-claude/pricing> (read 2026-12-09): Sonnet 5.5 $2 per
million input tokens, $10 per million output tokens, cache read $0.10 per million; Haiku 5.5 $0.10
/ $0.50. An image costs about width x height / 784 tokens.

One inspection: 24 frames at 540x960 (662 tokens each, 15.9k) + about 2.5k of plan, transcript and
measurements + a 9k system prompt read from the cache + about 4k output tokens including thinking,
plus the Scribe transcript (counted at $0.005, above what 30 to 45 s cost at $0.40 an hour).

| | Sonnet 5.5 (default) | Haiku 5.5 |
|---|---|---|
| One inspection, transcript included | $0.083 | $0.009 |
| Clean video, or any video in shadow mode (one inspection) | $0.08 | $0.01 |
| Worst video the loop allows in `on` (3 inspections, 2 rewrites each with a new narration) | $0.80, capped at $0.90 | $0.58 |
| Clinic-week, 5 clean videos (and every shadow week) | $0.45 | $0.05 |
| Clinic-week, all 5 at the worst case (`on` only) | $4.03 (cap: $4.50) | $2.89 |

These are estimates from token arithmetic; no paid call was made to measure them. The worst case is
dominated by the rewrites ($0.14 of text and $0.135 of ElevenLabs narration each), not by the
inspections. Against the plans: a typical month is about 4.3 weeks x $0.45 = **$1.95 a clinic**,
4.0% of Starter ($49) and 2.5% of Practice ($79; a Practice week has more videos and versions, so
its own figure is higher in proportion). A month in which every video of every week hit
the worst case would be about $17, which the per-video cap bounds and the owner alerts make loud.

**Cheaper split, if wanted (not built, one sentence to the owner first):** Haiku 5.5 looks at every
video first ($0.004) and Sonnet only inspects the ones Haiku does not pass. At a typical week that
saves about $0.38 a clinic-week; the risk is that Haiku misses a defect Sonnet would have seen, and
the owner's priority is that none gets through. With the typical cost already under 4% of the
cheapest plan, the recommendation is to stay on Sonnet for every video.

What is actually spent is metered per call (token usage at the price above) into the ops store
(`inspect/spend.ts`) and added to the daily cost monitor (`jobs/cost-monitor.ts`, field
`inspector`).

**Spend guard** (`spend-guard.ts`, `inspectorReservePerVideoUsd`): every estimate the guard reserves
now includes the inspector, per narrated video of the operation: nothing when it is off (or text is
on OpenAI, where it makes no call), **$0.10 in shadow** (one inspection and its transcript), and
**the whole per-video cap, $0.90, in `on`**, because the cap is the worst case the repair loop can
reach. The reserved amounts:

| Operation | `off` | `shadow` (default) | `on` |
|---|---|---|---|
| Week (5 videos) | $2.21 | $2.71 | $6.71 |
| Top-up (3) | $1.36 | $1.66 | $4.06 |
| Change (1) | $0.52 | $0.62 | $1.42 |
| Restyle (1) | $0.15 | $0.25 | $1.05 |
| Practice extras (9 narrations) | $2.89 | $3.79 | $10.99 |

The caps that are derived from the week estimate (the global daily cap of 40 weeks, each clinic's
daily cap, the scaled per-clinic caps) grow with it, so a normal Monday is not parked. The base
monthly cap (`DENTVID_MONTHLY_USD_CAP`, default $300) does not: **before switching to `on`, check
it against the number of clinics**, because the guard then reserves about 2.5 times as much per
week as it does in shadow, although what is actually spent on a clean week is the same $0.45.

## Switches (worker environment)

| Variable | Default | Meaning |
|---|---|---|
| `DENTVID_INSPECT` | `shadow` | `shadow`: inspect and report, change nothing. `on`: repair and hold. `off`: no inspection (the test setup). Any other value is read as `shadow`, and `config-guard.ts` reports it |
| `DENTVID_SCRIBE_USD_PER_HOUR` | `0.40` | What an hour of Scribe transcription is counted at |
| `DENTVID_INSPECT_MODEL` | `claude-sonnet-5-5` | A Claude model id. Anything else, or a banned family, falls back to the default with a warning |
| `DENTVID_INSPECT_EFFORT` | `high` | `low`, `medium`, `high`, `xhigh`, `max` |
| `DENTVID_INSPECT_ROUNDS` | `2` | 0 to 2 repair rounds |
| `DENTVID_INSPECT_USD_CAP` | `0.90` | Hard spend cap per video, in USD |
| `DENTVID_INSPECT_FRAMES` | `24` | Most frames per inspection |
| `DENTVID_INSPECT_FRAME_PX` | `960` | Long edge of a frame |
| `DENTVID_INSPECT_TRANSCRIPT` | required | `optional`: a missing transcript is a note, not a hold |
| `WHISPER_LOCAL_URL` | unset | Only where a local faster-whisper service exists: used before Scribe |

## Before the first deploy (nothing here has been deployed)

1. **Deploy in shadow**: leave `DENTVID_INSPECT` unset. Deliveries do not change. Needs only what
   production already has (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`); no whisper service.
2. Shadow spends real money: about $0.08 a video, $0.45 a clinic-week. The deploy is the owner's
   approval of that spend.
3. Read the digests of one or two real Mondays: what would have been held, and was it right? The
   strictness has only been exercised with mocked model replies, and the narration thresholds
   (word error rate, click and silence lengths) are first values. A too-strict inspector costs
   clinics videos once it is `on`; a too-lenient one defeats the purpose.
4. Check the Monday run's duration: one model call, one transcript and some ffmpeg work per video,
   roughly a minute each on the 2-core worker.
5. Only then set `DENTVID_INSPECT=on`, after checking `DENTVID_MONTHLY_USD_CAP` (see "Spend guard").

## Dry run (free)

`cd worker && npx tsx scripts/inspect-dry-run.ts` runs seven scenarios end to end on files made by
ffmpeg, with the model's replies mocked: clean, a fixable picture, a wrong narration made again, an
unfixable finding, Claude unavailable, malformed output, the spend cap. No network, no key (the
transcript is injected, so Scribe is not called).

## Tests

`worker/src/dentvid/inspect/*.test.ts`, `worker/src/dentvid/jobs-inspect.test.ts` (the inspector
inside a real week run), `worker/src/lib/model-policy.test.ts`.
