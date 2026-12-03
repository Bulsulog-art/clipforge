/**
 * LOCAL ONLY (not committed): one real DentVideo week for an internal test clinic, made the way
 * jobs.ts makeWeek makes it, without a database. Owner-approved paid run (2026-12-03).
 *
 *   ../../scratchpad/qweek/env-run.sh npx tsx src/bench/_qweek.local.ts --out DIR --logo FILE
 *
 * Caps: Claude $1.50 (meterClient + spendCap), ElevenLabs 5,000 characters (checked before every
 * narration from the script's own text, and after from the provider's count).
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
import { renderPlan } from "../remotion/render-plan.js";
import { readyLogo, brandFromLogo, logoStyleOf } from "../dental/logo.js";
import { narrationSubtitles } from "../dentvid/jobs.js";
import { buildPostKit } from "../dentvid/post-kit.js";
import type { LogoStyle } from "../remotion/logo-style.js";
import type { Subtitles } from "../dental/subtitles.js";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const CLAUDE_CAP_USD = 1.5;
const TTS_CAP_CHARS = 5000;

async function main() {
  const out = path.resolve(arg("out") ?? "qweek-out");
  const logoFile = arg("logo");
  await fs.mkdir(out, { recursive: true });
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "qweek-"));

  const profile: ClinicProfile = clinicProfileSchema.parse({
    name: "Maple Grove Dental",
    city: "Columbus",
    country: "US",
    language: "en",
    tone: "warm",
    address: "informal",
    services: ["Cleanings", "Fillings", "Crowns", "Dental implants", "Teeth whitening", "Kids dentistry"],
    narratorVoice: "male",
  });

  // The logo, through the production pipeline: a raw upload (no browser cleaning, no stored quality).
  let logoPath: string | undefined;
  let logoStyle: LogoStyle | undefined;
  let logoReport: unknown = null;
  if (logoFile) {
    const bytes = new Uint8Array(await fs.readFile(logoFile));
    const ready = await readyLogo(bytes, workDir, undefined, {});
    logoReport = ready.ok
      ? { ok: true, file: ready.file, analysis: ready.analysis, style: ready.style ?? null, quality: ready.quality ?? null, marked: ready.marked ?? null }
      : { ok: false, reason: ready.reason, detail: ready.detail };
    if (ready.ok) {
      logoPath = ready.file;
      const brand = brandFromLogo(profile.brandColor, ready.analysis);
      if (brand.brandColor) profile.brandColor = brand.brandColor;
      if (brand.brandAccent) profile.brandAccent = brand.brandAccent;
      logoStyle = ready.style ?? logoStyleOf(ready.analysis);
      await fs.copyFile(ready.file, path.join(out, `logo-ready${path.extname(ready.file) || ".png"}`));
    }
    await fs.writeFile(path.join(out, "logo-report.json"), JSON.stringify(logoReport, null, 2));
    console.log("logo:", JSON.stringify({ ok: (logoReport as { ok: boolean }).ok, brandColor: profile.brandColor, brandAccent: profile.brandAccent }));
  }

  const usage: Usage = {};
  const cap = spendCap(CLAUDE_CAP_USD, usage);
  const client = meterClient(textClient({ fetch: globalThis.fetch }), usage, (m) => cap.check(m));
  let ttsChars = 0;
  const subtitles = new Map<string, Subtitles>();
  const narrations: Record<string, unknown>[] = [];

  let pkgs: VideoPackage[] = [];
  try {
    pkgs = await produceWeek(
      {
        client,
        log: (msg, extra) => console.log(`week: ${msg}`, extra ? JSON.stringify(extra).slice(0, 400) : ""),
        searches: (p) => patientSearches(p.services, p.language, p.country),
        render: async (plan, topic) => {
          const planChars = JSON.stringify((plan as { voiceover?: unknown }).voiceover ?? "").length + (plan.scenes ?? []).reduce((s: number, sc: { narration?: string }) => s + (sc.narration?.length ?? 0), 0);
          if (ttsChars + planChars > TTS_CAP_CHARS) throw new Error(`TTS cap: ${ttsChars} + ~${planChars} > ${TTS_CAP_CHARS} characters — not voicing "${topic.title}"`);
          const dir = await fs.mkdtemp(path.join(workDir, "v-"));
          const voice = await prepareNarration(plan, dir, profile.language, {
            ...clinicVoice(profile, process.env),
            tries: 1,
            onMasterError: (e) => console.warn("mastering failed, plain voice used:", e.message),
          });
          ttsChars += voice.ttsChars ?? planChars;
          narrations.push({ topic: topic.title, ttsChars: voice.ttsChars, voiceModel: (voice as { voiceModel?: string }).voiceModel, provider: (voice as { ttsProvider?: string }).ttsProvider });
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
      { count: 5, history: [], today: new Date("2026-12-03T15:00:00Z"), weekOf: "2026-12-07", clinicId: "qweek-maple-grove-test" },
    );
  } catch (e) {
    if (!(e instanceof SpendCapError)) throw e;
    console.error("Claude spend cap reached:", e.message);
  }

  const index: Record<string, unknown>[] = [];
  let n = 0;
  for (const p of pkgs) {
    if (p.status !== "ready" || !p.videoPath) {
      index.push({ status: p.status, topic: p.topic?.title, stage: (p as { stage?: string }).stage, reasons: (p as { reasons?: unknown }).reasons, error: (p as { error?: string }).error });
      continue;
    }
    n++;
    const base = `v${n}`;
    await fs.copyFile(p.videoPath, path.join(out, `${base}.mp4`));
    const copy = (p as { copy?: { caption: string; hashtags: string[] } }).copy;
    const kit = copy ? buildPostKit(copy, profile) : null;
    const subs = subtitles.get(p.videoPath) ?? null;
    await fs.writeFile(path.join(out, `${base}.json`), JSON.stringify({ topic: p.topic, plan: (p as { plan?: unknown }).plan, copy, postKit: kit, subtitles: subs, package: { ...p, videoPath: undefined } }, null, 2));
    index.push({ file: `${base}.mp4`, status: p.status, topic: p.topic.title, service: (p.topic as { service?: string }).service });
  }
  const usd = usageCost(usage);
  const summary = { profile, logo: logoReport, claude: { usage, usd }, ttsCharsEstimated: ttsChars, narrations, videos: index };
  await fs.writeFile(path.join(out, "week.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ready: n, of: pkgs.length, claudeUsd: usd, ttsChars }, null, 0));
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
