# ClipForge clip quality

How ClipForge picks and dresses the clips it cuts from a long video, what was weak, what changed on
2026-12-01, and what is still unproven.

## Pipeline (worker/src/pipeline.ts)

| Step | Code | Notes |
|---|---|---|
| Download, audio | `steps/download.ts`, `steps/extract-audio.ts` | |
| Transcription | `steps/transcribe.ts` | word timestamps; whisper-1 fallback has no punctuation |
| Sentence segments | `steps/score.ts` `buildSentenceSegments` | punctuation, or pauses when there is none |
| **Moment selection** | **`steps/select-moments.ts`** (new) | spans, score, on-screen title, caption, emphasis words |
| Reframe to 9:16 | `steps/reframe.ts` | face detection, median crop offset |
| Render | `steps/render.ts` | ffmpeg: cut, crop, karaoke ASS captions, hook, loudnorm, music, logo |
| Hook card (optional) | `steps/hook-overlay.ts`, `remotion/HookOverlay.tsx` (new) | off by default |
| Thumbnail | `steps/thumbnail.ts` | |

## What was weakest

Moment selection. Captions (word-level karaoke with keyword pop, width-aware chunking, CJK) and
reframing (face-tracked crop) were already solid and tested. Selection was one free-form JSON call
(Haiku) that:

- returned **timestamps**, which the model can invent (clamped afterwards, but a clamped span starts or
  ends mid-word);
- ranked by the model's own 0–10 "virality" number, with no criteria the code could check;
- had **no de-duplication**: two clips of the same moment could both ship;
- never checked the **opening** (filler, "as I said...") or the **ending** (mid-thought);
- **failed the whole job** when the call failed (a paid credit spent on "No viral moments found");
- had **no spend guard** on ClipForge's side.

## What changed

**Selection (`steps/select-moments.ts`).** Claude (`claude-sonnet-5-5`, medium effort; the
ClipForge default model under `LLM_PROVIDER=openai`) reads numbered sentences and returns candidate
spans **by sentence index**, each graded on a rubric: hook (first line, heard cold), standalone,
payoff, ending. The ranking score is computed in code: 0.35 hook + 0.25 standalone + 0.2 payoff +
0.2 ending, minus deterministic deductions (filler opening −2, context opening −1.5, dangling
end −1.5; `steps/moment-rules.ts`). Then, whatever picked the span:

- filler words at the opening are skipped ("So, um, the real reason..." starts at "the");
- spans are grown or trimmed to 25–70 s on sentence edges, silence tightened;
- overlapping clips (>30% of the shorter) are de-duplicated;
- the on-screen title is cleaned (≤7 words, no emojis/hashtags/shouting) and falls back to the
  opening line; emphasis words must actually be spoken in the clip.

**Deterministic fallback.** Spend refusal, provider error, refusal, invalid JSON or an empty reply
(without a brief) → `heuristicMoments()`: every sentence tried as an opening, scored on the opening
line, the ending and speech density. The job always gets clips. A brief that matches nothing still
returns no clips (as before), rather than unrelated ones.

**Spend guard (`steps/clip-spend.ts`).** Same pattern and Redis store as DentVideo's: estimate
before the call (input chars/3.2 tokens, output = 2 × (170 per candidate + 4000 thinking)), refuse
over the per-job cap (then try Haiku, then the heuristic), reserve against a global daily and a
per-user daily cap, fail-closed. Actual cost from `usage` is metered under
`cf:spend:actual:millicents:<day>`.

| Env | Default |
|---|---|
| `CLIPFORGE_SELECT_MODEL` | `claude-sonnet-5-5` (Claude ids only) |
| `CLIPFORGE_SELECT_JOB_USD` | 0.25 |
| `CLIPFORGE_LLM_DAILY_USD` | 25 |
| `CLIPFORGE_USER_DAILY_USD` | 1.50 |
| `CLIPFORGE_PAUSE_LLM=1` | heuristic only |
| `CLIPFORGE_REMOTION_HOOK=true` | Remotion hook card (default off) |

**Cost per job (estimated, not yet measured live).** 12 clips, 16 candidates:

| Source | Input tokens | Expected (Sonnet) | Reserved (Sonnet) | Expected (Haiku) |
|---|---|---|---|---|
| 5 min | 2.6k | $0.07 | $0.14 | $0.004 |
| 30 min | 10.9k | $0.09 | $0.16 | $0.005 |
| 90 min | 28.3k | $0.12 | $0.19 | $0.006 |

Output (thinking + JSON) dominates; the 4000-token thinking figure is a budget, not a measurement.

## Remotion hook card: measured

`remotion/HookOverlay.tsx` draws the hook as an animated card (words arriving one by one, accent
rule, emphasised word in the accent colour), rendered alone as a transparent 1080×720 ProRes 4444
band for 3.4 s, and laid over the cut by ffmpeg (`render.ts` `hookOverlayFilter`). The full clip
never goes through Chromium.

Measured on the build container (4 cores, system Chrome, concurrency 1), 45-second 1080×1920 clip:

| | Hook render | Whole clip |
|---|---|---|
| ASS hook (today) | 0 s | 23–30 s |
| Remotion hook card | 13–14 s (first one +15 s for the bundle) | 36–37 s |
| Remotion, concurrency 2 | 11–13 s | |

That is about **+50% render time per clip**, about +2.5 minutes for a 12-clip job, more on the
2-core production box. Cropping the overlay to a band did not help much: per-frame overhead
(Chromium screenshot + PNG) dominates, not pixels. So the card is **off by default**
(`CLIPFORGE_REMOTION_HOOK`), and any failure or a 90 s timeout keeps the ASS hook.

## Eval (`steps/clip-eval.ts`, `cli/clip-eval.ts`)

Three synthetic transcripts written for the eval (`steps/fixtures/clip-eval/`: a founder podcast,
a fitness talk, an unpunctuated whisper-1-style interview), good clips hand-labelled by sentence
range. Each chosen clip is checked for: hook (first 2.5 s not filler/context), start on a sentence,
end on a sentence, match with a labelled clip (IoU ≥ 0.5), duplicates. Score 0–100 = half viewer
checks, half F1 against the labels.

```
npx tsx src/cli/clip-eval.ts            # free
npx tsx src/cli/clip-eval.ts --live     # Claude, needs ANTHROPIC_API_KEY, hard cap $5
```

| Run (2026-12-01) | Score | Hook | Start | End | Precision | Recall |
|---|---|---|---|---|---|---|
| Naive 35 s windows | 46 | 0.67 | 0.44 | 0.33 | 0.44 | 0.44 |
| Heuristic fallback | 83 | 1.00 | 1.00 | 1.00 | 0.67 | 0.67 |
| Claude (Sonnet) | **pending** | | | | | |

The labels are one author's judgement on synthetic text; the fixtures were written by the same hand
as the heuristic, so its score is an upper bound, not a real-world figure. The test suite gates the
heuristic at ≥ 80 and checks, with mocked replies, that the Claude path keeps a correct reply at 100
and repairs a sloppy one (one sentence early and late).

## Unproven (before release)

- **Live Claude eval**: not run (no `ANTHROPIC_API_KEY` in the build environment). Run
  `--live --runs 2` (estimated under $1) and compare with the heuristic before enabling.
- Real cost per job: only estimated.
- The Remotion card on the production box (needs Chrome Headless Shell from the image).
- Renders of real sources looked at by eye with the new selection.
- The worker still runs `LLM_PROVIDER=openai` until the sub-processor notice period ends; until then
  selection uses `gpt-4o-mini` with the same prompt, rules and fallback.
