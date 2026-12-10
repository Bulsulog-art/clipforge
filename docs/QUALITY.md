# DentVideo script quality

The goal: a dentist reads a script and thinks *"that is exactly how I would explain it, but better."* That means native, warm and accurate, with a hook that lands in the first two seconds and one clear takeaway. It must follow each market's health-advertising rules, contain no generic AI filler, and not repeat itself week to week.

This page covers the rubric, how the current output scores against it, what was changed, and how to measure it, both offline for free and live with a spend cap.

Code: `worker/src/dental/` — `rubric.ts` (the rubric), `style.ts` (shared checks), `examples.ts` (reference scripts), `memory.ts` (anti-repetition), `calendar.ts` (seasonal hooks), `offline-eval.ts`, `eval.ts` (live eval), `fixtures/`.

## The rubric

Each script is scored 1–5 on seven dimensions. The deterministic version in `rubric.ts` starts every dimension at 5 and subtracts each finding's severity: 1 minor, 2 major, 4 blocker.

| Dimension | 5 looks like | What the code checks |
|---|---|---|
| **Hook** | A specific moment, mistake, myth ("…? Not quite.") or surprising fact that opens a question and lands in ~2 s | "Did you know" openers in 10 languages; textbook questions ("What is X?", "X nasıl yapılır?", "Wie funktioniert…?"); listicles; "Topic: description" labels; a flat "No!"; a closed statement that gives the answer away (a number and no tension); length over the language's limit or its ~2-second budget; a slow first narration sentence |
| **Clarity** | One takeaway, 2–4 scenes that serve it, 22–45 s of speech | More than 8 points on screen; more than 7 scenes; lists of more than 4 items; on-screen lines too long to read; two statements in a row; spoken length estimated per language (`SPOKEN_RATE`) |
| **Accuracy** | Mainstream guidance, hedged where outcomes vary, nothing the screen does not say | Invented percentages; salt-water rinses in a root-canal script; medication advice that does not defer to the dentist; effects stated as certain ("korur.", "schützt", "protege"); narration or caption adding numbers that are not on screen. *The LLM clinical reviewer still does the real work here.* |
| **Native** | Sounds like a dentist talking in that language, not a translated leaflet | AI filler per language ("Daha fazla bilgi için", "Ihr Lächeln ist uns wichtig", "Tu salud bucal es clave", "don't hesitate to"…); written-register markers ("gerçekleştirilir", "-mektedir", "erfolgt", "se lleva a cabo"); stock openers ("Wissen Sie was?", "Pues mira…"); narration that reads the screen aloud; the same word four or more times; monotone sentence lengths; formal and informal address mixed |
| **Compliance** | Passes the hard rules and the market's own rules | `scanHardRules` (guarantees, absolutes, superlatives, prices, before/after, testimonials, cures) as blockers; fear framing; diagnosing the viewer ("necesitas endodoncia"); "uzman" specialist claims (TR); COFEPRIS legends (MX) |
| **CTA** | One calm, specific closing line that is legal in the market | Missing; urgency ("hemen", "jetzt", "ya mismo", "now"); exclamation mark; generic "for more information, contact us"; **in Türkiye, any steering to the clinic** ("randevu alın", "bize ulaşın", "kliniğimiz"), because RG 33075 allows information only |
| **Variety** (per week, and against history) | Every video opens and closes differently; shapes and services spread; nothing repeats past weeks | Closing line or narration opener repeated in the week; same hook opening; more than 60% plain-question hooks; more than 2 videos on one service; near-duplicate titles in the week or with the clinic's history |

Several things are left to the LLM judge and the dentist's approval: whether a hook is *delightful*, whether the body actually answers the hook, and contradictions inside a script. Hand grading caught each of these (see below), and none can be checked reliably with patterns.

## Baseline: 30 existing scripts

These are all 15 scripts in production `dentvid_items` (TR, DE and ES test clinics, week of 2026-11-02) plus the 15 TR/DE/ES preview plans in `web/public/dentvideo/preview/`. They are in `worker/src/dental/fixtures/baseline-scripts.json`. The preview plans have no narration in their JSON, so narration checks are skipped for them.

**Hand grades.** I graded all 30 by reading them, before any automatic score existed. The grades and a one-line reason for each are in `fixtures/baseline-grades.json`.

| | Hook | Clarity | Accuracy | Native | Compliance | CTA | Mean |
|---|---|---|---|---|---|---|---|
| Hand (30 scripts) | 2.77 | 2.93 | 3.80 | 3.03 | 4.43 | 2.80 | **3.29** |

**Automatic rubric** (`npx tsx src/dental/offline-eval.ts`):

| Language | Scripts | Overall | Hook | Clarity | Accuracy | Native | Compliance | CTA | Variety |
|---|---|---|---|---|---|---|---|---|---|
| all | 30 | **4.12** | 4.07 | 4.53 | 4.80 | 3.70 | 4.90 | 3.83 | 3.03 |
| tr | 11 | 3.77 | 3.36 | 4.91 | 4.45 | 3.45 | 4.82 | 2.82 | 2.55 |
| de | 9 | 4.21 | 4.44 | 4.67 | 5.00 | 3.89 | 5.00 | 3.89 | 2.56 |
| es | 10 | 4.44 | 4.50 | 4.00 | 5.00 | 3.80 | 4.90 | 4.90 | 4.00 |

The automatic rubric agrees with the hand grades at Pearson r = 0.71 overall: hook 0.73, CTA 0.80, compliance 0.67, native 0.47. It barely tracks clarity (0.08) and accuracy (0.22). Those failures are semantic (a hook the body never answers, a script that contradicts itself), so they stay with the judge and the clinical reviewer. The rubric is also more lenient than a human, 4.12 against 3.29: it measures the absence of known failures, not excellence.

### What was wrong

These are the most frequent findings across the 30 scripts:

1. **The same closing everywhere.** 25 of 30 scripts share a closing-line opening with another video in their week: all 5 Turkish DB scripts and 4 of 6 Turkish previews end with "Daha fazla bilgi için … iletişime geçin / randevu alın", and 4 of 5 German DB scripts with "Haben Sie Fragen? Kontaktieren Sie uns…".
2. **Turkish CTAs steer viewers to the clinic** (10 scripts). RG 33075 allows informative content only, and the old prompt *asked* for "book a check-up".
3. **Stock openers copied from the prompt.** The narrator's spoken-language cues listed example phrases, and the model used them verbatim. Four of five German narrations open with "Wissen Sie…" (two with "Wissen Sie was?"), and three of five Spanish narrations lean on "(Pues) mira, …" ("Pues mira, la verdad es que…", "Mira, la verdad es que…", "Pues mira, no es…"). In total, 15 scripts share an opener with another video in their week.
4. **AI filler** (13 scripts): "Tu salud bucal es clave", "¡Estamos aquí para ayudarte!", "Es un viaje hacia tu nueva sonrisa", "Ihr Lächeln ist uns wichtig", "oldukça önemlidir".
5. **Hooks that close the loop or are labels**: "Diş implantı süreci 3 aşamada gerçekleşir.", "Diş taşı temizliği genellikle yılda 1 veya 2 kez önerilir.", "Ihr Implantat: Ein Prozess in mehreren Schritten.", "Blanqueamiento: ¿causa sensibilidad o es un mito?". There is also an ungrammatical German one, "Ihre Zahnreinigung alle 6 Monate wichtig?".
6. **Narration that reads the screen aloud** (5 scripts): four Turkish DB scripts, where 67–100% of narration sentences are on-screen lines, and one Spanish script.
7. **Things only a human caught.** One Spanish script contradicts itself: the footage caption says "No cepilles inmediatamente después", while a statement says "no hay necesidad de esperar". One Turkish script gives implant lifespan as "10-15 yıl" under a "10 yıl ve daha fazlası" hook. A German one says aligners are changed "um die nächsten Schritte zu planen". Several hooks promise something the body never returns to.

## What changed

- **Reference scripts** (`examples.ts`): six hand-written scripts for the launch markets (TR ×2, ES Spain, ES Mexico with *usted*, DE *Sie*, DE *du*), plus a hook bank in all 10 languages. The planner and the narrator see one example in the clinic's language, on a different service from the video's, and are told never to reuse its subject or sentences. The tests require every example to pass the hard rules and score 5/5 on the rubric.
- **One takeaway.** The strategist now returns a `takeaway` per topic (optional in the schema, so stored topics still parse). The script brief and the narrator build on it, and anything that does not serve it stays out.
- **Spoken cues rewritten** (`narrate.ts`). They describe the register instead of listing phrases to copy, and they ban the stock openers by name.
- **CTA per market** (`style.ts ctaGuide`). In Türkiye the closing line only informs ("…bir sonraki kontrolünüzde hekiminize sorabilirsiniz"). Everywhere else it is one calm, topic-specific sentence with no urgency, no "!" and no generic "contact us".
- **Anti-repetition** (`memory.ts`):
  - Topics too close to the clinic's history (title, question or hook) are dropped before any money is spent writing them, but never so many that the week falls short.
  - The strategist is told which services went uncovered in the last four weeks and which were overused, plus the recent hooks and hook shapes.
  - Each video in a week is told how the earlier ones opened and closed.
- **Hook editor**: deterministic filtering and balancing, with no extra call. Candidates with a blocking hook problem are never chosen. If more than half the chosen hooks are plain questions, a question is swapped for that topic's best non-question candidate scoring within one point.
- **Seasonal hooks** (`calendar.ts`): World Oral Health Day; TR Ağız ve Diş Sağlığı Haftası and 22 Kasım; 23 Nisan; DE Tag der Zahngesundheit; MX Día del Niño and Regreso a clases; Ramadan and Eid 2026–2028; Easter (computed); back to school; Halloween; the holidays; the new year. Dates follow the site's market calendars (`web/src/content/guides/calendar*.ts`). At most one video a week may use one, and only educationally.
- **Deterministic post-check** (`week.ts scriptProblems`). It runs before the paid reviewers and sends a draft back with exact fixes if it finds any of:
  - a blocking hook problem;
  - urgency in the CTA, or steering in Türkiye;
  - AI filler;
  - narration longer than 60 s;
  - narration numbers that are not on screen;
  - a clinical flag;
  - mixed forms of address.

### Expected after

The live effect can only be measured with a live run. There are two offline bounds, both computed from the baseline findings:

| | Overall | Hook | Native | CTA | Variety |
|---|---|---|---|---|---|
| Baseline | 4.12 | 4.07 | 3.70 | 3.83 | 3.03 |
| Post-checks alone (findings the post-check makes unshippable) | 4.34 | 4.53 | 4.40 | 4.17 | 3.03 |
| Post-checks + prompts working as intended | 4.87 | 4.80 | 4.90 | 5.00 | 4.83 |

The first row is guaranteed for the classes it covers: a script containing them cannot pass the post-check, so it is rewritten or rejected. The second row is a target. On the judge's scale, I expect hook and voice to rise from the 3.9/3.5 recorded in `AUTONOMOUS_PLAN.md`, mainly through native examples and the end of stock openers. Treat that as a hypothesis for the live eval, not a result. One risk to watch: round 8 in `AUTONOMOUS_PLAN.md` removed an example hook the model kept cloning into topics. The reference examples are therefore chosen on a different service from the video's, and every prompt says not to reuse their subject or wording. Still, check the live run for scripts that echo an example.

**Spend:** the extra prompt text (one example, the CTA guide and week memory) adds roughly 600 input tokens per planner call and 300 per narrator call. That is about $0.001–0.002 per video, against the $0.034 per ready video recorded in `AUTONOMOUS_PLAN.md`. Post-check rewrites cost a planner and narrator call each. They replace reviewer rewrites that would otherwise happen later and cost more, but the live eval should confirm the first-pass rate.

## How to measure

**Offline (free, no key):**

```bash
cd worker
npx tsx src/dental/offline-eval.ts                 # baseline + reference examples, summary
npx tsx src/dental/offline-eval.ts --full          # every script with its findings
npx tsx src/dental/offline-eval.ts --fixtures dental-eval/scripts.json --out dental-eval   # re-grade a live run
OPENAI_API_KEY=x npx vitest run src/dental         # includes the baseline snapshot (4.12) and examples = 5/5
```

**Live (one command, hard spend cap):**

```bash
cd worker
OPENAI_API_KEY=sk-… npx tsx src/dental/eval.ts --only tr,es,de --per 5 --max-usd 3 --out dental-eval
npx tsx src/dental/offline-eval.ts --fixtures dental-eval/scripts.json --out dental-eval
```

`--max-usd` defaults to 5. Every chat call is metered, the judge's included, and once the bill reaches the cap no further call is made. The clinics still running stop, and the report covers what finished; calls already in flight can overshoot the cap by cents. The eval refuses to start a call for a model without a price in `eval.ts PRICES`, because then the cost could not be capped.

At the recorded $0.034 per ready video, 15 videos come to about $0.50 plus the judge, well under a $3 cap. The full 10-language panel (`--per 4`, 40 videos) is about $2. The report adds `rubric` and `variety` columns next to ready rate, first pass, hook and voice. `scripts.json` holds every ready script in fixture form, so the run can be re-graded for free after any rubric change.

## Follow-ups outside this change

- ~~`jobs.ts` passes only past titles~~ — done in round 2 (below).
- Calibrate `SPOKEN_RATE` (`style.ts`) against real voice-over durations from a rendered week.
- Extend `RAMADAN` in `calendar.ts` past 2028.
- Native speakers should review the TR/ES/DE reference scripts once. They were written to native standard, but a dentist in each market is the final judge.

## Round 2 (Nov 2026): a real week for three clinics

Three fixed clinics, one small week each (3 videos, full production chain, no render), reviewed by hand as a native speaker would:

- **TR** — implant clinic in İstanbul (İmplant, kemik tozu/sinüs kaldırma, tek seansta implant, diş eti, zirkonyum), formal.
- **DE** — prophylaxis and aligner practice in München (PZR, Aligner, Parodontitis-Prophylaxe, Kinderprophylaxe, Bleaching), formal.
- **EN-GB** — family practice in Reading (check-ups, children, hygienist, fillings, emergencies), informal.

Each clinic has a few weeks of made-up history (titles, hooks, services, weeks). The bench is `worker/src/bench/quality-week.ts`, with a spend ledger shared across runs.

### Human rubric (8 dimensions, 1–5)

| Dim | 5 | 1 |
|---|---|---|
| Accuracy | Mainstream, hedged, gives the *main* clinical reason | Wrong, unsafe or contradictory |
| Hook (first 2 s) | Names the subject in patient words, opens a loop, makes sense heard once | Confusing, ambiguous, or gives the answer away |
| Naturalness | A dentist talking: spoken register, no translationese, no tics, sentences short enough for TTS | Garbled or translated |
| One message | One concrete takeaway the viewer can repeat; every scene serves it | "It depends", or several competing points |
| CTA | Calm, specific to this video, legal in the market, unlike the week's other closings | Urgent, salesy, or steering (TR) |
| Compliance | Nothing a regulator could flag in screen, narration **and** caption | A hard violation |
| Length | Narration fits the plan (±15%), 20–40 s; lines readable in 3–4 s; ≤ 6–7 scenes | Walls of text |
| Repetition | No line said twice, no recap, caption adds rather than repeats; no repeat of history or the week | The same point 3+ times; repeats a past video |

### Before (main, history = past titles only, as `jobs.ts` passed it)

| | Accuracy | Hook | Natural | Message | CTA | Compliance | Length | Repetition | **Mean** |
|---|---|---|---|---|---|---|---|---|---|
| TR (3) | 3.67 | 2.33 | 2.00 | 3.00 | 3.33 | 4.33 | 2.67 | 2.00 | **2.92** |
| DE (3) | 3.00 | 2.67 | 2.33 | 3.67 | 4.00 | 5.00 | 3.00 | 2.00 | **3.21** |
| EN-GB (3) | 4.00 | 3.00 | 3.67 | 3.67 | 3.00 | 5.00 | 3.33 | 2.33 | **3.50** |

What a harsh native reader saw (the automatic rubric scored the same scripts 4.5–4.9, because it did not yet look for most of this):

1. **Every script repeated itself.** The takeaway appeared as a statement, again in a 150-character line, then once more in a closing "Kısaca / Kısa cevap / Kurz gesagt / What to do / Why they matter" list (7 of 9 scripts). The DE aligner script said "only water" four times.
2. **All three Turkish closings were the prompt's example, word for word** ("Merak ettiğiniz bir şey varsa bir sonraki kontrolünüzde hekiminize sorabilirsiniz."). All three English closings named the clinic.
3. **Turkish captions steered to booking** ("kontrol randevusu planlayabilirsiniz", "muayene planlayabilirsiniz"): the caption writer was told to "end with a soft call to book a check-up" in every market, against RG 33075. Each TR shoot card also needed 1–3 compliance rewrites for the same reason.
4. **Tics taught by the prompt**: the Turkish spoken cues listed "değil mi?", and two of three narrations ended a claim with "…, değil mi?". The German one answered its hook with a bare "Nein."
5. **Hooks that do not parse on first hearing**: "Filmlerde görülen eksik kemik, herkeste aynı çıkmaz." ("film" = X-ray or movie), "Diese ersten 24 Stunden nach dem Bleaching…", "Bleeding when you brush? Keep going there?".
6. **"It depends" takeaways**: all three Turkish videos concluded that it varies by person and the dentist decides, which teaches nothing.
7. **Translationese**: "Kaffee pausiert also kurz", "bölge sakin görünüyorsa", "Yumuşak başlama: kontrollü çiğneme olur".
8. **Accuracy gaps**: the aligner video gave staining and "material stress" as the reasons for water-only, and missed the main one (sugar or acid held against the teeth under the tray). The bleaching video said "the first hours" on screen and "24 to 48 hours" in the narration.
9. **Narration ran 21–33% longer than the plan** in DE and EN, so the render stretched every video to the voice.
10. **History was never used**: `jobs.ts` read `select("title")` with no order, so the strategist's memory never saw hooks, services or weeks. The three TR topics were all "implant, it depends on your bone".

Replaying the before scripts through the new post-checks: **9 of 9 would have been sent back**, each with an exact fix (`postcheck-before` in the run folder).

### What changed (root causes, not outputs)

- **History wired** (`dentvid/jobs.ts`, `memory.ts historyFromRows`): the job reads `title, topic, week_of, status`, newest weeks first, and passes `history` (oldest first, rejected and failed rows left out, every jsonb field checked) to `produceWeek`. The top-up passes the same history plus this week's usable videos. Titles still feed the repeat filter.
- **Say it once** (`style.ts repeatedScreen`, brief): recap headings and body lines that restate each other are sent back. So are lines over 110 characters and more than 7 scenes. The brief bans recaps and bare "No." answers.
- **Fresh closings** (`ctaGuide`, `ctaTemplates`): the guide describes the move instead of giving a sentence to copy. A closing that echoes a template or an earlier closing of the week, or that names the clinic, is sent back.
- **Türkiye: information only, everywhere** (`trSteering`, `captionProblems`, copywriter, shoot card): booking verbs in every polite form are caught in the closing, narration and caption. The TR caption and shoot card now point to the viewer's own dentist, and TR captions get no booking link. Elsewhere, captions may not paste the narration.
- **Spoken cues describe, never list** (`narrate.ts`): no tag questions, no bare "No.", a sentence-length cap for TTS (12 words TR/DE, 15 otherwise), a word ceiling of target +10%, and never the clinic's name.
- **Strategist and hook editor**: a hook must make sense heard once and name its subject. A takeaway must be something to do, notice or know, never "it depends". No urgency topics.
- **Clinical guide**: aligners (water only, and why), implant healing before full load.
- **UK** (`locale.ts`): CAP Code / GDC rules for GB, which had none, and the market's variety of the language (British English for GB/IE, Swiss German without ß, pt-PT/pt-BR). The site's rules badges gain the UK.
- **Pronunciation**: tts-1-hd has no SSML or lexicon, so the lexicon is the respelling table in `speech-text.ts`. A TTS → transcription round trip (18 clips) showed that only "PZR" failed ("Eine PZR dauert…" was heard as "Dann passiert er…"). PZR and KFO are now spelled out. Aligner, Bleaching, Veneers, All-on-4, E.max and the Turkish terms were read correctly as written, and respelling made them worse, so they stay as written.
- **Rubric** sees the new failure classes (`repeats_itself`, `spoken_tic`, `caption_copies_narration`, `tr_steering`, `cta_template`, `cta_names_clinic`). The baseline snapshot moves from 4.12 to 4.01, and agreement with the hand grades stays at r = 0.70. (4.02 since 2026-12-07: the rubric reads the measured speaking rates, KM-171.)

### After: partial, because the OpenAI org ran out of credits

The re-run of the same three weeks stopped on `insufficient_quota` / `credit_balance_exhausted` (it was the org's balance, not this run's $3 cap: the ledger was at $0.66). The strategist and hook editor had already finished for all 15 planned topics. Every script, narration and caption call failed. So the *planning* layer can be compared, and the writing layer cannot yet:

| | Hook (planned, human 1–5) | Services covered by the planned topics |
|---|---|---|
| TR | 2.33 → **3.6** | 3 implant-side topics → **5 topics on 5 different services** |
| DE | 2.67 → **3.6** | 3 → 4 services, skipping PZR (covered in history) |
| EN-GB | 3.00 → **3.8** | 3 → 5, including the two never covered in history |

New hooks include "Zirkonyumdan sonra ilk yudum neden sızlar?", "Diş eti çekilmesinin tek nedeni fırça değil.", "Feste Zähne täuschen bei Parodontitis oft." and "That pink in the sink after brushing…". Still weak: "Diese kleinen Erhebungen bei Alignern stören viele." (a dangling "Diese"), and two TR takeaways that still lean on "değişir". One EN takeaway pushed urgency ("book it before…"); the "no urgency topics" rule was added after that run.

To finish the comparison once the org has credits (about $0.40–0.60 at the measured cost):

```bash
cd worker
OPENAI_API_KEY=… npx tsx src/bench/quality-week.ts --out ../qw/after --ledger ../qw/ledger.json --label after --memory full
OPENAI_API_KEY=… npx tsx src/bench/quality-week.ts --out ../qw/before --ledger ../qw/ledger.json --label before --memory titles   # on main, for the baseline
```

## Round 3 (Nov 2026): would a dentist proudly post it?

One realistic week each for a general practice in İzmir (TR), a family practice in München (DE) and one in Austin, Texas (US), planned for Monday 16 November with real patient searches, plus a skeptical dentist's review of the published samples. The bench is `worker/src/bench/value-week.ts` (same spend ledger as round 2; `--render N` renders the first N videos the way a week job does, with a logo).

What a dentist saw (before → what changed):

| Seen | Fix | Where |
|---|---|---|
| An apple, a loaf of bread and a stone arch behind an implant video; a sink and towels for tartar; vegetables for bleaching (10 of 27 default photos were dental) | New videos start only with photos a viewer recognises as dental (toothbrush, aligner case, mirror and probe, instrument tray, implant screw, treatment chair), the topic's own first. Mood photos stay pickable by hand | `dentvid/backgrounds/suggest.ts` `DENTAL_PHOTOS`, `startingBackgrounds` |
| Stock queries "white plate food", "ice pack on jaw" | A stock query must name a dental object; signs, logos, offices, food and people are replaced | `footage.ts dentalQuery` |
| "Unser Team erklärt alles spielerisch … kleine Belohnungen"; "call our office or after-hours line" | The writers know only name, city and services, and are told so; sentences in the practice's voice that claim an amenity, perk, phone line, hours or equipment are sent back (script and caption) | `claims.ts practiceClaims`, `week.ts practiceFactsRule` |
| Voice "genelde inceltmez", card "inceltmez" | First draft sent back when a card drops the narration's frequency qualifier; hedges piled up ("-ebilir" in most sentences) likewise | `claims.ts droppedHedges`, `stackedHedges` (soft: first draft only) |
| "Not quite." on a Turkish card; a US caption opening "Lo importante: un filling y una crown…"; then "Pek sayılmaz:" on a German card | Each prompt names only its own language's "not quite"; lines in another language, or another language's "not quite", are sent back | `claims.ts wrongLanguage`, `NOT_QUITE` |
| "Wissen Sie Kinder und Zahnarzt?", "Most folks", "funky", "zippy" | Off-register words and stock openers are sent back | `claims.ts offRegister` |
| A planner line written twice lost the topic after three rewrites | Echoed lines are removed before review | `week.ts dropEchoes` |
| Only "@handle" on the last frame (and once not even that) | The clinic's name on the sign-off under the logo, in the corner when there is no logo; the handle comes from the profile; the sign-off makes room for the TR notice | `scene-plan.ts clinic`, `Video.tsx`, `text-scenes.tsx` |
| Every post kit ended with the same line; no booking link | Closing lines rotate per video; a clinic's own `closingLine` is used when it passes the same rules; the booking link outside Türkiye | `post-kit.ts softCta`, `closingLineProblems` |
| Nothing seasonal in a November week | Thanksgiving, the US plan year, the Bonusheft and winter sensitivity, and the strategist builds one video on the week's occasion when it fits | `calendar.ts` |

Same three clinics, three videos each, deterministic checks on the ready videos (`value-week.ts` output):

| | Before | After |
|---|---|---|
| Ready / planned | 9 / 10 | 9 / 10 |
| Default background photos that are dental | 10 / 27 | 27 / 27 |
| Non-dental stock queries | 2 | 0 |
| Claims about the practice it never made | 1 | 0 |
| Lines in the wrong language | 2 | 1 (fixed after the run: `NOT_QUITE`) |
| Narrations with stacked hedges | 2 | 1 |
| Videos tied to this week (season, occasion) | 0 | 3 |

### Round 3 follow-ups

- **Turkish over-hedging.** The TR whitening narration still said "-ebilir" in 5 of 6 sentences after the soft check asked once ("seçimi önem taşıyabilir … sınırlamak faydalı olabilir … daha uygun olabilir … sınırlanabilir"). Now: `claims.ts hedgeRatio` / `overHedged` (Turkish bar: more than half of 4+ sentences; elsewhere more than 60% of 5+), with the hedged sentences named in the fix and a cap on how many may keep a qualifier; an invitation to the viewer ("hekiminize sorabilirsiniz", "yiyebilirsin") no longer counts as a hedge. The narrator edits an over-hedged draft once on every draft (`week.ts lessHedged`) and the less hedged version is kept, so it never costs the video. The script brief (`hedgingRule`) and the Turkish spoken cue say what stays hedged (outcomes that differ from person to person) and what is said plainly (what the treatment is, established facts, instructions), and that plain never means "kesin", "garanti" or a promised result.
- **A clinic's own closing line.** Clinic settings offer an optional "closing line for captions" (max 120 characters, 8 interface languages). `worker/src/dental/closing-line.ts` (the CTA checks plus `closingLineFindings`) is mirrored to web by `scripts/sync-hard-rules.mjs`, so the form (as the clinic types), the clinic route (before anything is stored) and the worker's post kit refuse the same lines: a booking push in Türkiye, a guarantee or "painless", urgency, an exclamation mark, a generic "contact us". The profile guard needs `supabase/liman/0021_dentvid_closing_line.sql`; until it is applied the route saves the profile as the owner and adds the checked line with the service role.
- **Live preview photos.** `defaultBackgrounds` (what the landing's live preview calls) now picks only recognisably dental photos and equals the worker's `startingBackgrounds` for the same topic (tested), so the preview shows what a real week gets. No landing component changed.

### Round 4 (sample pass, Nov 2026)

- **"Not quite" is repaired, not only refused.** The round 3 check sent a reflexive "Pek sayılmaz" / "Nicht ganz" back, but the writers kept it in three rewrites out of three and the topic was lost. `week.ts withoutReflexiveNotQuite` now takes the opener off the answer (screen and narration) when `notQuiteDeniesNothing(hook)`; the check stays for a "not quite" inside a sentence.
- **Echoed captions.** `dropEchoes` drops a footage caption that repeats any body line, later compare sides included (the DE aligner topic was lost on that three times).
- **French line breaks.** `remotion/script.ts layoutUnits` keeps ": ; ! ? »" on the word before (and "«" on the word after), so no French line starts with a colon.
- **Spend on the CLI.** `cli.ts` meters chat calls, prints the run's spend and takes `--max-usd`.

Samples and the Turkish preview re-rendered with these: docs/PREVIEW_RERENDER.md, fourth pass.

## Known mistakes register

Every mistake found in a rendered video is listed in `docs/KNOWN_MISTAKES.md` with its verbatim text and the check that now catches it. Most checks live in `worker/src/dental/known-mistakes.ts` (run by `scriptProblems` and `captionProblems`, mirrored to web). The rule: a new mistake gets a row and a check before the next release.

## Week variety (Nov 2026)

A clinic that gets five videos every Monday notices sameness before it notices anything else. Three things made a week look and close alike, and all three are now decided by code, at no API cost.

**Which week.** The batch runs from Saturday 18:00 UTC for the Monday after, so the week a run makes is not the week of the day it runs. `week.ts targetWeek` takes the job's own week when given (`produceWeek` option `weekOf`) and otherwise the week something made now is for (`dentvid/schedule.ts deliveryWeek`). The seed, the photo memory and the count of this week's videos all use that Monday, so a job whose main run and top-up fall on either side of Monday 00:00 UTC stays in one week.

**Photos.** Each video's starting photos were a fixed list per topic, so every brushing or gum video got the same three toothbrush photos. Now `produceWeek` keeps the photos the clinic used lately, least recently used first: this week's videos, plus the two weeks before it when the history rows carry the plan's `backgrounds` (the job does not pass them yet; until it does, only the week rotates within itself). `startingBackgrounds(input, seconds, library, { avoid, seed })` then takes the topic's dental photos not used lately, then the general dental photos (since the audit of 02.12.2026: the treatment room, the chair, toothbrushes) rotated by a seed for the clinic and the week, then the ones used lately, oldest first. The avoid list is soft: a topic with photos of its own (aligners, children, toothbrushes for a brushing video) always opens on one, the oldest when all were used; which photos are its own follows the first dental photo of its ranking, so a weak match ("kinder to your gums" hits the German stem for children) cannot make an adult's brushing video open on children's toothbrushes. A treatment's own photo (the aligner cases) never fills a gap in another topic's video. Without the options, the result is exactly the old list, so the live preview is unchanged. Code: `dentvid/backgrounds/suggest.ts` (mirrored in web), `week.ts recentBackgrounds`, `rememberPhotos`.

Measured on a month of 20 videos built from the published sample plans (`week-variety.test.ts`), four weeks of five:

| | Before | After |
|---|---|---|
| Distinct photos in the month | 16 | 18 |
| Most uses of one photo in a week | 3 | 2 |
| Videos that repeat the exact photos of an earlier video that week | 3 | 0 |

**Since the background audit of 02.12.2026** (below) only 7 photos are approved for a video's start, 5 of them for any topic, so the same month measures: 7 distinct photos (every approved one), at most 4 uses of one photo in a week (the fixed lists: 5), and still no week with two identical sets (the fixed lists: one or two every week). Implant and whitening videos have no photo of their own any more and open on a general dental photo. More variety needs more approved photos (real photography, or a generation round the owner pays for and that is reviewed at full size), not a looser approval.

**One look.** The planner chose the theme per video, while most published samples use the serif "editorial" look, so a week did not reliably look like the samples a clinic signed up for. `week.ts HOUSE_THEME` is now the only theme a produced video gets: it is asked of the planner and set on the plan afterwards, so a planner that ignores it cannot win. A clinic's brand colour still repaints it. Arabic and Japanese stills were rendered locally with it: the script's own sans leads for those languages (`theme.ts localizeTheme`), and both read cleanly on the cream background and on a brand colour, so no language keeps another theme.

**Closings.** All 18 published sample closings make the same move: ask the dentist, or bring it up at the next check-up. `style.ts closingMoves(country, language)` lists the ways a video can close, and `scriptBrief` tells each video one of them ("Close this video with this move: …"), starting at a place set by the clinic and week and moving one step per video, so five videos get five different moves. Elsewhere: the one thing to remember, a small step at home, a sign worth mentioning at a check-up, passing the video on to someone it would help, keeping it for when it applies, and an invitation to ask the practice. Türkiye gets information-only moves (RG 33075): the one thing to remember, a small step at home, the moment it matters, a sign or a question for the viewer's own dentist; never an invitation to the clinic, a booking, or a request to like, comment on or share. Its market rule tells the writer, the narrator and the compliance reviewer that a Turkish video closes by pointing the viewer to their own dentist, so every Turkish move still ends there; the move changes what comes before it. The takeaway move asks for a plain statement and names the recap openers ("In short", "Kısaca", "Kurz gesagt"), because `repeatedScreen` sends a short closing that starts with one back as a recap. The move follows the videos actually delivered: a video turned down or failing after its script passed (copy review, render) hands its move to the next one, and a top-up continues from the week's usable videos, so the moves never skip and wrap around (Türkiye has exactly five). No check was added or loosened: `ctaGuide`, `scriptProblems` and the reviewers judge every closing as before.

**Change requests.** A clinic's change request keeps the closing it saw unless the note asks otherwise. When the caller passes the stored plan's `theme` and `backgrounds` in `ChangeGuidance.base`, the changed video also keeps its look and its photos (`keptLook`, `keptPhotos`), so a video made before the house look, or with photos the dentist picked, comes back looking the same. `jobs.ts runDentvidChange` passes only `scenes` and `voiceover` today; until it passes those two fields as well, a changed video gets the house look and the topic's starting photos.

## Background audit, 02.12.2026 (no API spend)

An ad review found that `clinic-07`, the first photo an any-topic video could open on, is not a dental chair (office-chair armrests, no leg rest, a camera lens for a light). Every one of the 98 library photos was then looked at at full size (1080x1920), with 100-200% crops where a detail decided, and given a verdict in `scripts/dentvideo-backgrounds/audit-2026-12-02.json`. The ad gate review the same day refused two more stills (`kids-18`, `hygiene-08`) and asked for `cleaning-02` again; the rule became: a fused or impossible object is a reject.

| Verdict | Count | What it means |
|---|---|---|
| approved | 7 | `clinic-01`, `clinic-13`, `hygiene-01`, `hygiene-13`, `kids-01`, `aligners-02`, `aligners-03`. Exactly `DENTAL_PHOTOS`: the only photos a video starts with and the only ones an ad may use (KM-86) |
| ambiguous | 2 | `whitening-01` (a cut-crystal tray), `hygiene-17` (a brush that reads as a scrubbing brush). Hand-pick only |
| mood | 62 | Food, drinks, plants, light. Hand-pick only, as since KM-01 |
| retired | 27 | AI-wrong equipment or objects, pseudo-text, impossible physics, generic furniture tagged as a clinic, spa pebbles, home remedies dentists advise against. Files deleted, never offered, never drawn (KM-85) |

Contact sheets per verdict and per published sample were made and looked at; 17 of the 24 published samples showed a retired photo (list in `docs/KNOWN_MISTAKES.md`, "Live samples"). Lesson: a generated still is approved at full size, at the size a video shows it, never from a contact sheet; and a photo in `DENTAL_PHOTOS` is shown to every clinic whose topic matches nothing, so it gets the strictest look of all.

## Sample review, 29.11.2026 (no API spend)

All 24 published sample MP4s were watched as contact sheets (frame 0, six evenly spaced frames, the last frame; the poster frame at 0.9 s and the library thumbnail time at 1.5 s) and measured with ffmpeg (EBU R128 integrated loudness and true peak, size, frame rate). Every one is 1080x1920 at 30 fps and -14.0 to -14.7 LUFS, and its hook is complete on the poster frame. What was wrong is in `docs/KNOWN_MISTAKES.md` KM-53 to KM-58, with a verdict per sample under "Live samples still carrying a flaw". Two lessons for the process:

- **A batch re-render is a release.** The 17.11 re-render of all 24 samples (to drop an invented handle) used an older render plan for `es/limpieza-dental` and brought back a card the register listed as fixed (KM-54). After any batch re-render, make the contact sheet of every changed sample and compare its cards with `worker/src/dental/fixtures/published-samples.json` before committing the files.
- **Compressing a sample is part of the render.** The extra 96 kbps AAC pass for the site has no limiter and pushed five samples over -1 dBFS true peak (KM-57). Since the same night the compression is a script with the guard built in (`scripts/compress-dentvideo-sample.mts`, `worker/src/remotion/sample-compress.ts`): a true-peak limiter before the AAC encode, the encoded file measured, a failing file never written; a test measures every published sample.

New deterministic checks from this review: KM-46 (frequent bleeding called normal), KM-47 (aligner water-only for the staining alone) and KM-53 ("strong colours" outside English) in `worker/src/dental/known-mistakes-worker.ts`, and a Japanese on-screen line limit (KM-58, `SCREEN_LINE_MAX_UNSPACED` in `week.ts`).

## Round 2026-12-01: hooks that withhold the answer, narration that talks (live eval, Claude)

Eval: `eval.ts --per 4 --only en,de,es,fr,tr,ja,ar,pl`, writers and reviewers claude-sonnet-5-5, judge claude-opus-5-5 (never the candidate). Baseline 32 videos; after = 4 runs, 127 videos. Outputs on the build machine: scratchpad `eval/{baseline,d-improved,d2-improved,d3-improved,d4-final}`.

**Diagnosis (the judge's reasons on the 32 baseline videos):**
- Hooks scored 2 were statements that give the takeaway away ("Wybielanie nie rozjaśni plomb.", "İmplanttan sonra dişi bekleten şey kemiğiniz.") or teasers that name nothing ("Süt dişi düşmeden önce önemli bir iş yapar."). Plain FAQ questions held at 3.
- Voice: the middle read as a checklist ("a stacked checklist of red-flag conditions", "a row of inverted conditionals"), the dentist spoke of "your dentist" in the third person, the first sentence restated the hook, and in Polish and Arabic the polite form ("Państwo", plural) was repeated in every sentence. Polish was weakest (2.25).

**Changes:** a hook test in the strategist (does it give the takeaway away, does it name a concrete thing, would someone not yet in treatment stop); a 1-5 hook rubric for the hook editor, which now also sees the takeaway, plus the deterministic `givesAwayTakeaway` filter (KM-59); narrator rules (one reason instead of parallel lists, speak as the dentist, polite form not in every sentence, first sentence puts the viewer in the moment, plain words); one warning-sign line per script, no red-flag checklists; caption ends a warning-sign video the way the video does (KM-61). Two false positives that cost videos were fixed in code (KM-60 clinic name, KM-62 language detector). No hard rule, honesty rule or market rule changed.

| | Videos | Ready | First pass | Hook | Voice | $/ready video |
|---|---|---|---|---|---|---|
| Baseline | 32 | 100% | 81% | 3.50 | 3.22 | 0.137 |
| After, 4 runs pooled | 127 | 94% | 69% | **3.79** | **3.34** | 0.146 |
| After, last run (all fixes) | 32 | 97% | 75% | 3.71 | 3.35 | 0.142 |

| Language | Hook before → after | Voice before → after |
|---|---|---|
| tr | 3.00 → 3.67 | 3.25 → 3.47 |
| de | 3.75 → 3.88 | 3.25 → 3.31 |
| es | 3.75 → 3.88 | 3.50 → 3.50 |
| en | 4.00 → 3.93 | 3.75 → 3.86 |
| fr | 3.50 → 3.69 | 3.00 → 3.46 |
| ja | 3.25 → 3.56 | 3.75 → 3.50 |
| ar | 3.75 → 3.87 | 3.00 → 3.00 |
| pl | 3.00 → 3.86 | 2.25 → 2.64 |

Of the 8 videos lost in the four after-runs, 2 were the false positives now fixed in code (KM-60, KM-62), 3 the caption contradiction (KM-61; the prompt rule ran only in the last run, which lost none to it), and 3 existing checks doing their job (absolute claims in a candy-cane script, a caption saying "sans douleur", a 115-character Turkish card). The deterministic rubric is unchanged (4.84 → 4.79, within run-to-run noise). Polish voice is still the weakest (2.64) and Japanese voice did not improve; both are the next round.

## Round 2026-12-01 (2): Polish and Japanese narration voice (live eval, Claude)

Eval: `eval.ts --per 4 --only pl,ja`, writers and reviewers claude-sonnet-5-5, judge claude-opus-5-5. Baseline 2 runs (16 videos); after 4 runs with the final prompts (31 videos); de/tr spot check 1 run. All ready (100%) in every run. Spend $10.7 of the $15 cap.

**Diagnosis (the judge's reasons on the baseline):**
- pl: "Państwo" heard as talking to an audience (the address rule said "every line"); the dentist saying "swojemu dentyście" / "proszę iść do dentysty" about himself; one noun repeated sentence after sentence; calques ("pokazać ból dentyście"); risks stacked in one clause; "save this video" closings.
- ja: the self-pay note spliced in as a bracketed label or a row of short disclaimers (once with 未承認医療機器 read aloud); 「〜んです」 on every other sentence; 「歯科医師に相談してください」 repeated by the dentist; bookish 「〜とされています」.
- Neither language had a reference narration (examples.ts); the other big languages did.

**Changes:** reference scripts for pl (formal) and ja (formal); rewritten pl and ja spoken cues; the Polish formal rule says "Państwo" at most once; a JP narrator rule for the self-pay sentence (once, spoken, joined to its risk, before the closing; approval status only in the caption); a "keep it for later" closing is said as the moment and what to do then, never "save this video"; `voiceSlips` + `smootherVoice` (KM-63..65: one more narrator pass, the narration with fewer slips kept); the Japanese sentence split in the rubric and claim checks (KM-66). No hard rule, honesty rule or market rule changed.

| | pl videos | pl voice | ja videos | ja voice | "Państwo" / pl narration | 「〜んです。」 / ja narration | 歯科医師に相談 / ja narration |
|---|---|---|---|---|---|---|---|
| Baseline (2 runs) | 8 | 3.00 | 8 | 3.38 | 1.25 (max 3) | 1.25 (max 3) | 0.38 |
| After (4 runs) | 15 | 3.13 | 16 | 3.44 | 0.20 (max 1) | 0.06 | 0.06 |

The patterns the judge named are gone, but the judge's voice score moved only +0.13 (pl) and +0.06 (ja), inside run-to-run noise (single runs ranged 2.75-3.33 pl, 3.25-3.5 ja). Its remaining reasons are phrase-level (pl: calques, stiff closers, "Państwo" even once; ja: the self-pay sentence still "reads like compliance text" in every whitening/aligner video, which score 2-3 while the others score 4). de/tr spot check (1 run, 8 videos): de 3.25, tr 3.25, against 3.31 / 3.47 pooled in the round before; the changes do not reach de or tr prompts (only a bracket check and the keep-for-later closing wording), so this is noise.

Tried and dropped: a native-editor pass for pl/ja after the narrator (one more sonnet call, same numbers and ±15% length enforced): pl 3.25, ja 3.50 on 8 videos, no gain over the prompts alone, +$0.025 a video.

Open for the owner: Japanese voice is capped by the self-pay (自由診療) sentence in the narration. Carrying it only on screen and in the caption (as the Türkiye notice is) would lift it, but it changes how the MHLW rule is met, so it needs the owner's decision.

## US week review, 2026-12-01: what a paying US clinic receives

Before paid US ads: one full week (5 videos) for an internal test clinic (Brightwater Family Dental, Raleigh NC, en-US, a sample logo and navy brand colour, no history, so a first week), made the way the week job makes it: `produceWeek` with patient searches, the ElevenLabs narration (female voice, mastered), `renderPlan` with the logo, and the post kit; no database. Every video was watched as a contact sheet (frame 0, two frames per scene, the last frame), measured (all 1080x1920, 30 fps, -14.0 to -14.3 LUFS, true peak -4.5 dBFS) and transcribed back with local faster-whisper (every narration came back as written; the only differences were heard-alike words, "you nod along" as "you're not along", "Asleep" as "A sleep"). Spend: Claude $1.34 (two weeks, 136 sonnet calls), ElevenLabs 3,885 characters (two weeks plus one re-voiced video).

Week 1 (before the fixes below): publishable as is 1 of 5 (the cracked-tooth video, after its spoken fragment, KM-78); 3 needed fixes; 1 discarded (an "Invisalign vs. clear aligners" video for a practice that lists "Clear aligners", with a camera bag as its footage and a closing that meant nothing: KM-75, KM-77, KM-81). Every caption ended with two or three invitations (KM-76), and two of the five videos were "how long does the visit take" (KM-80).

Fixed in code (no hard rule, honesty rule or market rule changed): stock clips must name a dental object and no treatment in progress or family member (KM-75); the copywriter no longer writes the closing invitation or the link outside Türkiye, and the kit removes any that slip through (KM-76); brand names the practice does not list are sent back and dropped from tags (KM-77); a dangling "Even if…" sentence (KM-78), "calmly" and "your dentist's own" copied from the prompt (KM-79, KM-83); a second formulaic "how long" topic moves behind the spares (KM-80).

Week 2 (same clinic and week, with the fixes): 5 of 6 planned topics ready (the root-canal topic was rejected by the accuracy reviewer for telling a throbbing tooth to wait for a check-up: the check doing its job), five different services, one invitation and one link per caption. Two videos needed a fix before delivery: the cleaning video's stock clip showed a mother and child brushing (now refused, KM-75), re-rendered from the saved plan at no API cost; the whitening video's "dentist's own" card and "If they stay sensitive" ("they" = the instructions, KM-84), fixed from the saved plan with one re-voice (349 characters). Scores for a picky US dentist (1-5): cleaning 4, cracked tooth 4.5, whitening 4, night guard 4, aligner timeline 4.

Still open (reviewer only, not blocking): the "keep it for later" closing move can land on a topic with no later moment (KM-81); highlight boxes sometimes cut a phrase oddly ("how / far"); scene cuts land on a comma pause rather than a sentence end in about a third of cuts; two of five topics come out in both weeks for a clinic with no history (cracked tooth on holiday treats, coffee after whitening), so a clinic's first two weeks rely on the history the job passes.

## Logo pipeline (2026-12-02): any upload, clean in every video, and measured

Clinics upload whatever they have. Every logo now goes through one pipeline, `worker/src/remotion/logo-normalise.ts` (pure TypeScript over RGBA, mirrored to the web by `scripts/sync-remotion.mjs`), in the browser when it is chosen (the logo step shows the before and after, with "Use my original file") and in the worker at every render (`dental/logo.ts readyLogo`, so logos from the iPhone app or stored before the pipeline are cleaned too). No dependency, no paid API.

| Upload | What the pipeline does | Score (fixture) |
|---|---|---|
| Transparent PNG with margins | trims, light plate | 96 great |
| JPEG in a white box | removes the box (JPEG noise, un-blended edge, no halo), white plate | 94 great |
| White wordmark in a coloured box | removes the box, redraws it as a rounded plate of the same colour (kept on the sign-off) | 95 great |
| Dark lettering on lit paper (vignette, heavy noise) | fits the uneven paper as a surface, removes it and the paper in the letters' counters, despeckles | ≈90 great |
| 64 px favicon | never drawn above 2× its pixels | 45 fair |
| Wide wordmark with huge margins | trims, wordmark lockup (more air at its ends) | 99 great |
| Dark / white mark on transparency | light / dark plate at ≥ 3:1 for its outline | 96 great |
| White and navy lettering together | no plate suits both: "low contrast" (contrast measured against the dark chip the videos really draw, the deepest brand stop) | 80 good |
| White tooth in an orange / cyan / blue circle on white | the paper goes, the plate stays white: a logo is never moved off the background it was designed on, and the paper left inside it (the tooth, letter counters) is painted the plate's white, never cut out | ≈80–95 |
| Hairline logo, white elements in a navy shield, gradient emblem, drop shadow, light-grey tagline | strokes, white parts, both gradient ends, the shadow and the grey tagline all kept | see tests |
| Blurry screenshot | measured (edge width), kept on the plate it was designed for, drawn smaller (its effective pixels) | 64 fair |
| Phone photo of a sign | crops to the sign board, removes its paint | 60 fair |
| Busy photo, no sign to find | a tidy rounded badge | 40 poor |

The score (0–100: resolution 35, background 25, outline contrast 20, sharpness 20, with caps for a favicon, a photo, blur and low contrast) is stored in `dentvid_clinics.logo_quality` (migration 0032, with `logo_original_path`), shown in the logo step and Settings with a hint in the clinic's language, logged per job by the worker (`dentvid: logo quality`), and summarised by `scripts/dentvideo-logo-quality.sql`.

The plate decision is made once, when the logo is cleaned (in the browser for a web upload), stored with it (`logo_quality.treatment`, `.plate`) and also written into the cleaned PNG itself (a `dentvideo-logo` tEXt chunk, `remotion/logo-marker.ts`). The file is self-describing, not authenticated: the chunk's CRC is an integrity check, and all a forged one could choose is how that clinic's own logo is drawn. The worker reads the file's marker first: a marked file is never cleaned again and is drawn as decided whatever the database says, and what the worker stores is that decision. So the logo step's "after", the live preview and every render agree (tested over every fixture, browser pass then worker pass, with the stored decision fresh, missing and unreadable). A logo without a marker or a stored decision (the iPhone app) is cleaned by the worker at each render, the same way each time; when the stored value cannot be read and the file has no marker, the logo is drawn as stored and nothing is written. "Use my original file" is offered only once migration 0032 is live.

Size and safety limits (worker, `dental/logo.ts`): every upload is read once from its own bytes in JS before any decoder runs: a PNG must start with its one IHDR, carry no zTXt, compressed iTXt or iCCP chunk over 64 kB (ffmpeg inflates them without a limit; an uncompressed iTXt such as Adobe's XMP may be larger), and, if it uses a palette, give the palette before its pixels (ffmpeg draws one that does not blank, browsers refuse it); a WebP's frame header must match its VP8X canvas and it must not be animated; a JPEG is walked to its first image's end the way ffmpeg 6.1 reads it, cut there, and refused if anything could show ffmpeg a frame header the walk does not see: two frame headers, a segment running past the end of the file, a DQT or DHT whose tables do not fill it exactly (or use a table id ffmpeg stops at), a SOF, SOS or DRI longer than its fields, a segment ending in FF before a non-marker byte (ffmpeg skips some APPs one byte short), and every marker ffmpeg does not read but scans for markers (lossless, arithmetic and hierarchical frames, DAC, DNL, JPGn, JPEG-LS); FF before a byte below C0 is a stray byte, as in ffmpeg. 95 ordinary JPEGs (Pillow and ImageMagick: baseline, progressive, 4:2:0 / 4:2:2 / 4:4:4, CMYK, grey, EXIF, multi-segment ICC, COM, restart markers, phone files) all still pass. Up to 16 megapixels it is decoded normally; a baseline JPEG up to 160 megapixels is decoded by the decoder at 1/2–1/8; any side over 16384 px is refused from the header (a 1,000,000 × 1 PNG is 4 kB but needs 660 MB to scale), except that a baseline JPEG is held to both limits at the size it is decoded at (a 60000 × 2600 one is read at 1/4). Anything else over the limit is refused without decoding. Every ffmpeg decode of a logo also carries `-max_pixels` (the header's size plus alignment) and `-max_alloc 256 MB` (a limit per allocation, for the whole process: measured safe for the 1080 × 1920 and 4K 10-bit clips the overlay also decodes; `lib/media-input.ts logoDecodeArgs`), the recording overlay included. And every logo decode and encode runs as `sh -c 'ulimit -v 1200000 && exec ffmpeg -nostdin -threads 1 -filter_threads 1 …'` with a 20 s timeout and SIGKILL (`runLogoFfmpeg`): a hard 1.2 GB address-space cap that holds whatever a parser misses (the reviewer's hidden-header JPEGs, decoded with no parser in front, fail under it in under a second). `/bin/sh` is dash in the worker image (node:22-bookworm-slim), whose `ulimit -v` is built in; `prlimit` is not relied on. Measured address space with one thread: 804 MB for the largest accepted file (16 MP 16-bit RGBA PNG), 732 MB for a 16 MP progressive 12-bit CMYK JPEG, 517 MB for a 160 MP baseline at 1/8, so the cap leaves about 50% headroom (a 25 MP 16-bit PNG, ClipForge's branding limit, needs 979 MB). Those numbers are ffmpeg 6.1's; the worker image runs Debian bookworm's ffmpeg 5.1, so each worker process proves the cap itself before its first logo (`checkLogoCap`, memoised, concurrent callers wait for the one check; a job that decodes no logo never runs it): it makes a 5000 × 5000 16-bit RGBA PNG (`testsrc2`, uncapped, 30 s limit) in a temp folder, decodes it through the production decode at the cap, deletes it and logs the ffmpeg version line and the outcome once. If the decode runs out of memory, the cap is raised to 2 GB for the process and checked again; if that passes (or fails for another reason, such as the time limit), the cap stays raised and the owner gets the once-a-day alert `logo_cap_calibration` naming the ffmpeg version; only if it runs out of memory at 2 GB too is the cap switched off for the process (`-max_pixels`, `-max_alloc` and the time limit stay), and the owner is alerted. If the decode fails with a plain exit that points at the cap itself (the shell's exit 2, or its words about `ulimit`: it refuses `ulimit -v` under a lower hard limit, which would fail every logo), it is tried once without the cap; if that passes, the cap is switched off and the owner alerted. A time-limit kill, a kill from outside or an ordinary decoder error is a hiccup, not the cap: the default cap is kept and an error is logged, as when the image cannot be made. The check never throws, so it cannot stop a week. Cost, measured locally: about 2 s once per process (0.8 s to make the image, 1.2 s to decode it), peak 567 MB resident while making it and 550 MB while decoding it. The recording overlay (`steps/render.ts`) is not under the cap, because it decodes the whole clip; its logo input is always the worker's own PNG of at most 1024 px. A decode stopped by our own cap or timeout counts as an unusable logo; a local error (ENOENT, ENOSPC) or a kill from outside (the OOM killer) is transient (`LogoUnavailableError`) while the run will be retried; on a week's last attempt (or a run that is not retried) the week is made without the logo and the owner gets the unusable-logo alert, so a machine that kills every decode cannot fail a week for good. The decoded pixels are re-encoded as a PNG of at most 1024 px, and that PNG is all that Chrome, the overlay and every later step see, in every mode (the original's own pixels at that size). The ClipForge branding logo goes through the same `readyLogo` (no clean-up, `steps/branding-logo.ts`, up to 25 MP so a 5000 × 5000 PNG still renders). A logo refused as too large or unusable is left out of the video and the owner is alerted once a day (`logo_too_large:` / `logo_unusable:<clinic>`; "Decoder said" is the decoder's last stderr lines, not the command line, cleaned, its end kept, at most 240 characters). A sideways phone JPEG is turned by its EXIF orientation in the worker as in the browser. The app shows a logo on its own chip everywhere (`lib/dentvid/logo-chip.ts`: the Settings preview, the wizard summary, /admin). The iPhone app's own preview ("See it with your logo") draws the stored logo on its chip too (2026-12-03, `ios/DentVideo/Core/Sources/DentVideoCore/LogoPlate.swift`): it reads the decision from the file's own marker, as the worker does first, with the same chip rules as `logo-chip.ts` (pinned by the app's `WebParityTests`, and tested on PNGs written by `withLogoDecision`). That covers every web-cleaned upload and every chosen original without a change to the mobile API, which still sends no `logo_quality`. A logo picked in the app is uploaded unmarked and shown on white, as the web's own form shows a file it did not clean: the worker cleans it at render, and a decision stored `by: "worker"` describes the worker's cleaned copy, not the stored file. Colour profiles are carried, not converted: the upload's ICC profile (a PNG's first iCCP, inflated under a 64 kB bound, or a JPEG's APP2 parts), if it is an RGB profile of at most 64 kB, is written as ONE fresh iCCP chunk (only if it stays within the 64 kB a logo's iCCP may have) into `logo.png` and `logo-normalised.png`; without one, at most one each of the PNG's sRGB, gAMA and cHRM of their fixed sizes (with a profile, the PNG spec leaves them out), so a Display P3 logo keeps its profile (tested: chunk well-formed, profile bytes identical, ffmpeg and Pillow still decode). Nothing else is copied: 31 iCCP chunks, one that inflates to 67 MB, or a grey or CMYK profile never reach the file every overlay decodes. A WebP's ICC profile is not carried yet. The iPhone app re-encodes a picked logo in sRGB (2026-12-03: `LogoPreviewView.swift` `PreparedLogo`, `format.preferredRange = .standard`; before, a P3 iPhone wrote an extended-range Display P3 image), unit-tested with a Display P3 PNG whose output must be 8-bit sRGB carrying the colour's own sRGB bytes (`Tests/Unit/LogoAndFileTests.swift`).

The logo screens can be looked at without a session: `DENTVIDEO_DEV_PREVIEW=1`, then `/dentvideo/dev/app?screen=settings&logo=red|white|tooth`, `?screen=wizard&logo=…` and `/dentvideo/dev/admin?screen=clinic&logo=…` (cleaned, marked logos from `app/dentvideo/dev/logo-fixtures.ts`).

Before/after stills of every fixture: `cd worker && npx tsx src/bench/logo-stills.ts --out DIR` (Remotion renderStill: the corner mark over a photo and the sign-off, before and after). Limits: a photo is recognised by texture and colour count, so a very smooth photo can be taken for flat artwork (it is then shown as a badge, not cropped); a sign is only cropped when a single even, rectangular board with lettering is found.

## Background library round 2 (02.12.2026)

Seven approved photos repeated heavily over a clinic's month. 84 new candidates (`prompts.v2.json`, `prompts.v2b.json`)
were judged at full size and in 200 % crops; I kept 23, an independent full-size review kept 5 (keep rate 6 %). One reviewer
is not enough: 18 of the 23 failed a second look (lens-like lights, pseudo-glyphs, orphan shadows, armrests through seats,
block pedestals). What fails most: pseudo-lettering or logos on objects, brushes that stand on nothing, peg or comb
bristles, whitening trays and aligners, camera-lens operatory lights, odd chair bases. Rule for the next round: two
independent reviews, both at full size, before an id joins `DENTAL_PHOTOS`.

## Background library round 3 (02.12.2026): real stock photos

Generated stills kept failing a second look (5 of 23 in round 2), so round 3 used real photos: 76 Pexels candidates
(public CDN, no API key, free licence; photographer and page recorded per photo), 17 approved by an independent
full-size review (`pexels.v3.json`, `review.v1.json` `round4`). `DENTAL_PHOTOS` 12 → 29, `ANY_TOPIC_PHOTOS` 7 → 16; a
4-week test month used 27 distinct photos with no photo more than twice a week (was 12, and up to four times). After
the second review (below): 26 approved, 15 for any topic, 23 distinct a month; at most twice a week in the test month,
and in the reviewers' simulation of 900 weeks about 0.6 % of weeks use one photo three times.
Cleaning, check-up and clinic topics finally have instruments and real treatment rooms; brushing has six more
brush photos. Still no approved photo for aligners beyond the cases, whitening beyond `whitening-24`, implants,
root canal, sensitivity, or children beyond `kids-01` and `kids-26`.

The reviewer's notes became rules in `suggest.ts` (both mirrors, tested): one room shot four ways and one brush set
three ways (at most one of each per video, `PHOTO_SETS`); the room shots never sit under words that speak for the
clinic's own premises (`STOCK_ROOMS`, KM-67) and the wide ones open a video only when nothing else can
(`WIDE_ROOMS`); the dark `cleaning-42` never opens a video (also enforced by the renderer for any order a clinic
picks, `NOT_OPENING_BACKGROUND_IDS`) and comes at most once a week (`ONCE_A_WEEK`).

**Stock photo checklist** (before an id joins the library, at full size, not from a contact sheet):
- [ ] Lettering, logos and brand marks on every object: chairs, units, kits, cards, handles, tubes (KM-94). The alt
      text and the page slug never mention them: Invisalign, "lark", GNATUS, NEODENT and Woodpecker were all
      found only by looking.
- [ ] No jar of powder or paste next to brushes (reads as tooth powder or a home remedy, KM-95), no food or drink
      that a dentist would object to.
- [ ] No people, hands, faces or reflections; no screen showing an image (an X-ray on a monitor).
- [ ] Look at the 9:16 window, not the whole photo: what lands at the edges after the crop (a power strip, an LED,
      a tarnished end cap). Record the crop centre (and a top cut, if needed) with the photo.
- [ ] Note what the photo must never do (open a video, sit under "our clinic", share a video with a near-twin).

**Second review of round 3 (02.12.2026, the samples made with the new photos, PR #305).** One full-size review of the
photos was not enough: watching the samples, a second reviewer found three photos wrong for where they sat, and the
rules gaps behind them. Retired: `hygiene-40` (a dropper bottle and charcoal-looking bristles read as an oil or charcoal
remedy, KM-96), `hygiene-41` (a floss jar that reads as a salt shaker, KM-95), `clinic-45` (a model mark "C8+" and an
X-ray monitor no 9:16 window leaves out, KM-94). New rules in `suggest.ts`: a stock room never in the last slot,
behind the sign-off with the clinic's logo and name; one treatment room per video (`clinic-01` with the stock room);
one mirror-and-probe photo; no instrument close-up behind whitening, dental-anxiety or children's videos, and no
`hygiene-45` behind a children's one (`TOPIC_EXCLUSIONS`, KM-97). Probe (18 topics x 60 seeds x 30/50 s, with and
without an avoid list, 4,320 videos): no rule broken, every video filled, at least six distinct photos per topic.

Checklist additions, for every stock photo and every sample made with one:
- [ ] Watch the sample, not only the photo: what the photo says under that topic's words (an oil bottle under "bleeding
      gums", a drill under "whitening", a stock room under the clinic's logo).
- [ ] Remedy look-alikes: dropper bottles, dark (charcoal) bristles, jars of powder, salt or pepper shakers.
- [ ] Readable model marks on equipment, not only brand names (KM-94).
- [ ] A re-rendered sample keeps its audio where the published file had it: measure the offset against the old file
      (cross-correlation, `docs/PREVIEW_RERENDER.md` twelfth pass); the Remotion render adds 2048 samples (42.7 ms).
- [ ] Run `scripts/dentvideo-backgrounds/sample-photos.py` after any sample changes: `audit.test.ts` refuses a record
      whose hashes no longer match, and checks the dev app's demo samples (the landing's app shots) against it (KM-98).

**Second gate of round 3 (02.12.2026, KM-99): an allow-list, not a deny-list.** The topic exclusions above only worked
when the stems recognised the topic; "Scared of the dentist?", "Zahnarztangst" or "赤ちゃんの最初の歯" got a drill in
every week. `ONLY_FOR` in `suggest.ts` now lets an instrument close-up start only a scaling, implant or root-canal video
and `hygiene-45` only a brushing, cleaning, sensitivity or breath video; a topic the stems miss falls back to brushes,
the chair and the room. The renderer (`shownPhotos`) also never ends a clinic's own order or a stored plan on a stock
room. The reviewer's probe (203 cases, 104,748 calls) finds no violation; the published samples keep their picks; a test
month still uses 23 distinct photos, at most twice a week; across the reviewers' 900 simulated weeks, 5 to 6 (about
0.6 %) use one photo three times.

**Third review (02.12.2026, KM-99 continued): only a strong signal opens the allow-list.** Opening `ONLY_FOR` on the
script's leading category was not fail-safe: check-up words lean to cleaning, and "nervios", "nerveux" matched the
root-canal "nervio", so "¿Nervios antes de ir al dentista?" or "Your little one's first check-up" still got a drill. Now
only the service (its category) or a treatment named in the title (the topic before its first " . " and the plan's
title: "Scale and polish", "Zahnimplantate", "Wurzelbehandlung") opens it; pain words never do. A whitening, anxiety or
children's topic in the title or the service wins over a treatment; named only in the hook or script ("Don't worry" in
a scale-and-polish hook) it does not. Root-canal "nerve" words match as whole words only; a periodontology service
counts as cleaning. Fourth review: the everyday "nerves" (nerves, nerfs, nerwy, 神経質, العصبية) are calm stems, and only the tooth's nerve ("tooth nerve", "nerf dentaire", 歯の神経, عصب السن) names root canal; title words for children and whitening (hijo, Nachwuchs, うちの子; heller, más claros, jaśniejszy, إشراق) keep photos away. The reviewer's fail-safe probe (148 titles): no instrument in any week. The probe: 0 violations; the review's false-negative check (63 scaling, implant and root-canal
variants): none lost its instruments, four gained them.

**Known gap (LOW, not fixed): the photo picker's order badges.** `background-picker.tsx` numbers the photos in the order
the clinic picked them. The render (`shownPhotos`) can differ: a photo that must not open moves behind the first that
may, and a stock room never ends the video (it trades places with the nearest photo before it, or is not drawn). Showing
the render order would mean moving `shownPhotos` into a module the picker can load without the Remotion composition;
until then the badges show the clinic's order, which is what is saved.

**Known limitation (LOW, not fixed): narration about 43 ms late in every render.** Remotion's AAC path (ADTS) delays the
narration by 2048 samples (42.7 ms) against the frames, in production renders as in the sample re-renders (where the
narration is pre-trimmed to compensate, `docs/PREVIEW_RERENDER.md`). Not user-visible: EBU R37 allows sound up to 60 ms
late. A fix belongs with an impulse regression test (a click on a known frame, measured in the output) so it cannot
drift back.

## Video quality v2 (10.12.2026): the clinical look

Owner goal: "Ürün çok daha kaliteli olmalı." A design jury compared three directions and chose "clean clinical
light" with grafts from the other two. It is the `clinical` theme (`worker/src/remotion/clinical/`, mirrored to
the web preview) and the new `HOUSE_THEME` (`dental/week.ts`). A changed video keeps the look it was made in.
ClipForge never gets it (`CLIPFORGE_THEMES`, `plan-from-prompt.ts offeredTheme`): it draws dental photos.

What changed on screen:

- **Text only on opaque panels, in ink #0E1A1A.** No scrim, no tint over photos, no text over a photo. Four
  layouts: a card over the photo (875 wide, 16 px brand bar), a split (photo above, pale panel below), a diagram
  card (at most two per video) and the end card (logo disc straddling the panel, clinic name, a 120x8 brand rule,
  the reviewed CTA; a button and a contact row only when the reviewed script or the clinic's own fields give
  them). No two scenes in a row share a layout; the choice is seeded per video.
- **Typography roles** (Inter Display / Inter): hook 104, statement 92, list 76, eyebrow 44 caps, CTA 58; nothing
  under 38 px. Line breaks are measured in Chromium and balanced; text shrinks at most to 80 % and otherwise the
  render warns (`layout:`) and the line goes back to review.
- **One keyword per scene** in the clinic's colour with an underline or tint wiping in when the narrator says it
  (word timings), else after a fixed delay. Production renders do not pass word timings yet, so they use the
  fallback until the transcript is wired through.
- **Brand colour roles** (`clinical/roles.ts`): `brandInk` darkens the brand in OKLCH until 4.5:1 on white;
  `onBrand` is white or ink, whichever passes; tested on teal, coral, yellow, neon blue, pale pink and near-black.
- **Photos:** only the 13 2K library photos (cleaning-42 excluded), untinted, framed on a focal point, wide or
  tight, a 1.00 to 1.06 push, never above 1.1 device px per source px, changing only on a cut; a neutral levels
  lift only when the shown area is darker than 150/255. The end card never shows a stock treatment room (KM-67).
- **Diagrams** (tooth arch with numbered zones, brush at 45 degrees, floss in a C) are drawn in code in the
  clinic's colour. **None is signed off by a dentist yet**, so clinic videos do not draw them; only sample review
  renders do (`allowUnsignedDiagrams`).
- **Motion:** hard cuts; outgoing text fades and lifts 16 px over its last 6 frames; lines rise 24 px over 9
  frames, 4 apart; frame 0 shows the whole hook with no entrance.
- **Samples:** H.264 CRF 19 at 1440x2560 (2-3 Mbps measured on the four renders below, was 0.3), posters
  1440x2560 (were 540x960).

Measured on the local re-renders (EN brushing, aligners, whitening; TR implant stages; existing narration, no
API call): average frame brightness 201-219 of 255 (the live EN samples: 106-109, KM-198); no dark stretch
(KM-193); every scene on the narration (KM-194; the TR plan was re-timed to its own narration, the published TR
sample is 1.3-1.9 s late from scene 3 on); no layout warning; every source at or under 1.0x.

New checks: KM-196 to KM-204 in `docs/KNOWN_MISTAKES.md`; `scripts/check-dentvideo-sample.mts --light --poster`.

### Video quality v3 (10.12.2026, same day): review fixes, layout and photos

An independent review of the v2 renders and the owner's note ("the lower ~45 % of most frames is an empty
light panel... it reads like a slide") led to a second pass. No API call; the existing narration and local
Whisper word files were reused.

- **Layout (KM-211, KM-212, KM-213).** No fixed panel any more. Split, diagram and end scenes are a full-bleed
  photo with a white rounded sheet sized to its content (`layout.ts SHEET`, `sheetPlace`), placed top or bottom
  where it hides less of the photo's subject (`pickSide`), inside the Reels/TikTok safe area. List and compare
  rows still to come show as a faint preview (opacity 0.3) and brighten on their word. Boxes are solid within
  4 frames (`MOTION.boxIn`); only the text staggers in. Text holds until the hard cut (KM-209).
- **Photos (KM-207, KM-208).** 14 new Pexels photos at 2K (`scripts/dentvideo-backgrounds/pexels.v4.json`,
  photographer and URL per photo, Pexels License). Each topic draws its own photos first (`TOPIC_PHOTOS`): the
  four samples share no photo. The hook opens on a photo with one clear subject (`PhotoMeta.hook`). The end card
  never puts the clinic's name over a person or a room (`endCardSafe`, `TOPIC_END`), because the Pexels licence
  forbids implying that a person shown endorses a product. Turkish "İmplant" now reads as the implant topic.
- **Graphics (KM-210).** Diagrams, number chips and compare marks are drawn on `brandInk` with white marks, so a
  yellow or coral clinic colour stays visible on white (stills checked on #FF6F61 and #FFD400).
- **Compare marks (KM-205).** Judged in either order ("Use / Skip" gets the check on "Use").
- **Sample scripts.** Brushing hook is a question ("Ever feel your brush misses the same spot?"), "Fast
  scrubbing" replaces "Too hard"; whitening says "It works on stains, not tooth structure."; the TR end card reads
  "Hangi aşamada olduğunuzu kontrolde hekiminiz söyler." (voice unchanged) and the empty 6.7-9.0 s scene is a card.

Measured on the four 1440x2560 renders, compressed with `scripts/compress-dentvideo-sample.mts` (H.264 CRF 19,
capped at 6 Mbps): brushing 4.40 Mbps, aligners 3.83, whitening 3.67, TR implant 3.59 (the live EN samples were
about 0.3); loudness -14.0 to -14.5 LUFS, true peak -1.9 to -3.1 dBTP; average brightness 166-187. One KM-193
flag: brushing 20-23 s at 83 % of the median (mean luma 165, above the 140 light floor; a closer crop of the
bearded hook photo), judged not dark. No layout warning in any render.

Still unproven: no dentist has signed off the three diagrams (clinic renders still do not draw them); people in
stock photos appear in the body of clinic videos, which the owner should confirm against the Pexels terms; with
four staged photos, a 7-scene video shows each body photo twice (different crops).
