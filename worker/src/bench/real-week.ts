/**
 * Real-week bench: one DentVideo week for a test clinic, made the way
 * jobs.ts makeWeek makes it (strategist → script → narration → render →
 * post kit), without a database, with hard caps on both paid providers.
 * Ported from the local script of the paid test week of 2026-12-03.
 *
 *   cd worker && npx tsx src/bench/real-week.ts --out DIR
 *        [--profile clinic.json] [--logo FILE] [--ledger FILE] [--max-usd 1.5]
 *        [--tts-chars 5000] [--count 5] [--today 2026-12-03T15:00:00Z] [--week-of 2026-12-07]
 *        [--label run]
 *
 * Spends money: run it only for a spend the owner approved. Keys come from
 * the environment (ANTHROPIC_API_KEY, ELEVENLABS_API_KEY, PEXELS_API_KEY)
 * through the production clients; this script never reads or prints them.
 *
 * --ledger is a JSON file that keeps the running total of every bench run
 *   (quality-week.ts shares the format); no Claude call is made once ledger
 *   total + this run reaches --max-usd.
 * --tts-chars caps the narration characters sent to ElevenLabs in this run:
 *   it is checked before every narration, from the script's own text, so a
 *   video that would cross the cap is never voiced.
 * --profile is a clinic profile as JSON (profile.ts schema); the default is
 *   REAL_WEEK_CLINIC, a fictional US practice.
 * --logo runs a raw upload through the production logo pipeline and brands
 *   the week with it.
 *
 * Writes <out>/vN.mp4 and vN.json ({ topic, plan, copy, postKit, subtitles,
 * package }) for every ready video, <out>/week.json (the clinic, the spend,
 * and for every package the status and findings the clinic's library would
 * get from rowFromPackage), and with --logo <out>/logo-report.json and
 * <out>/logo-ready.png.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { textClient } from "../lib/text-llm.js";
import { clinicProfileSchema, type ClinicProfile } from "../dental/profile.js";
import { produceWeek, type VideoPackage } from "../dental/week.js";
import { meterClient, spendCap, usageCost, SpendCapError, type Usage } from "../dental/eval.js";
import { patientSearches } from "../dental/questions.js";
import { prepareNarration } from "../dental/narration-audio.js";
import { clinicVoice } from "../dental/voice.js";
import { ttsChars } from "../dental/elevenlabs.js";
import { renderPlan } from "../remotion/render-plan.js";
import { readyLogo, brandFromLogo, logoStyleOf } from "../dental/logo.js";
import { narrationSubtitles } from "../dentvid/jobs.js";
import { buildPostKit } from "../dentvid/post-kit.js";
import { rowFromPackage } from "../dentvid/rows.js";
import { readLedger, addToLedger } from "./quality-week.js";
import type { LogoStyle } from "../remotion/logo-style.js";
import type { Subtitles } from "../dental/subtitles.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

/** The default test clinic: fictional, US, English, informal, male narrator. */
export const REAL_WEEK_CLINIC: { key: string; profile: ClinicProfile } = {
  key: "us-test",
  profile: clinicProfileSchema.parse({
    name: "Maple Grove Dental",
    city: "Columbus",
    country: "US",
    language: "en",
    tone: "warm",
    address: "informal",
    services: ["Cleanings", "Fillings", "Crowns", "Dental implants", "Teeth whitening", "Kids dentistry"],
    narratorVoice: "male",
  }),
};

export type RealWeekArgs = {
  out: string;
  profileFile?: string;
  logo?: string;
  ledger: string;
  maxUsd: number;
  ttsChars: number;
  count: number;
  today: Date;
  weekOf: string;
  label: string;
};

/** The command line, with the defaults above. Throws on a cap that is not a positive number. */
export function parseArgs(argv: readonly string[]): RealWeekArgs {
  const arg = (name: string) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const out = path.resolve(arg("out") ?? "real-week");
  const positive = (name: string, fallback: number) => {
    const v = Number(arg(name) ?? fallback);
    if (!Number.isFinite(v) || v <= 0) throw new Error(`--${name} must be a positive number`);
    return v;
  };
  const today = new Date(arg("today") ?? "2026-12-03T15:00:00Z");
  if (Number.isNaN(today.getTime())) throw new Error("--today must be a date");
  const weekOf = arg("week-of") ?? "2026-12-07";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekOf)) throw new Error("--week-of must be YYYY-MM-DD");
  return {
    out,
    profileFile: arg("profile"),
    logo: arg("logo"),
    ledger: path.resolve(arg("ledger") ?? path.join(out, "..", "ledger.json")),
    maxUsd: positive("max-usd", 1.5),
    ttsChars: Math.floor(positive("tts-chars", 5000)),
    count: Math.floor(positive("count", 5)),
    today,
    weekOf,
    label: arg("label") ?? "run",
  };
}

/** Claude budget left for this run; refuses to start with five cents or less. */
export function claudeRoom(ledgerTotalUsd: number, maxUsd: number): number {
  const room = maxUsd - ledgerTotalUsd;
  if (room <= 0.05) throw new Error(`ledger already at $${ledgerTotalUsd} of $${maxUsd} — not starting`);
  return room;
}

/** Characters ElevenLabs is sent for a plan: the narration text and any per-scene narration. */
export function planTtsChars(plan: Pick<ScenePlan, "scenes" | "voiceover">): number {
  const scenes = plan.scenes as unknown as { narration?: string }[];
  return ttsChars(plan.voiceover?.text ?? "") + scenes.reduce((s, sc) => s + ttsChars(sc.narration ?? ""), 0);
}

export class TtsCapError extends Error {}

/** The narration budget: `check` before every narration (throws, nothing is voiced), `add` after it. */
export function ttsBudget(cap: number) {
  let used = 0;
  return {
    get used() {
      return used;
    },
    check(chars: number, title: string) {
      if (used + chars > cap) throw new TtsCapError(`TTS cap: ${used} + ${chars} > ${cap} characters — not voicing "${title}"`);
    },
    add(chars: number) {
      used += chars;
    },
  };
}

/** A package as week.json lists it: the status and findings the clinic's library would show (rows.ts). */
export function weekEntry(pkg: VideoPackage, file?: string): Record<string, unknown> {
  const row = rowFromPackage(pkg, { clinicId: "bench", ownerId: "bench" }, file ? { videoPath: file } : undefined);
  return {
    ...(file ? { file } : {}),
    status: row.status,
    findings: row.findings ?? [],
    ...(row.error ? { error: row.error } : {}),
    topic: pkg.topic.title,
    service: pkg.topic.service,
    ...(pkg.status === "rejected" ? { stage: pkg.stage, reasons: pkg.reasons } : {}),
  };
}

async function main() {
  const a = parseArgs(process.argv);
  const profile: ClinicProfile = a.profileFile
    ? clinicProfileSchema.parse(JSON.parse(await fs.readFile(a.profileFile, "utf8")))
    : clinicProfileSchema.parse(REAL_WEEK_CLINIC.profile);
  const spent = (await readLedger(a.ledger)).totalUsd;
  const room = claudeRoom(spent, a.maxUsd);
  console.log(`ledger: $${spent} spent, this run may use up to $${room.toFixed(2)}; narration cap ${a.ttsChars} characters`);

  await fs.mkdir(a.out, { recursive: true });
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "real-week-"));

  // The logo, through the production pipeline: a raw upload (no browser cleaning, no stored quality).
  let logoPath: string | undefined;
  let logoStyle: LogoStyle | undefined;
  if (a.logo) {
    const ready = await readyLogo(new Uint8Array(await fs.readFile(a.logo)), workDir, undefined, {});
    const report = ready.ok
      ? { ok: true, analysis: ready.analysis, style: ready.style ?? null, quality: ready.quality ?? null, marked: ready.marked ?? null }
      : { ok: false, reason: ready.reason, detail: ready.detail };
    if (ready.ok) {
      logoPath = ready.file;
      const brand = brandFromLogo(profile.brandColor, ready.analysis);
      if (brand.brandColor) profile.brandColor = brand.brandColor;
      if (brand.brandAccent) profile.brandAccent = brand.brandAccent;
      logoStyle = ready.style ?? logoStyleOf(ready.analysis);
      await fs.copyFile(ready.file, path.join(a.out, "logo-ready.png"));
    }
    await fs.writeFile(path.join(a.out, "logo-report.json"), JSON.stringify(report, null, 2));
  }

  const usage: Usage = {};
  const cap = spendCap(room, usage);
  const client = meterClient(textClient({ fetch: globalThis.fetch }), usage, (m) => cap.check(m));
  const tts = ttsBudget(a.ttsChars);
  const subtitles = new Map<string, Subtitles>();
  let pkgs: VideoPackage[] = [];
  try {
    pkgs = await produceWeek(
      {
        client,
        log: (msg, extra) => console.log(`week: ${msg}`, extra ? JSON.stringify(extra).slice(0, 400) : ""),
        searches: (p) => patientSearches(p.services, p.language, p.country),
        render: async (plan, topic) => {
          const chars = planTtsChars(plan);
          tts.check(chars, topic.title);
          const dir = await fs.mkdtemp(path.join(workDir, "v-"));
          const voice = await prepareNarration(plan, dir, profile.language, {
            ...clinicVoice(profile, process.env),
            tries: 1,
            onMasterError: (e) => console.warn("mastering failed, plain voice used:", e.message),
          });
          tts.add(voice.ttsChars ?? chars);
          if (!voice.voiceoverPath) throw new Error("no narration text");
          const res = await renderPlan({
            plan: voice.plan,
            voiceoverSrc: voice.voiceoverPath,
            workDir: dir,
            outputPath: path.join(dir, "video.mp4"),
            pexelsApiKey: process.env.PEXELS_API_KEY,
            concurrency: Number(process.env.REMOTION_CONCURRENCY ?? 2),
            logoSrc: logoPath,
            logoStyle,
          });
          const subs = narrationSubtitles(voice, profile.language);
          if (subs) subtitles.set(res.outputPath, subs);
          return res.outputPath;
        },
      },
      profile,
      { count: a.count, history: [], today: a.today, weekOf: a.weekOf, clinicId: `bench-${REAL_WEEK_CLINIC.key}` },
    );
  } catch (e) {
    if (!(e instanceof SpendCapError)) throw e;
    console.error("Claude spend cap reached:", e.message);
  } finally {
    const usd = usageCost(usage) ?? 0;
    const ledger = await addToLedger(a.ledger, `real-week ${a.label} (${profile.country}, ${profile.language})`, usd, usage);
    console.log(`this run: $${usd.toFixed(4)} · ledger total: $${ledger.totalUsd} · narration ${tts.used} characters`);
  }

  const videos: Record<string, unknown>[] = [];
  let n = 0;
  for (const [index, p] of pkgs.entries()) {
    if (p.status !== "ready" || !p.videoPath) {
      videos.push(weekEntry(p));
      continue;
    }
    const base = `v${++n}`;
    await fs.copyFile(p.videoPath, path.join(a.out, `${base}.mp4`));
    const postKit = buildPostKit(p.copy, profile, { title: p.topic.title, slot: { index, week: a.weekOf } });
    await fs.writeFile(
      path.join(a.out, `${base}.json`),
      JSON.stringify({ topic: p.topic, plan: p.plan, copy: p.copy, postKit, subtitles: subtitles.get(p.videoPath) ?? null, package: { ...p, videoPath: undefined } }, null, 2),
    );
    // F44: the status the clinic would see (rowFromPackage), not the package's own "ready".
    videos.push(weekEntry(p, `${base}.mp4`));
  }
  await fs.writeFile(
    path.join(a.out, "week.json"),
    JSON.stringify({ label: a.label, profile, claude: { usage, usd: usageCost(usage) }, ttsChars: tts.used, videos }, null, 2),
  );
  console.log(JSON.stringify({ made: n, of: pkgs.length, statuses: videos.map((v) => v.status) }));
}

if (process.argv[1] && /real-week\.(ts|js)$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
