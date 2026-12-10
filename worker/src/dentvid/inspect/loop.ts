import type { Silence } from "../../dental/audio-master.js";
import type { ScenePlan } from "../../remotion/scene-plan.js";
import { clipIds, withoutClipIds, type FootageFields } from "../../remotion/stock.js";
import { fitPlanToVoice, snapScenesToPauses } from "../../remotion/voiceover.js";
import type { InspectConfig } from "./config.js";
import { NEXT_INSPECTION_USD, REVOICE_USD } from "./cost.js";
import type { Subject } from "./evidence.js";
import type { Inspection } from "./inspector.js";
import { isBlocking, type Action, type Finding } from "./schema.js";

/**
 * Inspect, repair, inspect again: the loop around one rendered video.
 *
 *   inspect ─ clean ──────────────────────────────→ clean
 *      │
 *      ├─ a finding nothing automatic can fix ────→ held
 *      ├─ a text finding ─────────────────────────→ needs_rewrite (the caller sends it through
 *      │                                             the writer and reviewers, then comes back)
 *      └─ fixable here: other photos / another clip / cards re-timed / narration made again
 *         (paid, once) / rendered again ─ render ─→ inspect again
 *
 * Bounded three ways, all in `Budget`, which the caller keeps per video so a
 * rewrite and the rounds after it share it: at most cfg.maxRounds repair
 * rounds (never more than 2), at most one re-voice, and a hard spend cap
 * checked before every paid step. Whatever is not clean when a bound is
 * reached is held; "could not inspect" is held too.
 */

export type Voice = { voiceoverPath?: string; voiceSeconds?: number; pauses?: Silence[] };
export type Rendered = { videoPath: string; loudness?: { I: number; TP: number }; shownClips?: number[] };
export type Budget = { usd: number; rounds: number; revoices: number; rerenders: number; inspections: number };
export const newBudget = (): Budget => ({ usd: 0, rounds: 0, revoices: 0, rerenders: 0, inspections: 0 });

export type LoopDeps = {
  cfg: InspectConfig;
  inspect(subject: Subject): Promise<Inspection>;
  render(plan: ScenePlan, voice: Voice): Promise<Rendered>;
  /** Make the narration again for this plan (paid). Returns the plan fitted to the new voice and what it cost. */
  revoice?(plan: ScenePlan): Promise<{ voice: Voice; plan: ScenePlan; usd: number }>;
  /** Other library photos for this plan (dentvid/backgrounds otherBackgrounds); empty when there are none. */
  otherPhotos?(plan: ScenePlan): string[];
  log?: (msg: string, extra?: Record<string, unknown>) => void;
};

export type LoopInput = { plan: ScenePlan; voice: Voice; rendered: Rendered; budget: Budget; /** The scenes' lengths before they were fitted to the voice, for a re-voice. */ originalSeconds?: number[] };

export type Outcome = {
  status: "clean" | "needs_rewrite" | "held";
  plan: ScenePlan;
  voice: Voice;
  rendered: Rendered;
  /** The blocking findings of the last inspection (empty when clean). */
  findings: Finding[];
  /** Notes that did not hold the video. */
  notes: Finding[];
  /** Why it is held, in one internal sentence. */
  reason?: string;
  /** What the writer is asked to change (needs_rewrite). */
  rewriteNote?: string;
  /** What was repaired, in order. */
  repairs: string[];
  budget: Budget;
};

/** The writer's instruction for the text findings, within the change note's 300 characters. */
export function rewriteNote(findings: readonly Finding[]): string {
  const parts = [...new Set(findings.filter((f) => f.fix.action === "rewrite").map((f) => f.fix.instruction.replace(/\s+/g, " ").trim()))];
  let out = "";
  for (const p of parts) {
    const next = out ? `${out} | ${p}` : p;
    if (next.length > 300) break;
    out = next;
  }
  return out || parts[0]?.slice(0, 300) || "";
}

const sameSeconds = (a: ScenePlan, b: ScenePlan) => a.scenes.length === b.scenes.length && a.scenes.every((s, i) => Math.abs(s.seconds - b.scenes[i].seconds) < 0.05);

/** Another clip for the stock scenes: the clips just shown are avoided and none is kept. Null when the plan shows no stock clip. */
export function withOtherClips(plan: ScenePlan, shown: readonly number[]): ScenePlan | null {
  const stock = plan.scenes.some((s) => s.kind === "footage" && s.source.type === "stock");
  const ids = clipIds([...shown]);
  if (!stock || !ids.length) return null;
  const p = plan as ScenePlan & FootageFields;
  const { footageIds: _kept, ...rest } = p;
  return { ...rest, scenes: withoutClipIds(plan.scenes), footageAvoid: clipIds([...(p.footageAvoid ?? []), ...ids], "newest") } as ScenePlan;
}

/** The cards fitted to the narration's pauses again. Null when that changes nothing. */
export function retimed(plan: ScenePlan, voice: Voice): ScenePlan | null {
  if (!voice.voiceSeconds) return null;
  const next = snapScenesToPauses(fitPlanToVoice(plan, voice.voiceSeconds), voice.pauses ?? []);
  return sameSeconds(next, plan) ? null : next;
}

export async function inspectAndRepair(input: LoopInput, deps: LoopDeps): Promise<Outcome> {
  const { cfg, log } = deps;
  const b = input.budget;
  let { plan, voice, rendered } = input;
  const repairs: string[] = [];
  const done = (status: Outcome["status"], findings: Finding[], notes: Finding[], extra: Partial<Outcome> = {}): Outcome => ({ status, plan, voice, rendered, findings, notes, repairs, budget: b, ...extra });
  const held = (reason: string, findings: Finding[] = [], notes: Finding[] = []) => {
    log?.("video held", { reason, rounds: b.rounds, usd: Math.round(b.usd * 1000) / 1000 });
    return done("held", findings, notes, { reason });
  };

  for (;;) {
    // The cap is checked before the money is spent, not after.
    if (b.usd + NEXT_INSPECTION_USD > cfg.usdCap) return held(`spend cap reached before it could be checked ($${b.usd.toFixed(2)} of $${cfg.usdCap.toFixed(2)} spent on this video)`);
    let res: Inspection;
    try {
      res = await deps.inspect({ plan, videoPath: rendered.videoPath, voiceSeconds: voice.voiceSeconds, pauses: voice.pauses, loudness: rendered.loudness });
    } catch (e) {
      return held(`not inspected: ${(e as Error).message.slice(0, 200)}`);
    }
    b.usd += res.usd;
    b.inspections++;
    const blocking = res.findings.filter(isBlocking);
    const notes = res.findings.filter((f) => !isBlocking(f));
    if (res.error) return held(`not inspected: ${res.error}`, blocking, notes);
    if (res.clean && !blocking.length) return done("clean", [], notes);
    // "Not clean" with nothing to act on is still not clean.
    if (!blocking.length) return held("the inspector did not pass the video and named no finding", [], notes);

    const actions = new Set<Action>(blocking.map((f) => f.fix.action));
    const first = blocking[0].problem;
    if (actions.has("none")) return held(`a finding has no automatic fix: ${blocking.find((f) => f.fix.action === "none")!.problem}`, blocking, notes);
    if (b.rounds >= cfg.maxRounds) return held(`still not clean after ${b.rounds} repair round${b.rounds === 1 ? "" : "s"}: ${first}`, blocking, notes);
    // Text goes back through the writer and the reviewers; the new version is rendered and inspected whole.
    if (actions.has("rewrite")) {
      const note = rewriteNote(blocking);
      if (!note) return held(`a text finding came without an instruction: ${first}`, blocking, notes);
      return done("needs_rewrite", blocking, notes, { rewriteNote: note });
    }

    // A repair is only worth making when the result can be checked.
    if (b.usd + NEXT_INSPECTION_USD > cfg.usdCap) return held(`spend cap reached before it could be repaired and checked again ($${b.usd.toFixed(2)} of $${cfg.usdCap.toFixed(2)} spent on this video): ${first}`, blocking, notes);
    b.rounds++;
    let changed = false;
    if (actions.has("revoice")) {
      if (!deps.revoice) return held(`the narration needs to be made again and this path cannot: ${first}`, blocking, notes);
      if (b.revoices >= cfg.maxRevoices) return held(`the narration was already made again once and is still not right: ${first}`, blocking, notes);
      if (b.usd + REVOICE_USD + NEXT_INSPECTION_USD > cfg.usdCap) return held(`spend cap reached before the narration could be made again ($${b.usd.toFixed(2)} of $${cfg.usdCap.toFixed(2)})`, blocking, notes);
      b.revoices++;
      try {
        const base = input.originalSeconds?.length === plan.scenes.length ? ({ ...plan, scenes: plan.scenes.map((s, i) => ({ ...s, seconds: input.originalSeconds![i] })) } as ScenePlan) : plan;
        const v = await deps.revoice(base);
        b.usd += v.usd;
        voice = v.voice;
        plan = v.plan;
      } catch (e) {
        return held(`the narration could not be made again: ${(e as Error).message.slice(0, 200)}`, blocking, notes);
      }
      repairs.push("narration made again");
      changed = true;
    }
    if (actions.has("repick_clip")) {
      const next = withOtherClips(plan, rendered.shownClips ?? []);
      if (next) {
        plan = next;
        repairs.push("other stock clips");
        changed = true;
      } else actions.add("repick_photo"); // no stock clip in this video: the image is a library photo
    }
    if (actions.has("repick_photo")) {
      const photos = deps.otherPhotos?.(plan) ?? [];
      if (!photos.length) return held(`no other photo fits this video: ${blocking.find((f) => f.fix.action === "repick_photo" || f.fix.action === "repick_clip")?.problem ?? first}`, blocking, notes);
      plan = { ...plan, backgrounds: photos } as ScenePlan;
      repairs.push("other photos");
      changed = true;
    }
    if (actions.has("retime")) {
      const next = retimed(plan, voice);
      if (next) {
        plan = next;
        repairs.push("cards re-timed to the voice");
        changed = true;
      } else if (!changed) return held(`re-timing the cards changes nothing: ${blocking.find((f) => f.fix.action === "retime")!.problem}`, blocking, notes);
    }
    if (actions.has("rerender") && !changed) {
      // The same plan once more is worth one try (a render glitch); twice is not.
      if (b.rerenders >= 1) return held(`rendering again did not fix it: ${blocking.find((f) => f.fix.action === "rerender")!.problem}`, blocking, notes);
      b.rerenders++;
      repairs.push("rendered again");
      changed = true;
    }
    if (!changed) return held(`no automatic fix applies: ${first}`, blocking, notes);
    try {
      rendered = await deps.render(plan, voice);
    } catch (e) {
      return held(`the repaired video could not be rendered: ${(e as Error).message.slice(0, 200)}`, blocking, notes);
    }
    log?.("video repaired, inspecting again", { round: b.rounds, repairs });
  }
}
