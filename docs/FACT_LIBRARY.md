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
(produceVideo), `narrate.ts` and `accuracy.ts`. Tests: `fact-wire.test.ts` and one case in
`cost-model.test.ts`.

- **Off by default.** Only `DENTVID_FACTS=1` turns it on. With the flag off nothing in the library
  is read and every request is byte-identical to the pipeline before the wiring. With the flag on
  and **no dentist-signed card** (today: none is signed) it is byte-identical too: the accessors
  return nothing, so there is nothing to add. Both are pinned by tests, and the request bytes were
  also compared by hash with the code before this change (26 requests, two clinics).
- **Which card.** The clinic's language and country give the market (`tr`/TR, `en-US`/US,
  `en-GB`/GB, `de`/DE+AT, `es`/ES, `fr`/FR+BE+LU, `pl`/PL, `ja`/JP, `ar` anywhere). A language
  outside its home market gets no card (EU and NHS facts must not reach Switzerland or Mexico).
  The topic's treatment families (`families.ts`) give the candidate cards through
  `scriptCardsForService`; the topic's words pick one (stems weighted by how few candidates share
  them). A tie or no overlap means no card: the video is written as before, because the wrong card
  would hold correct figures to the wrong facts.
- **Where the card goes.** Always in the user turn, never a system prompt, so the cached system
  prompts stay byte-stable: the strategist's weekly brief (each signed card for the clinic's
  services, with this market's patient questions and fact statements); the writer's per-video
  brief (`scriptBriefParts` video part, not the cached clinic part); the narrator's brief (for
  checking only: it still says only what is on screen); the clinical reviewer's request, for the
  script and the caption, as its reference. The card text is the market's statements, figures as
  ranges, the hedge per certainty, "use the range" where sources differ, the study-figure framing,
  this market's patient questions, warning signs and the doNotSay reasons. No `evidenceNote`, no
  source ids, no conflict text. TR gets no outcome figures (`scriptCard` drops them).
- **Gate A, figures against the card** (deterministic, free). A figure passes when `checkNumbers`
  accepts it against at least one fact of the card in that market.
  - Narration: a sentence with a figure no fact gives goes back to the narrator's fix pass once
    (one extra narrator call, only on that failure, like `lessHedged`). If the figure is still
    there, every such sentence is **dropped** from the narration and the drop is logged. The voice
    never says an unverified number; the rest of the narration still goes through every check and
    both reviewers, and a narration cut too short is sent back by `narrationProblems` as usual.
  - Screen lines (hook included) and the caption: a figure no fact gives is a fix for the writer,
    sent back before any reviewer is paid, like every `scriptProblems` finding. After three drafts
    the topic is rejected and a spare takes its place, so an unverified number on screen or in the
    caption never ships either.
- **Cost.** No new model call on the happy path (the call sequence and models are pinned equal to
  the flag-off pipeline). The card adds about 1.5-2.5k characters to four user turns of a video
  (writer, narrator, two accuracy reviews: about 2.5k input tokens, about $0.005 a video at Sonnet
  5.5 input prices, more when a draft is rewritten) and about
  20k characters (about 5-6k tokens, about $0.012 a week) to the weekly strategist brief for an
  eight-service clinic.
  The shoot card's own accuracy review does not get the card yet (`shoot-card.ts` is left for
  PR #324).
- **Unsigned cards.** Never in production by default. `DENTVID_FACTS_UNREVIEWED=1` together with
  `DENTVID_FACTS=1` lets unsigned cards feed scripts, and logs a warning every time a card is read
  that way; it is for a supervised eval only. Tests use `allowUnreviewedFactCardsForTests`, which
  throws outside vitest.
- **Other languages.** `checkNumbers` reads number words only in English and Turkish. For every
  other language Gate A finds the figures with `number-mentions.ts` (number words, kanji, Arabic
  duals, each with its unit) and hands each one to `checkNumbers` written out in English ("3
  weeks", "age 7"), so `checkNumbers` stays the one range check. number-mentions over-reads on
  purpose ("ein Tag" is 1 day), so in those languages a sentence is sent back or dropped more often
  than in English or Turkish.
- **Known limits.** A figure with no unit is compared by value with every range. A range that starts at 0 accepts any shorter
  duration ("0-1 week" accepts "half an hour"). The prompts still carry the general aftercare
  reference and the TR warning-sign examples with timeframes ("İki haftada azalmazsa…"); with a card,
  a timeframe the card does not give is sent back or dropped, so a warning sign may lose its
  number (its trigger verb stays). None of this has run against the real model yet: the paid eval
  decides whether the flag is turned on.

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
