# Clinical fact library (v1)

Code: `worker/src/dental/facts/` (types, `sources.ts`, `cards/*.ts`, `index.ts`, `facts.test.ts`).

## What it is

48 cards, one per topic a clinic's weekly videos can be about (implant healing, whitening
sensitivity, a knocked-out tooth...). Each card holds:

- **facts**: one claim per statement, in plain words, with numbers as ranges and units;
- **certainty** per fact (`established`, `usually`, `sometimes`, `uncertain`), which decides the
  hedge (`hedgeFor(certainty, market)`): established facts are said plainly, `usually` gets one
  frequency word, `sometimes` says it happens to some people, `uncertain` says the evidence is
  unclear or is left out;
- **conflict** where sources disagree, quoting both, so a script uses the range and never one end;
- **patient questions** per market (TR, EN-US, EN-GB, DE, ES, FR, PL, JA, AR);
- **warning signs** with urgency (emergency, same-day, soon);
- **doNotSay** patterns, each with an example the pattern is proven to catch;
- **useful angles** (what patients miss and a video can teach);
- **sources**: every fact cites at least one source in `sources.ts` with full citation, URL or DOI,
  and a `supports` line saying what the source itself says. Each source was opened and read on
  2026-12-04; papers were read as their PubMed abstract only.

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
8. Patient questions in your language read like real patients.
9. Useful angles flagged "reviewer to confirm" are confirmed or deleted.
10. Sign: fill `reviewedBy` and update `lastChecked`.

## Weak or conflicting evidence (v1)

- Implant healing time: 3-8 months (Cochrane background) vs about 4 months (Oral Health Foundation)
  vs "up to several months" (ADA). "3-6 months" is not stated by any source read.
- Waiting to brush after acid: 60 minutes (ADA) vs at least 30 minutes (Healthdirect).
- Root canal soreness: 3-5 days (AAE) vs "a couple of weeks" (NHS); visits 1-2 (ADA/AAE) vs 2+ (NHS).
- Root canal "success": tooth survival 86-93% vs strict healing 68-85% measure different things.
- Adult toothpaste: 1000-1500 ppm (WHO) vs 1350-1500 ppm (UK).
- Child brushing supervision: until 7 (NHS) vs 5-6 (ADA).
- Knocked-out tooth: replant within 15 minutes (IADT) vs reach a dentist within 30 minutes (AAE).
- Whitening duration: "around" / "up to" 3 years; marked uncertain.
- Low certainty: interdental cleaning trials, powered vs manual brushes (modest), retainer type,
  removing symptom-free wisdom teeth (insufficient evidence), bruxism prevalence (varies by method).
- No source found for: whitening sensitivity duration, gum bleeding settling time, gum tenderness
  after a cleaning, filling lifespans, dry socket incidence and onset day. None of these is stated.
- Blocked sources (not cited): NICE recall guidance, ACOG, full IADT guideline text, SBU.

## Tests

`facts.test.ts` checks the schema (zod), unique ids, every fact and warning sign citing a known
source, every source being complete and used, range ends written in their statements, doNotSay
examples caught by their own patterns, no card saying what any card forbids, and that no card text
trips `scanHardRules`, `FEAR_RULE`, `scanKnownMistakes` or `scanWorkerKnownMistakes` (US and GB).
