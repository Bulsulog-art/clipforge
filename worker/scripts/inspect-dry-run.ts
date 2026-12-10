/**
 * Free dry run of the video inspector, end to end, on local files:
 *
 *   cd worker && npx tsx scripts/inspect-dry-run.ts
 *
 * Real: the files (made by ffmpeg), the evidence gathering (frames, luma,
 * silences, loudness), the request that would go to Claude, the report
 * parser, the repair loop, the gate, the spend metering and the owner alert.
 * Mocked: the model's replies, the transcript and the repair's re-render
 * (another ffmpeg file). No network, no API key, nothing paid.
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { MemoryOpsStore, type OwnerAlert } from "../src/dentvid/ops-alert.js";
import { gatherEvidence } from "../src/dentvid/inspect/evidence.js";
import { cfgOf, fakeApi, finding, NARRATION, plan, readyPackage, reportJson } from "../src/dentvid/inspect/fixtures.js";
import { VideoGate } from "../src/dentvid/inspect/gate.js";
import { inspectSpendSince, recordInspectSpend } from "../src/dentvid/inspect/spend.js";
import type { Heard } from "../src/dentvid/inspect/audio.js";

const run = promisify(execFile);
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "inspect-dry-run-"));

/** A 16 s portrait file with a tone from 0.3 s to 15.2 s, normalised to -14 LUFS like a real render. */
async function video(name: string, color: string): Promise<string> {
  const out = path.join(dir, name);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${color}:s=540x960:r=10:d=16`, "-f", "lavfi", "-i", "sine=frequency=220:duration=14.9", "-af", "adelay=300:all=1,apad=whole_dur=16,loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-t", "16", out]);
  return out;
}

const said = (text: string): Heard => ({ language: "en", text, words: [] });
const store = new MemoryOpsStore();

async function scenario(name: string, o: { first: string; firstColor: string; replies: Parameters<typeof fakeApi>[0]; transcripts: string[]; env?: Record<string, string> }) {
  console.log(`\n=== ${name} ===`);
  const { api, calls } = fakeApi(o.replies);
  const alerts: OwnerAlert[] = [];
  let heardN = 0;
  let n = 0;
  const gate = new VideoGate({
    cfg: cfgOf(o.env),
    api: () => api,
    clinic: { id: "dry-run-clinic", name: "Northside Dental", country: "GB" },
    week: "2026-12-14",
    ctx: { clinicName: "Northside Dental", country: "GB", language: "en", hasLogo: false },
    evidence: (s, ctx, cfg, work) => gatherEvidence(s, ctx, cfg, work, { transcribe: async () => said(o.transcripts[Math.min(heardN++, o.transcripts.length - 1)]) }),
    record: (usd, info) => recordInspectSpend(store, { usd, clinic: "dry-run-clinic", ...info }),
    alert: async (_key, a) => void alerts.push(a),
    log: (msg, extra) => console.log(`  log: ${msg}`, JSON.stringify(extra)),
  });
  const p = plan({ backgrounds: ["library/gums-1.jpg"] } as never);
  const out = await gate.check({
    topic: { title: name, service: "periodontal care" },
    plan: p,
    voice: { voiceoverPath: path.join(dir, "voice.mp3"), voiceSeconds: 15.2, pauses: [] },
    rendered: { videoPath: await video(o.first, o.firstColor) },
    workDir: dir,
    render: async () => ({ videoPath: await video(`fix${++n}-${o.first}`, "0xF4EFE6") }),
    revoice: async (pl) => ({ voice: { voiceoverPath: path.join(dir, "voice-rv1.mp3"), voiceSeconds: 15.2, pauses: [] }, plan: pl, usd: 0.12 }),
    otherPhotos: () => ["library/gums-2.jpg"],
  });
  const [pkg] = await gate.settle([readyPackage(out.rendered.videoPath, p, name)], async () => {
    throw new Error("the dry run has no writer");
  });
  const req = calls[0] as { model: string; output_config: unknown; messages: { content: { type: string }[] }[] } | undefined;
  if (req) console.log(`  request: model ${req.model}, ${JSON.stringify(req.output_config)}, ${req.messages[0].content.filter((b) => b.type === "image").length} frames`);
  console.log(`  model calls: ${calls.length}; repairs: ${out.repairs.join(", ") || "none"}; spent on this video: $${out.budget.usd.toFixed(3)}`);
  for (const f of out.findings) console.log(`  finding [${f.source}] ${f.category}/${f.severity} -> ${f.fix.action}: ${f.problem}`);
  console.log(`  RESULT: ${pkg.status === "ready" ? `DELIVERED (${path.basename(pkg.videoPath!)})` : `HELD, not delivered: ${pkg.status === "rejected" ? pkg.error : ""}`}`);
  for (const a of alerts) console.log(`  owner alert: ${a.titleEn} | ${a.what[0]}`);
}

await scenario("1 clean video", { first: "clean.mp4", firstColor: "0xF4EFE6", replies: [(n: number) => reportJson(n)], transcripts: [NARRATION] });
await scenario("2 fixable picture (dark frames, wrong photo)", {
  first: "dark.mp4",
  firstColor: "black",
  replies: [(n: number) => reportJson(n, [finding("repick_photo", "Every frame is black behind the cards; the text cannot be read against it", { category: "frames", scene: 0, atSec: 1 })]), (n: number) => reportJson(n)],
  transcripts: [NARRATION],
});
await scenario("3 wrong narration (a sentence missing), made again once", {
  first: "voice.mp4",
  firstColor: "0xF4EFE6",
  replies: [(n: number) => reportJson(n)],
  transcripts: [NARRATION.replace("Brush gently twice a day and clean between your teeth. ", ""), NARRATION],
});
await scenario("4 unfixable (a finding with no automatic fix)", { first: "logo.mp4", firstColor: "0xF4EFE6", replies: [(n: number) => reportJson(n, [finding("none", "A stock watermark is visible in the corner of frames 3 to 7", { category: "imagery", severity: "blocker" })])], transcripts: [NARRATION] });
await scenario("5 Claude unavailable", { first: "down.mp4", firstColor: "0xF4EFE6", replies: [new Error("529 overloaded")], transcripts: [NARRATION] });
await scenario("6 malformed model output", { first: "malformed.mp4", firstColor: "0xF4EFE6", replies: ["Looks great to me!"], transcripts: [NARRATION] });
await scenario("7 spend cap", { first: "cap.mp4", firstColor: "black", replies: [(n: number) => reportJson(n, [finding("repick_photo", "Black frames", { category: "frames" })])], transcripts: [NARRATION], env: { DENTVID_INSPECT_USD_CAP: "0.15" } });

console.log("\ncost monitor would read:", JSON.stringify(await inspectSpendSince(store, Date.now() - 3_600_000)));
await fs.rm(dir, { recursive: true, force: true });
