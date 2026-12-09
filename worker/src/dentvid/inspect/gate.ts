import fs from "node:fs/promises";
import path from "node:path";
import type { VideoPackage } from "../../dental/week.js";
import type { Topic } from "../../dental/strategist.js";
import type { MessagesApi } from "../../lib/claude-chat.js";
import type { ScenePlan } from "../../remotion/scene-plan.js";
import type { ClinicRef, OwnerAlert } from "../ops-alert.js";
import type { InspectConfig } from "./config.js";
import { NEXT_INSPECTION_USD, REWRITE_USD } from "./cost.js";
import { gatherEvidence, type Evidence, type EvidenceContext, type Subject } from "./evidence.js";
import { inspectWithClaude, type Inspection } from "./inspector.js";
import { inspectAndRepair, newBudget, type Budget, type Outcome, type Rendered, type Voice } from "./loop.js";
import type { Finding } from "./schema.js";

/**
 * The gate between a render and the clinic (docs/VIDEO_INSPECTOR.md).
 *
 * One VideoGate per job run. `check` inspects a render and repairs what it
 * can; `settle` is the single place a week's videos pass: a video goes on
 * only with a "clean" verdict for the very file it would deliver. Anything
 * else (held, never inspected, a rewrite the reviewers turned down) becomes a
 * rejected package with an internal reason, which the week already knows how
 * to handle: the clinic never sees it, the top-up makes another topic in its
 * place, and a week that stays short raises the thin-week alert.
 */

export class VideoHeldError extends Error {
  constructor(
    readonly reason: string,
    readonly findings: Finding[] = [],
  ) {
    super(`held by the video inspector: ${reason}`);
    this.name = "VideoHeldError";
  }
}

export const HELD_PREFIX = "held by the video inspector: ";
export const isHeldError = (e: unknown) => String((e as { message?: unknown })?.message ?? e).includes(HELD_PREFIX);

export type GateDeps = {
  cfg: InspectConfig;
  /** The Anthropic client, made on first use (never when the inspector is off or Anthropic is not allowed). */
  api: () => MessagesApi;
  clinic: ClinicRef;
  week?: string;
  ctx: EvidenceContext;
  /** Injected in tests and the dry run. */
  evidence?: (subject: Subject, ctx: EvidenceContext, cfg: InspectConfig, workDir: string) => Promise<Evidence>;
  inspect?: (api: MessagesApi, e: Evidence, cfg: InspectConfig) => Promise<Inspection>;
  /** Meter what an inspection cost (ops store, cost monitor). */
  record?: (usd: number, info: { topic: string; kind: "inspect" | "revoice" | "rewrite" }) => Promise<void> | void;
  /** The owner alert path (ops.ts ownerAlertOnce). */
  alert?: (onceKey: string, a: OwnerAlert) => Promise<unknown>;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
};

export type CheckArgs = {
  topic: Pick<Topic, "title"> & { service?: string };
  plan: ScenePlan;
  voice: Voice;
  rendered: Rendered;
  workDir: string;
  /** Scene lengths before the voice fit (the plan the writer produced). */
  originalSeconds?: number[];
  caption?: string;
  render(plan: ScenePlan, voice: Voice): Promise<Rendered>;
  revoice?(plan: ScenePlan): Promise<{ voice: Voice; plan: ScenePlan; usd: number }>;
  otherPhotos?(plan: ScenePlan): string[];
};

/** The owner alert for a held video: what, why, and what the system did about it. */
export function videoHeldAlert(a: { clinic: ClinicRef; week?: string; title: string; reason: string; findings: Finding[]; repairs: string[]; usd: number; where: string }): OwnerAlert {
  return {
    key: `video_held:${a.clinic.id}:${a.week ?? "-"}:${a.title.slice(0, 60)}`,
    severity: "warning",
    titleTr: "Bir video denetimden geçemedi ve kliniğe gösterilmedi",
    titleEn: "A video did not pass the inspector and was not shown to the clinic",
    clinic: a.clinic,
    what: [`"${a.title}" (${a.where}${a.week ? `, week of ${a.week}` : ""}) was held: ${a.reason}`],
    facts: [
      ["Video", a.title],
      ["Reason", a.reason.slice(0, 300)],
      ["Repairs tried", a.repairs.join(", ") || "none"],
      ["Inspector spend", `$${a.usd.toFixed(2)}`],
      ...a.findings.slice(0, 6).map((f, i) => [`Finding ${i + 1}`, `${f.category}/${f.severity}: ${f.problem}`.slice(0, 300)] as [string, string]),
    ],
    done: ["The video is not in the clinic's library and was not announced.", "In a week, another topic is made in its place (top-up); a week that still ends short raises the short-week alert."],
    todo: ["If the finding is wrong (the inspector was too strict), tell the team so the prompt is corrected.", "If it is right and keeps happening, it belongs in docs/KNOWN_MISTAKES.md with a check."],
  };
}

export class VideoGate {
  private budgets = new Map<string, Budget>();
  private verdicts = new Map<string, Outcome>();
  private apiClient: MessagesApi | undefined;
  constructor(private d: GateDeps) {}

  get enabled(): boolean {
    return this.d.cfg.mode !== "off";
  }

  budgetOf(title: string): Budget {
    let b = this.budgets.get(title);
    if (!b) this.budgets.set(title, (b = newBudget()));
    return b;
  }

  verdictOf(videoPath: string | undefined): Outcome | undefined {
    return videoPath ? this.verdicts.get(path.resolve(videoPath)) : undefined;
  }

  private async inspect(subject: Subject, a: CheckArgs): Promise<Inspection> {
    const { cfg } = this.d;
    const dir = await fs.mkdtemp(path.join(a.workDir, "inspect-"));
    try {
      const ctx = { ...this.d.ctx, topic: { title: a.topic.title, service: a.topic.service }, ...(a.caption ? { caption: a.caption } : {}) };
      const e = await (this.d.evidence ?? gatherEvidence)(subject, ctx, cfg, dir);
      // No Anthropic client is made when Anthropic must not be called.
      const api = cfg.anthropicAllowed ? (this.apiClient ??= this.d.api()) : ({ messages: { create: () => Promise.reject(new Error("Anthropic is not allowed")) } } as MessagesApi);
      return await (this.d.inspect ?? inspectWithClaude)(api, e, cfg);
    } finally {
      void fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** Inspect one render and repair what can be repaired here. Never throws for a finding: the verdict says what happened. */
  async check(a: CheckArgs): Promise<Outcome> {
    const budget = this.budgetOf(a.topic.title);
    if (!this.enabled) return { status: "clean", plan: a.plan, voice: a.voice, rendered: a.rendered, findings: [], notes: [], repairs: [], budget };
    const before = budget.usd;
    const out = await inspectAndRepair(
      { plan: a.plan, voice: a.voice, rendered: a.rendered, budget, originalSeconds: a.originalSeconds },
      { cfg: this.d.cfg, inspect: (s) => this.inspect(s, a), render: a.render, revoice: a.revoice, otherPhotos: a.otherPhotos, log: (m, x) => this.d.log?.(m, { topic: a.topic.title, ...x }) },
    );
    this.verdicts.set(path.resolve(out.rendered.videoPath), out);
    await Promise.resolve(this.d.record?.(budget.usd - before, { topic: a.topic.title, kind: "inspect" })).catch(() => {});
    this.d.log?.("video inspected", { topic: a.topic.title, status: out.status, rounds: budget.rounds, inspections: budget.inspections, repairs: out.repairs, usd: Math.round(budget.usd * 1000) / 1000, notes: out.notes.length, ...(out.reason ? { reason: out.reason } : {}) });
    return out;
  }

  /** For a path with one video and no top-up (a change, a restyle, a second-language version): the clean render, or a throw. */
  async mustBeClean(a: CheckArgs, where: string): Promise<Outcome> {
    const out = await this.check(a);
    if (out.status === "clean") return out;
    const reason = out.status === "needs_rewrite" ? `its text needs a rewrite (${out.rewriteNote ?? out.findings[0]?.problem ?? "no detail"})` : (out.reason ?? "not clean");
    await this.raise(a.topic.title, reason, out, where);
    throw new VideoHeldError(reason, out.findings);
  }

  private async raise(title: string, reason: string, out: Pick<Outcome, "findings" | "repairs"> | undefined, where: string): Promise<void> {
    const b = this.budgetOf(title);
    const alert = videoHeldAlert({ clinic: this.d.clinic, week: this.d.week, title, reason, findings: out?.findings ?? [], repairs: out?.repairs ?? [], usd: b.usd, where });
    await Promise.resolve(this.d.alert?.(`dv:ops:video-held:${this.d.clinic.id}:${this.d.week ?? "-"}:${title.slice(0, 80)}`, alert)).catch(() => {});
  }

  private async hold(pkg: Extract<VideoPackage, { status: "ready" }>, reason: string, out?: Outcome): Promise<VideoPackage> {
    await this.raise(pkg.topic.title, reason, out, "weekly video");
    return { status: "rejected", topic: pkg.topic, stage: "copy", reasons: [], error: `${HELD_PREFIX}${reason}` };
  }

  /**
   * The week's packages after inspection. A ready video passes only with a
   * clean verdict for its own file. One whose text needs a rewrite goes
   * through `rewrite` (the writer and reviewers, a new narration and render,
   * inspected again by the render's own check) while the video's budget
   * lasts. Everything else is returned rejected, with the reason in `error`.
   */
  async settle(pkgs: VideoPackage[], rewrite: (pkg: Extract<VideoPackage, { status: "ready" }>, note: string) => Promise<VideoPackage>): Promise<VideoPackage[]> {
    if (!this.enabled) return pkgs;
    const out: VideoPackage[] = [];
    for (const first of pkgs) {
      if (first.status !== "ready" || !first.videoPath) {
        out.push(first);
        continue;
      }
      let pkg = first;
      for (;;) {
        const v = this.verdictOf(pkg.videoPath);
        const b = this.budgetOf(pkg.topic.title);
        if (!v) {
          out.push(await this.hold(pkg, "the rendered file was never inspected"));
          break;
        }
        if (v.status === "clean") {
          // The photos a repair chose are the video's photos from now on.
          const photos = v.plan.backgrounds;
          out.push(photos && photos.join() !== (pkg.plan.backgrounds ?? []).join() ? { ...pkg, plan: { ...pkg.plan, backgrounds: photos } } : pkg);
          break;
        }
        if (v.status === "held") {
          out.push(await this.hold(pkg, v.reason ?? "not clean", v));
          break;
        }
        // needs_rewrite
        if (b.rounds >= this.d.cfg.maxRounds) {
          out.push(await this.hold(pkg, `still not clean after ${b.rounds} repair rounds: ${v.findings[0]?.problem ?? "text findings"}`, v));
          break;
        }
        if (b.usd + REWRITE_USD + NEXT_INSPECTION_USD > this.d.cfg.usdCap) {
          out.push(await this.hold(pkg, `spend cap reached before its text could be rewritten ($${b.usd.toFixed(2)} of $${this.d.cfg.usdCap.toFixed(2)})`, v));
          break;
        }
        b.rounds++;
        b.usd += REWRITE_USD;
        await Promise.resolve(this.d.record?.(REWRITE_USD, { topic: pkg.topic.title, kind: "rewrite" })).catch(() => {});
        let next: VideoPackage;
        try {
          next = await rewrite(pkg, v.rewriteNote ?? "");
        } catch (e) {
          out.push(await this.hold(pkg, `the rewrite failed: ${(e as Error).message.slice(0, 200)}`, v));
          break;
        }
        if (next.status !== "ready" || !next.videoPath) {
          const why = next.status === "rejected" ? next.error ?? next.reasons.slice(0, 2).join("; ") : "it was not rendered";
          out.push(await this.hold(pkg, `the rewrite did not pass the reviewers (${why || "no reason given"}); the first version had: ${v.findings[0]?.problem ?? "text findings"}`, v));
          break;
        }
        pkg = next;
      }
    }
    return out;
  }
}
