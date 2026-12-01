#!/usr/bin/env tsx
/**
 * Offline eval of ClipForge's moment selection (steps/clip-eval.ts).
 *
 *   npx tsx src/cli/clip-eval.ts              naive windows + heuristic: free, no network
 *   npx tsx src/cli/clip-eval.ts --live       also Claude (needs ANTHROPIC_API_KEY; paid)
 *   --runs N                                  repeat the Claude run N times (default 1)
 *   --model claude-haiku-5-5                  selection model for the live run
 *   --max-usd 5                               hard cap on real spend for this run (default 5)
 *
 * The live run goes through the same spend guard as production
 * (clip-spend.ts), with an in-memory store whose daily cap is --max-usd: no
 * call is made once the estimates would pass it.
 */
import { MemoryGuardStore } from "../dentvid/spend-guard.js";
import { heuristicMoments } from "../steps/moment-rules.js";
import { buildSentenceSegments } from "../steps/score.js";
import { selectMoments } from "../steps/select-moments.js";
import { loadFixtures, naiveWindows, scoreFixture, summarize, timeFixture, type FixtureScore } from "../steps/clip-eval.js";

const MIN = 25;
const MAX = 70;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const live = process.argv.includes("--live");
  const runs = Math.max(1, Number(arg("--runs") ?? 1));
  const maxUsd = Math.min(5, Number(arg("--max-usd") ?? 5));
  const fixtures = loadFixtures().map(timeFixture);
  const report: Record<string, ReturnType<typeof summarize> & { perFixture: FixtureScore[]; spentUsd?: number }> = {};

  const naive = fixtures.map((tf) => scoreFixture(tf, naiveWindows(tf.transcript, tf.fixture.gold.length)));
  report.naive = { ...summarize(naive), perFixture: naive };

  const heur = fixtures.map((tf) =>
    scoreFixture(
      tf,
      heuristicMoments({
        segments: buildSentenceSegments(tf.transcript, MAX),
        words: tf.transcript.words,
        niche: tf.fixture.niche,
        maxClips: tf.fixture.gold.length,
        minSec: MIN,
        maxSec: MAX,
      }),
    ),
  );
  report.heuristic = { ...summarize(heur), perFixture: heur };

  if (live) {
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error("--live needs ANTHROPIC_API_KEY; skipping the Claude run");
    } else {
      const env = {
        ...process.env,
        LLM_PROVIDER: "anthropic",
        CLIPFORGE_LLM_DAILY_USD: String(maxUsd),
        CLIPFORGE_USER_DAILY_USD: String(maxUsd),
        ...(arg("--model") ? { CLIPFORGE_SELECT_MODEL: arg("--model") } : {}),
      };
      const store = new MemoryGuardStore();
      let spent = 0;
      const scores: FixtureScore[] = [];
      for (let r = 0; r < runs; r++) {
        for (const tf of fixtures) {
          const res = await selectMoments({
            transcript: tf.transcript,
            niche: tf.fixture.niche,
            maxClips: tf.fixture.gold.length,
            minSec: MIN,
            maxSec: MAX,
            userId: "eval",
            env,
            store,
          });
          spent += res.spentUsd ?? 0;
          if (res.source !== "claude") console.error(`${tf.fixture.name}: fell back (${res.fallbackReason})`);
          const s = scoreFixture(tf, res.moments);
          scores.push(s);
          console.error(`${tf.fixture.name} run ${r + 1}: score ${s.score}, $${(res.spentUsd ?? 0).toFixed(4)} (est $${res.estimateUsd})`);
          for (const m of res.moments) console.error(`   ${m.start.toFixed(1)}-${m.end.toFixed(1)} ${m.score} "${m.hook}" [${m.keywords?.join(", ")}]`);
        }
      }
      report.claude = { ...summarize(scores), perFixture: scores, spentUsd: Math.round(spent * 10000) / 10000 };
    }
  }

  for (const [k, v] of Object.entries(report)) {
    const { perFixture, ...sum } = v;
    console.log(k.padEnd(10), JSON.stringify(sum), perFixture.map((p) => `${p.name}:${p.score}`).join(" "));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
