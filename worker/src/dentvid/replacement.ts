import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { textClient } from "../lib/text-llm.js";
import { produceWeek, type VideoPackage } from "../dental/week.js";
import { historyFromRows, type PastItemRow } from "../dental/memory.js";
import { patientSearches } from "../dental/questions.js";
import { renderPlan } from "../remotion/render-plan.js";
import { renderConcurrency } from "../remotion/capacity.js";
import type { Subtitles } from "../dental/subtitles.js";
import { dentvidDb, loadClinic, replacementKit as kit } from "./jobs.js";
import { rowFromPackage, type ItemRow } from "./rows.js";
import { withPostKit } from "./post-kit.js";
import { validWeek, weekOf } from "./schedule.js";
import { weekSkipped } from "./skip-weeks.js";
import { loadTopicPrefs } from "./topic-prefs.js";
import { alertRefusal } from "./spend-guard.js";
import { clinicRef, noteRenderFailure, ownerAlert } from "./ops.js";
import { cleanError, type OwnerAlert } from "./ops-alert.js";
import { gatedClient, isVoiceDownSkip, VoiceDownError, voiceDown, type VoiceTally } from "./voice-down.js";

/**
 * A replacement for a declined video (0043_dentvid_replacements.sql).
 *
 * The dentist declined one of this week's videos; the web stored a request
 * (one per declined video, at most two a clinic-week: the table's unique
 * slots) and queued this job a few minutes later, so an "Undo" costs nothing.
 * The job makes ONE new video on a different topic through the same strategist,
 * writer, reviewers, narration and render as a week's video (produceWeek with
 * count 1), inside the spend guard (op "replacement", its own weekly cap per
 * clinic on top of the table's), and stores it in the same week.
 *
 * What it never does:
 *   - run for a clinic that is not paying, is paused by the owner, or skipped the week;
 *   - run for a video that is no longer declined (the dentist took it back);
 *   - run twice for one declined video (atomic queued -> working claim; the queue gives one attempt);
 *   - replace a replacement: the new video carries `topic.replacementOf` and is recorded on its
 *     request; the web asks for nothing when a declined video is itself a replacement, and this
 *     job refuses one too.
 */

export type ReplacementJob = { sourceItemId: string };
export type ReplacementReason = "checks" | "no_plan" | "undone" | "skipped" | "not_possible" | "busy" | "technical";
export type ReplacementResult = { status: "done" | "refused" | "failed" | "skipped"; reason?: ReplacementReason | string; itemId?: string };

const TABLE = "dentvid_replacements";

type Request = { source_item_id: string; clinic_id: string; owner_id: string; week_of: string; slot: number; status: string; replacement_item_id?: string | null };

function failedAlert(a: { clinic: Awaited<ReturnType<typeof clinicRef>>; itemId: string; reason: "busy" | "technical"; error: string }): OwnerAlert {
  return {
    key: `replacement_failed:${a.itemId}`,
    severity: "warning",
    titleTr: "Reddedilen videonun yerine yenisi yapılamadı",
    titleEn: "A replacement for a declined video could not be made",
    clinic: a.clinic,
    what: [
      a.reason === "busy"
        ? "A dentist declined one of this week's videos, and the replacement was not started (a provider was down or the spend guard refused it)."
        : "A dentist declined one of this week's videos, and making the replacement failed for a technical reason.",
    ],
    facts: [
      ["Declined video", a.itemId],
      ["Error", a.error],
    ],
    done: ["The week keeps the videos it has. Nothing is retried automatically, so nothing is spent twice.", "The clinic's library says the replacement could not be made this time."],
    todo: ["Look at the error. A week with fewer than five usable videos is yours to top up by hand if you want to."],
  };
}

export async function runDentvidReplacement(job: ReplacementJob): Promise<ReplacementResult> {
  const db = dentvidDb();
  const { data: reqRow, error: reqErr } = await db.from(TABLE).select("*").eq("source_item_id", job.sourceItemId).maybeSingle();
  if (reqErr) throw new Error(`replacement for ${job.sourceItemId} could not be read: ${reqErr.message}`);
  const req = reqRow as Request | null;
  // No row: the dentist took the decline back before the job ran (the web deletes a queued request).
  if (!req) return { status: "skipped", reason: "no such request" };
  if (req.status !== "queued") return { status: "skipped", reason: `already ${req.status}` };
  // Claim it atomically (queued -> working): a duplicate delivery finds nothing to claim and stops before anything is spent.
  const { data: claimed, error: claimErr } = await db.from(TABLE).update({ status: "working", updated_at: new Date().toISOString() }).eq("source_item_id", req.source_item_id).eq("status", "queued").select("source_item_id");
  if (claimErr) throw new Error(`replacement for ${req.source_item_id} could not be claimed: ${claimErr.message}`);
  if (!claimed?.length) return { status: "skipped", reason: "already claimed" };

  const mark = async (status: "done" | "refused" | "failed", reason: ReplacementReason | null = null, extra: Record<string, unknown> = {}) => {
    const now = new Date().toISOString();
    await db
      .from(TABLE)
      .update({ status, reason, updated_at: now, finished_at: now, ...extra })
      .eq("source_item_id", req.source_item_id)
      .eq("status", "working")
      .then(
        () => {},
        () => {},
      );
  };
  const refuse = async (reason: ReplacementReason): Promise<ReplacementResult> => {
    await mark("refused", reason);
    return { status: "refused", reason };
  };

  const { data: itemRow } = await db.from("dentvid_items").select("id, clinic_id, owner_id, kind, approval, title, topic, week_of").eq("id", req.source_item_id).maybeSingle();
  const item = itemRow as { id: string; clinic_id: string; owner_id: string; kind: string; approval?: string | null; title?: string | null; topic?: unknown; week_of?: string | null } | null;
  const week = req.week_of;
  // The request names its clinic, owner, video and week: all must agree before anything runs.
  if (!item || item.clinic_id !== req.clinic_id || item.owner_id !== req.owner_id || item.kind !== "generated" || !validWeek(week) || item.week_of !== week) return refuse("not_possible");
  // Never a replacement of a replacement, whatever queued the job.
  const { data: isReplacement } = await db.from(TABLE).select("source_item_id").eq("replacement_item_id", item.id).limit(1);
  if (isReplacement?.length || (item.topic as { replacementOf?: unknown } | null)?.replacementOf) return refuse("not_possible");
  // Taken back (Undo, or approved after all) while the job waited: nothing to replace.
  if (item.approval !== "rejected") return refuse("undone");
  // A week that is over is not topped up after the fact.
  if (week < weekOf(new Date())) return refuse("not_possible");
  if ((await kit.payingTier(db, req.clinic_id, "replacement")) === false) return refuse("no_plan");
  if (await weekSkipped(db, req.clinic_id, week)) return refuse("skipped");

  const spend = kit.spend();
  const busy = async (error: string): Promise<ReplacementResult> => {
    await mark("failed", "busy");
    await ownerAlert(failedAlert({ clinic: await clinicRef(db, req.clinic_id), itemId: item.id, reason: "busy", error })).catch(() => "failed");
    return { status: "failed", reason: "busy" };
  };
  // A provider known to be down: no script is paid for that could not be voiced.
  const pre = await kit.preflight();
  if (!pre.ok) return busy(`${pre.provider}: ${pre.reason}`);
  // Budget first: nothing below may call a paid API before this passes.
  const d = await spend.guard.reserve("replacement", req.clinic_id, { week });
  if (!d.ok) {
    await alertRefusal(spend.guard, { op: "replacement", clinicId: req.clinic_id, reason: d.reason, detail: d.detail, parked: false }, spend.alert).catch(() => false);
    await mark("failed", "busy");
    return { status: "failed", reason: "busy" };
  }

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-replacement-"));
  const uploaded: string[] = [];
  let ownerId = req.owner_id;
  try {
    const clinic = await loadClinic(db, req.clinic_id, workDir, { rerender: true });
    ownerId = clinic.ownerId;
    const { profile, logoPath, logoStyle } = clinic;
    // The clinic's history, the declined video included: the new topic is a different one.
    const { data: past } = await db
      .from("dentvid_items")
      .select("title, topic, week_of, status, approval, approval_note, updated_at, backgrounds:plan->backgrounds, footageIds:plan->footageIds")
      .eq("clinic_id", req.clinic_id)
      .order("week_of", { ascending: false })
      .limit(200);
    const pastRows = (past ?? []) as PastItemRow[];
    const avoidTitles = [...new Set([item.title, ...pastRows.map((p) => p.title)].filter((t): t is string => typeof t === "string" && !!t))];
    const prefs = await loadTopicPrefs(db, req.clinic_id);
    const narration: VoiceTally & { failed: number } = { ok: 0, failed: 0, failedTopics: new Set() };
    const voiceIsDown = () => voiceDown(narration);
    let subtitles: Subtitles | undefined;

    const pkgs = await produceWeek(
      {
        client: gatedClient(textClient(), voiceIsDown),
        log: (msg, extra) => logger.info({ clinicId: req.clinic_id, replaces: item.id, ...extra }, `dentvid: replacement ${msg}`),
        searches: (p) => patientSearches(p.services, p.language, p.country),
        onVideoError: (e) => (isVoiceDownSkip(e) ? undefined : noteRenderFailure(e).catch(() => {})),
        render: async (plan, topic) => {
          if (voiceIsDown()) throw new VoiceDownError();
          const dir = await fs.mkdtemp(path.join(workDir, "v-"));
          // No voice, no render: a silent video is never made (NarrationFailedError).
          const voice = await kit.narrateWeekVideo(plan, dir, profile, topic, req.clinic_id, narration, week);
          const res = await renderPlan({
            plan: voice.plan,
            voiceoverSrc: voice.voiceoverPath,
            workDir: dir,
            outputPath: path.join(dir, "video.mp4"),
            pexelsApiKey: process.env.PEXELS_API_KEY,
            concurrency: renderConcurrency(),
            logoSrc: logoPath,
            logoStyle,
          });
          subtitles = kit.narrationSubtitles(voice, profile.language);
          return res.outputPath;
        },
      },
      profile,
      { count: 1, avoidTitles, history: historyFromRows(pastRows), weekOf: week, clinicId: req.clinic_id, ...(prefs.avoid.length ? { avoidTopics: prefs.avoid } : {}) },
    );

    const ready = pkgs.find((p): p is Extract<VideoPackage, { status: "ready" }> & { videoPath: string } => p.status === "ready" && !!p.videoPath);
    if (!ready) {
      const technical = pkgs.find((p) => p.status === "rejected" && p.error);
      if (technical && technical.status === "rejected" && technical.error) throw new Error(technical.error);
      // No topic passed the reviews: the week keeps what it has. The cost was real, so the slot stays used.
      logger.info({ clinicId: req.clinic_id, replaces: item.id }, "dentvid: replacement did not pass the checks; none stored");
      return refuse("checks");
    }
    const stored = await kit.storeWithRetry(db, ownerId, ready.videoPath);
    if (!stored) throw new Error("could not store the replacement video file");
    uploaded.push(stored.videoPath, ...(stored.thumbPath ? [stored.thumbPath] : []));
    // Its place in the week, for the closing rotation: after the videos the week already has.
    const { data: inWeek } = await db.from("dentvid_items").select("id").eq("clinic_id", req.clinic_id).eq("kind", "generated").eq("week_of", week);
    const row: ItemRow = withPostKit(rowFromPackage(ready, { clinicId: req.clinic_id, ownerId }, stored), profile, { index: inWeek?.length ?? 0, week });
    if (row.status === "rejected" || !row.video_path) throw new Error(`the replacement came out unusable (${row.error ?? "no video"})`);
    row.id = randomUUID();
    row.week_of = week;
    if (subtitles) row.subtitles = subtitles;
    // Marked on the video itself, in the same insert: it is known as a replacement even if the request row
    // could not be updated afterwards, so declining it never asks for another one.
    row.topic = { ...(row.topic as Record<string, unknown>), replacementOf: item.id };
    await kit.insert(db, [row]);
    uploaded.length = 0;
    await mark("done", null, { replacement_item_id: row.id });
    logger.info({ clinicId: req.clinic_id, replaces: item.id, itemId: row.id, week }, "dentvid: replacement stored");
    return { status: "done", itemId: row.id };
  } catch (e) {
    // Stopped by the logo before any paid call: the reservation goes back.
    if (kit.isLogoStop(e)) await spend.guard.release("replacement", req.clinic_id, { week }).catch(() => false);
    if (uploaded.length) await kit.discardUploads(db as SupabaseClient, ownerId, uploaded, req.clinic_id, "the replacement was not stored");
    const error = cleanError(e);
    logger.error({ clinicId: req.clinic_id, replaces: item.id, err: (e as Error).message }, "dentvid: replacement failed");
    await mark("failed", "technical");
    await ownerAlert(failedAlert({ clinic: await clinicRef(db, req.clinic_id), itemId: item.id, reason: "technical", error })).catch(() => "failed");
    return { status: "failed", reason: "technical" };
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
