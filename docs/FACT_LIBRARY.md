# Clinical fact library (v1)

Code: `worker/src/dental/facts/` (types, `sources.ts`, `cards/*.ts`, `index.ts`, `facts.test.ts`).

## What it is

48 cards, one per topic a clinic's weekly videos can be about (implant healing, whitening
sensitivity, a knocked-out tooth...). Each card holds:

- **facts**: one claim per statement, in plain words, with numbers as ranges and units, and
  "N in M" figures as exact **ratios** (`{count, outOf, what}`), never as ranges;
- **certainty** per fact (`established`, `usually`, `sometimes`, `uncertain`), which decides the
  hedge (`hedgeFor(certainty, market)`): established facts are said plainly, `usually` gets one
  frequency word, `sometimes` says it happens to some people, `uncertain` says the evidence is
  unclear or is left out;
- **conflict** where sources disagree, quoting both, so a script uses the range and never one end;
- **patient questions** per market (TR, EN-US, EN-GB, DE, ES, FR, PL, JA, AR), each listing the
  fact ids that answer it (`answeredBy`), with no brand names;
- **warning signs** with urgency (emergency, same-day, soon);
- **doNotSay** patterns, each with an example the pattern is proven to catch;
- **useful angles** (what patients miss and a video can teach);
- **sources**: every fact cites at least one source in `sources.ts` with full citation, URL or DOI,
  and a `supports` line saying what the source itself says. 75 sources, each opened and read on
  2026-12-04; papers were read as their PubMed abstract only.

## Markets, ratios and outcome figures

- **Market scope.** `markets` limits a fact to the markets it is true for (NHS costs and UK rules:
  `en-GB`; the EU amalgam rule: `de`, `es`, `fr`, `pl`; EU/UK whitening law: those plus `en-GB`).
  `byMarket` swaps in a market's own statement, numbers and sources. Use `factFor(fact, market)` /
  `factsForMarket(card, market)`: they drop out-of-scope facts and apply the variant. Example: adult
  toothpaste is WHO 1000-1500 ppm by default and NHS 1350-1500 ppm for `en-GB`.
- **US toothpaste.** en-US scripts get the WHO range. The ADA sources read set no 1350 ppm floor
  (they ask for fluoride toothpaste with the ADA Seal). The audit noted that most US adult
  toothpastes are about 1000-1150 ppm; no source read for v1 says so, so it is not a fact. Reviewer
  to confirm before any US-specific ppm figure is added.
- **Ratios.** "2 in 3" and "1 in 4" are stored as ratios, never as ranges. Multipliers ("2 times
  the risk") use the unit `times`.
- **Outcome figures.** Facts that report survival, success or disease rates from studies carry
  `outcomeStat: true` and are worded with "in studies" / "studies report". The pipeline must keep
  that framing, and `factFor` drops them for markets in `OUTCOME_STAT_EXCLUDED_MARKETS` (`tr` by
  default) unless `allowOutcomeStats` is set after the reviewing dentist agrees.

## How it is meant to be used

The script writer receives the card for the video's topic as its only source of numbers and
clinical claims; the accuracy reviewer checks a draft against the card's facts, doNotSay patterns
and hedges; topic picking uses `patientQuestions`. Step 5 of the elite pipeline wires the first
part of this into today's pipeline, off by default (next section).

**The pipeline reads cards only through `scriptCard(id, market)`, `scriptCardsForService(family,
market)` or `scriptCards(market)`.** They return the market's facts and variants, drop outcome
figures where the market excludes them, keep only questions a remaining fact answers, never include
`evidenceNote`, and return only dentist-signed cards unless `includeUnreviewed` is set. `FACT_CARDS`,
`getCard`, `cardsForService` and `reviewedCards` are raw and internal (tests, docs, review tools);
a test fails if code outside `worker/src/dental/facts/` uses them.

## How the pipeline uses it

Code: `worker/src/dental/fact-wire.ts`, called from `strategist.ts` (planWeek), `week.ts`
(produceVideo), `narrate.ts` and `accuracy.ts`. Tests: `fact-wire.test.ts`, two cases in
`cost-model.test.ts` and one in `prompt-hygiene.test.ts`.

The rule everything below follows: **Gate A must never make a video worse than the flag-off
pipeline.** It acts only on a figure it can positively read that positively contradicts the card.
When it is unsure, it logs. It never rejects a topic by itself.

- **Off by default.** Only `DENTVID_FACTS=1` turns it on. With the flag off nothing in the library
  is read and every request is byte-identical to the pipeline before the wiring. With the flag on
  and **no dentist-signed card** (today: none is signed) it is byte-identical too: the accessors
  return nothing, so there is nothing to add. Both are pinned by tests, and the request bytes were
  also compared by hash with the code before this change (26 requests, two clinics).
- **Which market.** The clinic's language and country give the market (`tr`/TR, `en-US`/US,
  `en-GB`/GB, `de`/DE+AT, `es`/ES, `fr`/FR+BE+LU, `pl`/PL, `ja`/JP). A language outside its home
  market gets no card (EU and NHS facts must not reach Switzerland or Mexico). Arabic (`ar`) maps
  everywhere except Türkiye, the EU and the UK, whose rules the `ar` market does not carry. A
  clinic in Türkiye never gets outcome figures, whatever its language: the card is filtered by
  the clinic's country as well as by its market (the patient questions only those figures
  answered go with them).
- **Which card.** The topic's treatment families (`families.ts`) give the candidate cards through
  `scriptCardsForService`. The topic's word stems pick one: stems are weighted by how few
  candidates share them, a stem in the card's own title or the topic's title counts double, and
  common words ("dental", "teeth", "denta", "how long") never count. The best card needs at least
  two matching stems, a score of at least 1 and 1.5 times the runner-up's score
  (`PICK_MIN_STEMS`, `PICK_MIN_SCORE`, `PICK_MARGIN`). Alternatively a card wins when one of its
  own patient questions shares at least 60% of its stems with the topic and leads every other
  card's best question by 0.15 ("Root canal: does it hurt?" against "Does a root canal hurt?").
  One stem is enough only when it is in this card's title, the topic's title and no other card
  ("Toothpaste for toddlers"). A treatment named at the head of the topic's title must be in the
  chosen card's title when any candidate's title has it: "Implants for a knocked-out front tooth"
  gets no card rather than the knocked-out-tooth card it came to through the implant family.
  For a Turkish clinic (language `tr`) each card's Turkish title words
  (`worker/src/dental/fact-titles-tr.ts`, "Diş çekimi sonrası bakım, çekimden sonra ne yenir")
  are read as part of its title, because the card titles are English and a Turkish topic could
  otherwise match only the card's Turkish patient questions. Thresholds and the treatment-anchor
  rule are unchanged, and other languages never read these words. A test fails if a card has no
  entry; 33 common Turkish topics are pinned (0 wrong picks), and 15 holdout phrasings written
  after the title words must never get a wrong card (10 found their card when written).
  Otherwise there is no card and the video is written as before: the wrong card would hold correct
  figures to the wrong facts. The common EN and TR topics are pinned in a table in
  `fact-wire.test.ts`, including the ones that must stay null ("Sensitive teeth" between the
  whitening and the sensitivity cards). German, Spanish and other topics often get no card: the
  stems are English-tuned, and a null there is accepted, not a bug.
- **The hook.** A topic's hook is checked when the card is picked. If its figure contradicts the
  card, the topic runs without the card (logged): the writer is told to keep the hook word for
  word, so it could never pass.
- **Where the card goes.** Always in the user turn, never a system prompt, so the cached system
  prompts stay byte-stable. It goes into: the strategist's weekly brief (the signed cards for the
  clinic's services, in the order of its services, capped at 12,000 characters
  (`STRATEGIST_FACTS_MAX`): past the cap the facts are left out card by card from the clinic's
  last services, so the first cards keep theirs; titles and questions stay, and only then are the
  last cards cut); the writer's per-video brief
  (`scriptBriefParts` video part, not the cached clinic part); the narrator's brief (for checking
  only: it still says only what is on screen); and the clinical reviewer's request, for the script
  and the caption, as its reference. The card text holds the market's statements, figures as
  ranges, the hedge per certainty, "use the range" where sources differ and the study-figure
  framing. It also holds this market's patient questions, the warning signs, and each doNotSay as
  `Never say anything like "<example>" (reason: <why>)`, never the reason alone, since the reason
  often states the right fact. It says the card wins over other clinical references while market,
  advertising and known-mistake rules still apply. No `evidenceNote`, no source ids, no conflict
  text. Study follow-up ranges are marked "how long the study ran: not a timing to give patients".
- **Gate A, figures against the card** (deterministic, free). Sentences are split with
  `pacing.sentencesForPacing`, which keeps "e.g." and "approx." inside their sentence. Each figure
  is judged:
  - *ok*: an eligible range of the card holds it. Durations are converted, and a frequency and an
    interval are compared as reciprocals: "twice a year" = every 6 months, "once a year" = 12
    months, with 2% slack for month lengths.
  - *contradicts*: the figure has a known unit and a range that plausibly measures the **same
    thing** does not hold it. "Same thing" means the sentence names that range's subject, from
    `worker/src/dental/fact-subjects.ts`: English and Turkish subject words for every range, keyed
    by fact id and range (gauze/gazlı bez/ısır, clot/rinse/pıhtı/çalkala, brace/tel/ortodonti,
    replant/back in/yerine tak, heal/fuse/bond/kaynaş/tutun/iyileş, check-up/kontrol/diş hekimine
    gid-, ...). `null` there means a range is never enforced (counts and calendar years). A range
    without an entry (none today; a test fails if one appears) falls back to the old shared-stem
    fold. A range about what the sentence names decides first: "Günde bir kez fırçalamak yeterli"
    is held to the brushing range even though the same card's tongue-cleaning range says once a
    day. A sentence that only points back ("Bu süre…", "Bu tedavi…", "This period…", "It…") takes
    the subject of the sentence before it. A frequency is compared with an interval only when its
    own clause names a visit or that range's subject ("Come in 3 times a year", "destekleyici bakım
    seansları yılda bir kez"; not "Brush twice a day and see us every 6 months"). A bare "0" /
    "zero" / "sıfır" (zero risk) always contradicts.
  - *unsure*: everything else: no unit, an unknown unit ("mos", "fortnights", "decades"), a vague
    word, or no range about the same thing ("avoid hot drinks for 24 hours" on the implant-healing
    card). Unsure figures are only logged.

  Ranges marked `role: "follow-up"` (how long a study ran, e.g. CHK-01's 4 years) never confirm a
  figure. A range with `onlyWith` confirms only when its cue is within about four words of the
  figure: IMH-03's 1-week range needs immediate loading by name ("immediately loaded", "same-day
  teeth", "the same day or", "aynı gün diş", "hemen yükleme"; not "right away", not "hemen
  hemen"), and also its subject (loading, "yükle", "fitted"), so "implants heal in 1 week" and
  "same-day implants heal fully in 1 week" fail.
  Referrals (KM-136) are never dropped, and only the warning-sign timing inside the trigger is
  exempt: "**İki haftada** azalmazsa hekiminize gösterin", "if it bleeds **for more than 2 weeks**,
  get it checked". Turkish needs the KM-136 detector with its trigger verb
  (`referralClosing(...).trigger`), and the figure before that verb in the same clause, with no
  comma, "ve", "ama" or "fakat" between them. English needs a referral to the dentist or clinic
  ("see/ask/visit/call your dentist/us/the clinic", "get it checked") and an if/unless warning
  sign, and the figure right after "for more than", "longer than" or "after". In both languages
  the warning sign must be a symptom (bleeding, pain, swelling, sensitivity, kanama, ağrı, şişlik,
  hassasiyet, or a Turkish symptom verb: azalmazsa, geçmezse, artarsa, sürerse), never the
  treatment: "If your implant has not fused after 2 weeks, see your dentist", "İki haftada
  kaynaşmazsa hekiminize gösterin" and "İmplant iki haftada kaynaşır ve ağrı geçmezse…" are
  checked. Every other figure in a referral sentence is checked ("Hekiminize sorun: implant iki
  haftada kaynaşır" is flagged).
- **What Gate A does with a contradiction.** It enforces in **English and Turkish only**. A video
  gets **at most one extra model call for Gate A in all** (`GATE_EXTRA_CALLS`), shared by:
  - Screen, checked before anything is narrated: a contradicting figure on screen gets one
    re-plan. If the re-plan is not clean, the card is given up for the topic.
  - Narration: one narrator fix pass, if the call is unused. If the figure is still there, its
    sentence is dropped, but only when exactly one sentence carries it, that sentence is not a
    referral, it holds no figure the card confirms (dropping "3 to 8 months (sometimes 14 months)"
    would drop correct advice), the next sentence does not open with That/This/Bu/Bunun or
    continue it ("Keep the habit", "Stick to it", "Bu alışkanlığı…"), and at least 80% of the text
    and something non-empty stays. Otherwise the text is kept and the card
    is given up for the topic.
  - Caption: the same rules as the narration, inside the copywriter's write step.

  When the card is given up, exactly this is kept: the draft written so far (it was written with
  the card in its brief, so it is not the text a flag-off run would have produced), and the
  narration or caption as it was before Gate A acted on it. From that point on no request carries
  the card (later drafts, the reviewers, the caption), and the existing checks and both reviewers
  decide as they do with the flag off. Gate A never rejects, and never hands an empty narration
  to `narrationProblems`.
  The screen re-plan runs without the planner's repair round (`planFromPrompt` `repair: false`):
  an invalid re-plan costs its one call and the card is given up. The narrator fix and the caption
  rewrite go through `agentJson`, which may still retry a cut-off or invalid JSON reply once, as it
  does for every call with the flag off; that retry is not counted against the one call.
- **Other languages: report only.** Elsewhere the figures are found with `number-mentions.ts`,
  written out in English ("3 weeks") and judged the same way. The findings are logged and nothing
  is sent back, dropped or rejected. Their frequencies ("zweimal täglich"), decimals ("1.450 ppm")
  and fractions ("ein halbes Jahr") are not read reliably yet.
- **Cost.** With no contradiction there is no new call: the call sequence and models are pinned
  equal to the flag-off pipeline. Measured worst case (`cost-model.test.ts`, Gate A firing on
  screen, narration and caption): **one extra call**, the writer's re-plan. That is 9 → 10 calls
  and about $0.127 → $0.152 modelled a video, above the $0.14 happy-path budget for that video.
  A narrator or copywriter fix costs less than a re-plan. The card adds about 1.5-2.5k characters
  to four user turns of a video (about $0.005 a video at Sonnet 5.5 input prices), and at most
  12k characters to the weekly strategist brief. The shoot card's own accuracy review does not
  get the card yet (`shoot-card.ts` is left for PR #324).
- **Unsigned cards.** Never in production by default. `DENTVID_FACTS_UNREVIEWED=1` together with
  `DENTVID_FACTS=1` lets unsigned cards feed scripts, and logs a warning every time a card is read
  that way. It is for a supervised eval only. Tests use `allowUnreviewedFactCardsForTests`, which
  throws outside vitest.
- **Known limits.**
  - Gate A cannot bind a figure to its noun. It reads what a sentence is about, not which noun a
    figure belongs to: a figure passes when any eligible range of the card holds it ("Healing takes
    6 months" passes on a card whose only 6-month figure is the recall interval), and contradicts
    only when the sentence names the subject of a range that does not hold it. The subject words
    are a list: a Turkish or English phrasing outside it is only logged. Every enforced range of a
    card that applies to `tr` has a Turkish wrong-figure sentence in the tests.
  - A range that starts at 0 still accepts any shorter duration with a unit ("0-1 week" accepts
    "half an hour"). A bare number or one with an unknown unit is only logged, so it is not
    accepted either.
  - The English referral detector is a pattern, not the KM-136 detector.
  - None of this has run against the real model yet: the paid eval decides whether the flag is
    turned on.

## What `checkNumbers` covers

`checkNumbers(sentence, fact)` is a deterministic guard for one sentence against one fact. It
accepts the sentence only if every figure it finds sits inside one of the fact's ranges of the
same kind, and every "N in M" is exactly one of the fact's ratios. Durations are converted
("half an hour" meets a 15 to 30 minute range; "3 to 8 weeks" does not meet 3 to 8 months).

It reads:

- digits, including 1,450 / 1.450 / 1 500 (thousands), 0.4 / 0,4 / .9 (decimals), full-width and
  Arabic-Indic digits, and glued units (5000ppm, 10x, 1in3);
- English number words (zero to ninety-nine, hundred, thousand, million, billion, dozen, once,
  twice, thrice, double, triple) and fractions (half, a third, two-thirds, a quarter of an hour);
- Turkish number words with case endings (üçte, biri, ikisi), yarım/yarı/yarısı, çeyrek,
  yüzde N, %N, N kat, günde/yılda N kez;
- ratios "N in M", "N in every M", "N out of M", "3'te 1", "üçte bir", "her üç kişiden (yaklaşık)
  biri", Arabic "N من M". Other proportion forms ("2 of 3", "two of every three", "2/3",
  "two-thirds", "half of") are read as percentages, so they must match a percent range;
- units: %, percent, (percentage) points, puan, ppm, times/x/fold/kat, times a day/year, hours a
  day, seconds to years in English and Turkish, ages, visits/seans, cases/vaka, teeth.

It rejects figure-like words it cannot check: hundreds/thousands/dozens, forever, for life,
lifelong, yüzlerce/binlerce/onlarca, ömür boyu, and, on a fact that states a proportion, vague
proportions (most, majority, çoğu).

It does **not**: tie a figure to its noun ("25% had mucositis" passes when 25% is the
peri-implantitis figure); read number words in languages other than English and Turkish (digits
only); treat "one", "a", "bir", "on", "altı", "yüz" or "bin" as figures except before a duration
or frequency unit or inside a ratio, because they are also ordinary words; or know which unit a
bare number has (a number with no unit is compared by value with every range of the fact). It is
one check among several, not a proof that a sentence is right. Regression cases, including the
independent re-check's attack sentences, are in `numbers.test.ts`.

## Review rule

Every card has `reviewedBy: null`. **A card must not gate or feed production until a licensed
dentist has reviewed it** and `reviewedBy` holds their name, registration number and date.
`reviewedCards()` returns only signed cards and is empty in v1. A card changed after review goes
back to `null`.

## Dentist review checklist (per card)

1. Each statement is correct, current and said the way you would say it to a patient.
2. Each number matches its source (open the URL/DOI; `supports` says what to look for) and the
   range is not narrower than the evidence.
3. The certainty level is right: nothing variable is marked `established`, nothing settled is
   hedged.
4. Where `conflict` or `evidenceNote` is set, the chosen wording is acceptable, or say which source
   your country follows.
5. Nothing promises an outcome, says "painless", "permanent", "best" or "guaranteed", or would
   break your country's health-advertising rules.
6. Warning signs and their urgency are right for your market (emergency numbers differ: NHS 111,
   999/A&E are UK-specific).
7. Country-specific facts (NHS costs, UK toothpaste strengths, EU amalgam rule) are not used
   outside their country.
8. Patient questions in your language read like real patients, and the facts listed in
   `answeredBy` really answer them.
9. Useful angles flagged "reviewer to confirm" are confirmed or deleted.
10. Sign: fill `reviewedBy` and update `lastChecked`.

Turkish dentists use `docs/FACT_LIBRARY_REVIEW_TR.md`: one row per card with every claim in plain
Turkish, its sources and columns for onay / düzeltme / not. A test fails if a card or fact is
missing from it; regenerate it when cards change.

## Weak or conflicting evidence (v1)

- Implant healing time: 3-8 months (Cochrane background) vs about 4 months (Oral Health Foundation)
  vs "up to several months" (ADA). "3-6 months" is not stated by any source read.
- Peri-implant disease: pooled 63% mucositis / 25% peri-implantitis of patients, but half of the
  pooled studies were at high risk of bias; marked as an outcome figure.
- Waiting to brush after acid: 60 minutes (ADA) vs at least 30 minutes (Healthdirect).
- Root canal soreness: 3-5 days (AAE) vs "a couple of weeks" (NHS); visits 1-2 (ADA/AAE) vs 2+ (NHS).
- Root canal "success": tooth survival 86-93% vs strict healing 68-85% measure different things.
- Crown after root canal: usually, not always (front teeth may not need one).
- Checkup interval: for adults who already attend regularly, one UK trial found no clearly better
  interval (6-24 months, 4 years); the evidence for children is unclear (Cochrane). The NHS 3-24
  month range and the age-18 limit are UK only.
- Diabetes and gum disease: the EFP's "3 times more likely" applies when blood sugar is not
  managed; with well-managed blood sugar the EFP says the risk is not higher.
- Prescription toothpaste strengths (2800 / 5000 ppm) are stated as UK figures.
- Adult toothpaste: 1000-1500 ppm (WHO) vs 1350-1500 ppm (UK); solved per market (see above).
- Child brushing supervision: until 7 (NHS) vs 5-6 (ADA).
- Knocked-out tooth: replant within 15 minutes (IADT) vs reach a dentist within 30 minutes (AAE);
  rinse in milk/saline/saliva (NHS) vs water (AAE). The full IADT guideline is paywalled and unread.
- Sealants: last "up to 4 years" (NHS) vs "many years" (AAPD).
- Whitening duration: "around" / "up to" 3 years; marked uncertain. Whitening sensitivity lasting
  "a few days" is now sourced (Oral Health Foundation).
- Global periodontitis burden (PER-05): "more than a billion cases" rests on one WHO estimate; the
  number varies by definition. Treat as weak; the reviewer may prefer to drop it.
- Low certainty: interdental cleaning trials, powered vs manual brushes (modest), retainer type,
  removing symptom-free wisdom teeth (insufficient evidence), bruxism prevalence (varies by method).
- No source found for: gum bleeding settling time, gum tenderness after a cleaning, filling
  lifespans, dry socket incidence and onset day, a loose temporary filling after a root canal. None
  of these is stated.
- Blocked sources (not cited): NICE recall guidance, ACOG, full IADT guideline text, SBU.

## Tests

`facts.test.ts` checks the schema (zod), unique ids, every fact and warning sign citing a known
source, every source being complete and used, range ends written in their statements, doNotSay
examples caught by their own patterns, no card saying what any card forbids, and that no card text
trips `scanHardRules`, `FEAR_RULE`, `scanKnownMistakes` or `scanWorkerKnownMistakes` (US and GB).
It also checks that ratios are written in their statements and never stored as ranges, that every
fact's own wording passes `checkNumbers` in every market while wrong figures fail, that market
scoping and variants resolve per market, that outcome figures are flagged, framed "in studies" and
excluded for TR, that patient questions name no brands and are answered by a fact on their card
in that market, that the Turkish review sheet lists every card and fact and states only figures
its facts hold, and that the pipeline accessor never carries `evidenceNote`, carries no outcome
figures for TR and is the only way code outside the library reads cards. `numbers.test.ts` holds
the `checkNumbers` regression cases.
