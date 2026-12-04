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
- **Ratios.** "2 in 3" and "1 in 4" are stored as ratios. `checkNumbers(sentence, fact)` requires
  every "N in M" phrase in a draft to match a ratio exactly and every other number to sit inside one
  of the fact's ranges, so "1 in 3" or "3 in 2" fail where a range would have let them through.
  Multipliers ("2 to 3 times") use the unit `times`.
- **Outcome figures.** Facts that report survival, success or disease rates from studies carry
  `outcomeStat: true` and are worded with "in studies" / "studies report". The pipeline must keep
  that framing, and `factFor` drops them for markets in `OUTCOME_STAT_EXCLUDED_MARKETS` (`tr` by
  default) unless `allowOutcomeStats` is set after the reviewing dentist agrees.

## How it is meant to be used (later)

Not wired into the pipeline yet. The plan: the script writer receives the card(s) for the week's
topic as its only source of numbers and clinical claims; the accuracy reviewer checks a draft
against the card's facts, doNotSay patterns and hedges; topic picking uses `patientQuestions`.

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
- Checkup interval: no clearly better interval in trials (6-24 months); the NHS 3-24 month range and
  the age-18 limit are UK only.
- Adult toothpaste: 1000-1500 ppm (WHO) vs 1350-1500 ppm (UK); solved per market (see above).
- Child brushing supervision: until 7 (NHS) vs 5-6 (ADA).
- Knocked-out tooth: replant within 15 minutes (IADT) vs reach a dentist within 30 minutes (AAE);
  rinse in milk/saline/saliva (NHS) vs water (AAE). The full IADT guideline is paywalled and unread.
- Sealants: last "4 years or more" (NHS) vs "many years" (AAPD).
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
in that market, and that the Turkish review sheet lists every card and fact.
