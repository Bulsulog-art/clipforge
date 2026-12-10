import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import ffmpeg from "fluent-ffmpeg";
import { textClient } from "../lib/text-llm.js";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { clinicProfileSchema, type ClinicProfile } from "../dental/profile.js";
import { produceVideo, produceWeek, type ChangeGuidance, type VideoPackage, type WeekDeps } from "../dental/week.js";
import { narratorOfLabel, otherNarrator, parsePresets, rewriteAsked } from "../dental/change-presets.js";
import { backgroundId, backgroundSrc, otherBackgrounds, photoHistory, shownPhotos } from "./backgrounds/suggest.js";
import { historyFromRows, type PastItemRow, type PastTopic } from "../dental/memory.js";
import { clipsFromRecording } from "../dental/recording.js";
import { renderPlan } from "../remotion/render-plan.js";
import { parseScenePlan, totalSeconds, type ScenePlan } from "../remotion/scene-plan.js";
import { shownClipIds } from "../remotion/stock.js";
import { prepareNarration, type Narration } from "../dental/narration-audio.js";
import { clinicVoice, narratorOf, openaiVoiceFor } from "../dental/voice.js";
import { renderConcurrency } from "../remotion/capacity.js";
import { afterRerender, rowFromClip, rowFromPackage, storageKey, type ItemRow } from "./rows.js";
import { reasonText } from "./reasons.js";
import { withPostKit } from "./post-kit.js";
import { notifyReady, sendReadyAtCivilHour } from "./notify.js";
import { sendChangeNotice, type ChangeNoticeDeps } from "./change-notice.js";
import { DOWNGRADED_WEEK_KEY, type WeekDowngrade } from "./downgrade.js";
import { shouldRun, validWeek, voiceSeedKey, weekOf } from "./schedule.js";
import { clinicTimeZone } from "./timezone.js";
import { classifyFailure, isLastAttempt, providerRefused, TransientWeekError } from "./retry.js";
import { clinicRef, noteRenderFailure, opsStore, ownerAlert, ownerAlertOnce, setWeekDelay } from "./ops.js";
import { VideoGate, type CheckArgs } from "./inspect/gate.js";
import { inspectConfig } from "./inspect/config.js";
import { recordInspectSpend } from "./inspect/spend.js";
import type { Rendered, Voice } from "./inspect/loop.js";
import { anthropicApi } from "../lib/claude-chat.js";
import { ttsCostUsd } from "../dental/elevenlabs.js";
import { alerts, cleanError } from "./ops-alert.js";
import { clearProviderDown, noteProviderRefused, preflight, providerOfError, weekProviders, type Preflight } from "./provider-health.js";
import { patientSearches } from "../dental/questions.js";
import { brandFromLogo, logoStyleOf, readyLogo, type LogoAnalysis, type ReadyLogo } from "../dental/logo.js";
import { logoBrandAnalysis } from "../dental/logo-brand.js";
import { recordLogoQuality, storedLogoQuality } from "./logo-quality.js";
import type { LogoStyle } from "../remotion/logo-style.js";
import { UnrecoverableError } from "bullmq";
import type { TtsProvider } from "../dental/elevenlabs.js";
import { alertRefusal, sendOwnerAlert, SpendGuard, type AlertSender, type RefusalReason, type SpendOp } from "./spend-guard.js";
import type { ParkReason, ParkStore } from "./park.js";
import { probeDuration } from "../lib/media-input.js";
import { subtitleCues, type Subtitles } from "../dental/subtitles.js";
import { loadPendingRequests, requestOutcomes, saveOutcomes } from "./topic-requests.js";
import { loadTopicPrefs, requestLimit } from "./topic-prefs.js";
import { downloadLogo, LogoMissingError, LogoMissingForNowError, logoMissingAlert, logoTooLargeAlert, logoUnusableAlert, LogoUnavailableError, logoUnavailableAlert, type LogoJob } from "./logo-fetch.js";
import { topicSchema, type RequestRefusal, type Topic } from "../dental/strategist.js";
import { secondLanguageIncluded, weeklyNarrations, STARTER_WEEK_VIDEOS, weekSecondLanguage, weekVideosFor } from "./entitlements.js";
import { produceTranslation, secondProfile } from "../dental/translate.js";
import type { PostCopy } from "../dental/copywriter.js";
import { gatedClient, isVoiceDownSkip, VoiceDownError, voiceDown as runVoiceDown, type VoiceTally } from "./voice-down.js";

/**
 * DentVideo jobs. The product's data lives on Liman (self-hosted Supabase):
 * tables dentvid_clinics / dentvid_items, private bucket "dentvid".
 *
 *   week       a clinic's profile → a week of reviewed, narrated, QA-checked
 *              videos (src/dental/week.ts), stored and recorded
 *   recording  the dentist's own upload → reviewed, captioned clips
 *              (src/dental/recording.ts), stored and recorded
 */

const BUCKET = "dentvid";

let _db: SupabaseClient | undefined;
export function dentvidDb(): SupabaseClient {
  if (!_db) {
    const url = process.env.DENTVID_SUPABASE_URL;
    const key = process.env.DENTVID_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("DENTVID_SUPABASE_URL / DENTVID_SERVICE_ROLE_KEY are not set");
    _db = createClient(url, key, { auth: { persistSession: false } });
  }
  return _db;
}

// ---- Spend guard wiring (spend-guard.ts) ------------------------------------
// index.ts configures the guard with the worker's Redis; until then the
// guard has no store and refuses everything (fail-closed).

type SpendDeps = { guard: SpendGuard; park: ParkStore | null; alert: AlertSender };
let spend: SpendDeps = { guard: new SpendGuard(null), park: null, alert: sendOwnerAlert };

export function configureSpend(deps: Partial<SpendDeps> & { guard: SpendGuard }): void {
  spend = { park: null, alert: sendOwnerAlert, ...deps };
}

/**
 * Log what one narration cost (characters × the provider's rate) and meter
 * the characters in Redis (spend-guard.ts recordTts). Never throws.
 */
async function meterNarration(voice: { voiceoverPath?: string; ttsProvider?: TtsProvider; ttsChars?: number; voiceModel?: string }, clinicId: string, extra: Record<string, unknown>): Promise<void> {
  if (!voice.ttsProvider || !voice.ttsChars) return;
  const m = await spend.guard.recordTts(voice.ttsProvider, voice.ttsChars, clinicId).catch(() => null);
  logger.info(
    { clinicId, provider: voice.ttsProvider, model: voice.voiceModel, chars: voice.ttsChars, estUsd: m ? Math.round(m.usd * 10000) / 10000 : undefined, ...extra },
    "dentvid: narration tts metered",
  );
}

/** The job was refused by the spend guard and parked (or refused outright); BullMQ must not retry it. */
export class SpendRefusedError extends UnrecoverableError {
  constructor(
    public reason: ParkReason,
    detail: string,
    public parked: boolean,
  ) {
    super(`spend guard: ${reason}${parked ? " (parked)" : ""} — ${detail}`);
  }
}

/** Upper bounds on what a recording may cost us in CPU and transcription. */
const MAX_RECORDING_BYTES = 600 * 1024 * 1024;
const maxRecordingMinutes = () => Number(process.env.DENTVID_MAX_RECORDING_MIN ?? 30) || 30;
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

/**
 * Reserve budget for a week or recording before any paid call. On refusal
 * the job is parked for automatic retry and the owner is alerted (once per
 * reason per day); if it cannot even be parked (Redis down), a normal error
 * lets BullMQ retry it later with backoff.
 */
async function reserveOrPark(op: Extract<SpendOp, "week" | "recording">, data: { clinicId: string } & Record<string, unknown>, jobId?: string, week?: string): Promise<void> {
  // A week's runs count against the Monday it delivers (spend-guard.ts countersFor).
  const d = await spend.guard.reserve(op, data.clinicId, week ? { week } : {});
  if (d.ok) return;
  let parked = false;
  if (jobId && spend.park) {
    try {
      await spend.park.put({ jobId, name: op, data, reason: d.reason, parkedAt: new Date().toISOString() });
      parked = true;
    } catch (e) {
      logger.error({ jobId, err: (e as Error).message }, "dentvid: could not park job");
    }
  }
  await alertRefusal(spend.guard, { op, clinicId: data.clinicId, reason: d.reason, detail: d.detail, parked }, spend.alert).catch(() => false);
  if (!parked) throw new Error(`spend guard: ${d.reason} — ${d.detail} (not parked; BullMQ will retry)`);
  throw new SpendRefusedError(d.reason, d.detail, true);
}

/**
 * Park a week to be resumed by resumeParked (park.ts): a week whose providers refuse before it
 * spends (R2, "provider_down"), or a Practice week's extras the spend guard refused (R3,
 * `also: "practice"`, under its own job id). A job parked again keeps its first parkedAt, so the
 * 7-day drop (and its owner alert) still comes. False when there is no park store or it fails.
 */
async function parkWeek(jobId: string | undefined, data: WeekJob & { week: string }, reason: ParkReason, also?: "practice", opts: { realCall?: boolean } = {}): Promise<boolean> {
  if (!jobId || !spend.park) return false;
  if (reason === "provider_down" && opts.realCall) {
    // At most PROVIDER_DOWN_PARKS times per job after a REAL call was refused: a provider whose free
    // check passes while its real calls are refused would otherwise be resumed every 15 minutes for
    // 7 days. Past the cap the week takes the normal path (retries, then "delayed" and the owner
    // alerted). A pre-flight park spends nothing and does not count (re-review): a long outage keeps
    // the week parked, and resumeParked marks it delayed and tells the owner after
    // PROVIDER_DOWN_OVERDUE_MS (park.ts).
    const n = await opsStore()?.incr(PROVIDER_DOWN_PARKS_KEY(jobId), 8 * 86_400).catch(() => null);
    if (n == null || n > PROVIDER_DOWN_PARKS) {
      logger.warn({ jobId, parks: n }, "dentvid: provider_down park cap reached (or no store); the week takes the normal failure path");
      return false;
    }
  }
  try {
    const before = (await spend.park.all().catch(() => [])).find((p) => p.jobId === jobId);
    await spend.park.put({ jobId, name: "week", data: { ...data }, reason, parkedAt: before?.parkedAt ?? new Date().toISOString(), ...(before?.overdueAt ? { overdueAt: before.overdueAt } : {}), ...(also ? { also } : {}) });
    return true;
  } catch (e) {
    logger.error({ jobId, reason, err: (e as Error).message }, "dentvid: could not park the week");
    return false;
  }
}

/** A week run's paid calls (runDentvidWeek): model calls that answered, narrations made. */
type RunSpend = {
  paid: number;
  /** The week's budget was reserved by this run (an extras run reserves only Practice). */
  weekReserved?: boolean;
  /** This run is a Practice week's parked extras (R3) and holds a Practice reservation. */
  extrasRun?: boolean;
  practiceReserved?: boolean;
};

/** The run's model client, counting every call that answers (a refused call is not paid for). */
function countPaid<T extends object>(client: T, run: RunSpend): T {
  const wrap = <O extends object>(target: O): O =>
    new Proxy(target, {
      get(t, prop) {
        const value: unknown = Reflect.get(t, prop, t);
        if (typeof value === "function") {
          return (...args: unknown[]) => {
            const out = Reflect.apply(value as (...a: unknown[]) => unknown, t, args);
            if (out && typeof (out as Promise<unknown>).then === "function") (out as Promise<unknown>).then(() => void run.paid++, () => {});
            return out;
          };
        }
        if (value !== null && typeof value === "object") return wrap(value as object);
        return value;
      },
    });
  return wrap(client);
}

/** How often one week job may be parked as provider_down (review #1). */
export const PROVIDER_DOWN_PARKS = 3;
export const PROVIDER_DOWN_PARKS_KEY = (jobId: string) => `dv:ops:provider-down-parks:${jobId}`;

/** The job id a Practice week's parked extras run under (R3): its own, so the week's job (completed) is not the one resumed. */
export const extrasJobId = (clinicId: string, week: string) => `week:${clinicId}:${week}:extras`;

/**
 * The week run, for the ready email's job id (notify.ts readyMailJobId, H3): the job id without the
 * week's own prefix ("late" for `week:c:w:late`, "extras" for the parked extras). The week's own
 * job keeps the plain id, so a retry of the same job (another attempt) still lands on the email it
 * already queued and the dentist is not told twice; a different run gets its own email.
 */
export function runTag(job: Pick<WeekJob, "clinicId">, week: string, ctx: Pick<WeekCtx, "jobId">): string | undefined {
  const own = `week:${job.clinicId}:${week}`;
  if (!ctx.jobId || ctx.jobId === own) return undefined;
  return ctx.jobId.startsWith(`${own}:`) ? ctx.jobId.slice(own.length + 1) : ctx.jobId;
}

/** A storage key the worker may touch for this owner: inside their folder, no traversal. */
export function ownedKey(key: string | null | undefined, ownerId: string): key is string {
  // `%`, `?`, `#` and `\` too: storage-js puts the key into the URL unencoded, and the URL
  // parser turns `%2e%2e` into `..` (and `?`/`#` cut the path) before the request leaves.
  // Control characters too: it drops tab, LF and CR, so `.\t.` becomes `..` there.
  // eslint-disable-next-line no-control-regex
  return !!key && key.startsWith(`${ownerId}/`) && !/[%?#\\\u0000-\u001f\u007f]/.test(key) &&!key.split("/").some((seg) => seg === ".." || seg === "." || seg === "");
}

/** Clinics with plan = 'active' on Liman — scales the global spend ceilings (spend-guard.ts). Throws on error. */
export async function countActiveClinics(): Promise<number> {
  const { count, error } = await dentvidDb().from("dentvid_clinics").select("id", { count: "exact", head: true }).eq("plan", "active");
  if (error) throw new Error(`count active clinics: ${error.message}`);
  if (typeof count !== "number") throw new Error("count active clinics: no count returned");
  return count;
}

/**
 * Narrations the paying clinics' weekly batch needs, by plan (entitlements.ts narrationsPerWeekFor:
 * Starter and Group 5, Practice 14), for the ElevenLabs quota look-ahead. Throws on error.
 */
export async function countWeeklyNarrations(): Promise<number> {
  const db = dentvidDb();
  const all = await db.from("dentvid_clinics").select("id", { count: "exact", head: true }).eq("plan", "active");
  const practice = await db.from("dentvid_clinics").select("id", { count: "exact", head: true }).eq("plan", "active").eq("plan_tier", "practice");
  const error = all.error ?? practice.error;
  if (error) throw new Error(`count weekly narrations: ${error.message}`);
  if (typeof all.count !== "number" || typeof practice.count !== "number") throw new Error("count weekly narrations: no count returned");
  return weeklyNarrations(all.count, practice.count);
}


/**
 * week: the Monday the videos are for (YYYY-MM-DD) — a batch week is made on
 * the weekend before it, so "now" is the wrong week. Jobs queued before this
 * field existed mean the week they run in. batch: queued by the weekly
 * dispatch (schedule.ts) rather than by someone waiting for it. extra: the
 * one extra run stalled-week.ts queued after a final failure, which the
 * worker does not start again after a stall (extraRunRestarted).
 */
export type WeekJob = { clinicId: string; count?: number; week?: string; batch?: boolean; extra?: boolean };

/** The week a job is for: its own `week` when valid, else the current one. */

export function jobWeek(job: Pick<WeekJob, "week">, now = new Date()): string {
  return validWeek(job.week) ?? weekOf(now);
}

/** Re-render one generated video after the clinic picked new background photos. */
export type RestyleJob = { itemId: string };
export type RecordingJob = { clinicId: string; sourcePath: string };

/**
 * The owner's logo key: `<uid>/logo.<ext>` (before migration 0008) or the
 * versioned `<uid>/logo-<ms>.<ext>` the web has written since (web
 * lib/dentvid/paths.ts). The extension only gates the key; the local file is
 * named by what the bytes turn out to be (dental/logo.ts readyLogo).
 */
const LOGO_KEY = /^logo(?:-\d{10,16})?\.(png|jpe?g|webp)$/i;

export function isOwnerLogoKey(key: string | null | undefined, ownerId: string): key is string {
  return ownedKey(key, ownerId) && key.split("/").length === 2 && LOGO_KEY.test(key.slice(ownerId.length + 1));
}

/** How a job needs the clinic's logo (loadClinic). */
export type LoadClinicOpts = {
  /** The run, named in the owner's logo alert. Unset: no alert (a change request has its own failure alert). */
  alertAs?: LogoJob;
  /** The run replaces a video that has the logo (restyle, change): a logo file gone from storage stops it. */
  rerender?: boolean;
  /**
   * A week before its last attempt: a logo file reported missing stops it as transient
   * (LogoMissingForNowError), in case storage is only out of step, and so does a logo decode the
   * machine interrupted (LogoUnavailableError: an OOM kill, a full disk). Unset or false (a week's
   * last attempt, a recording): it goes ahead without the logo, and the owner is told.
   */
  willRetry?: boolean;
  /**
   * Only a logo decode the machine interrupted (an OOM kill, a full disk) stops the run as transient
   * (LogoUnavailableError); a missing logo file still goes ahead without it. A recording before its
   * last attempt, and the resumed versions of a week (retried with the week).
   */
  retryInterruptedDecode?: boolean;
};

/**
 * The clinic, its validated profile and — only from the storage object at
 * the owner's logo key — a local logo file inside `workDir`. Nothing in the
 * profile can point the renderers at a file or URL (dental/profile.ts).
 * A logo that is not a real, decodable image is left out (with a warning):
 * the videos are made without it rather than failing or showing a broken box.
 *
 * The download is retried (logo-fetch.ts). A logo the clinic has that storage
 * will not give us stops the run with LogoUnavailableError (a transient error:
 * a week is retried by the queue) rather than making videos without it. A logo
 * file that storage says is gone stops a restyle or a change (LogoMissingError:
 * the old video, with its logo, stays) and a week before its last attempt
 * (LogoMissingForNowError, transient); a week on its last attempt, or a
 * recording, goes ahead without it. The owner hears of each (logo-fetch.ts
 * alerts). Nothing here calls a paid API, so a caller that already reserved
 * budget gives it back.
 */
export async function loadClinic(db: SupabaseClient, clinicId: string, workDir: string, opts: LoadClinicOpts = {}) {
  const { data, error } = await db
    .from("dentvid_clinics")
    .select("id, owner_id, profile, logo_path")
    .eq("id", clinicId)
    .single();
  if (error || !data) throw new Error(`clinic ${clinicId} not found: ${error?.message ?? ""}`);
  const profile: ClinicProfile = clinicProfileSchema.parse(data.profile);
  const ownerId = data.owner_id as string;
  let logoPath: string | undefined;
  let logoStyle: LogoStyle | undefined;
  const key = data.logo_path as string | null;
  if (key && !isOwnerLogoKey(key, ownerId)) {
    logger.warn({ clinicId }, "dentvid: logo_path is not the owner's logo key; ignored");
  } else if (key) {
    const got = await downloadLogo(db.storage.from(BUCKET), key, (n, err) => logger.warn({ clinicId, try: n, err }, "dentvid: logo download failed, trying again"));
    if (!got.ok) {
      logger.error({ clinicId, key, missing: got.missing, tries: got.tries, err: got.error }, got.missing ? "dentvid: logo file missing from storage" : "dentvid: logo could not be downloaded");
      const retrying = got.missing && !opts.rerender && opts.willRetry === true;
      if (opts.alertAs) {
        const a = { clinic: await clinicRef(db, clinicId), key, error: got.error, job: opts.alertAs };
        await ownerAlert(got.missing ? logoMissingAlert({ ...a, retrying }) : logoUnavailableAlert(a)).catch(() => "failed");
      }
      if (!got.missing) throw new LogoUnavailableError(key, got.error);
      if (opts.rerender) throw new LogoMissingError(key);
      if (retrying) throw new LogoMissingForNowError(key);
      // A week on its last attempt, or a recording: made without the logo, as for a clinic that never uploaded one.
    } else if (got.blob.size > MAX_LOGO_BYTES) {
      logger.warn({ clinicId, bytes: got.blob.size }, "dentvid: logo too large, ignored");
    } else {
      const stored = await storedLogoQuality(db, clinicId, key);
      // A stale row (the worker's own, by pipeline 1) still holds what main read from it: its cleaned
      // mode and its brand suggestion. Only its score is measured again (review round 4: dropping it
      // lost the brand of a logo whose own analysis finds none).
      const q = stored.state === "fresh" || stored.state === "stale" ? stored.quality : undefined;
      // A decode the machine interrupted (OOM kill, a full disk) is transient while the run will be retried.
      const ready = await readyLogoOrRetry(key, new Uint8Array(await got.blob.arrayBuffer()), workDir, opts, {
        // Not readable (before 0032, an error): the clinic's choice is unknown, so the file is drawn as it is.
        mode: stored.state === "unknown" ? "original" : q?.mode,
        // The browser's cleaned file (or the clinic's original) is final: drawn as decided then.
        // A worker-measured quality describes the raw upload, which is cleaned again (the same way).
        fixed: q?.treatment && (q.by === "web" || q.mode === "original") ? { treatment: q.treatment, plate: q.plate } : undefined,
        brandColor: profile.brandColor ? `#${profile.brandColor.replace(/^#/, "")}` : undefined,
      });
      if (stored.state === "unknown" && !(ready.ok && ready.marked)) logger.info({ clinicId, reason: stored.reason }, "dentvid: logo quality not readable; logo drawn as stored");
      if (ready.ok) {
        logoPath = ready.file;
        // A box colour removed in the browser is no longer in the file: the stored suggestion stands in.
        // A photographed print cleaned here lends the cleaned mark's colours, not the photo's.
        const analysis = logoBrandAnalysis(ready, q?.brand);
        const fallback = brandWithLogo(profile, analysis, clinicId);
        logoStyle = ready.style ?? fallback;
        if (ready.quality) await recordLogoQuality(db, clinicId, key, ready.quality, stored, { marked: ready.marked });
      } else {
        logger.warn({ clinicId, reason: ready.reason, err: ready.detail }, "dentvid: logo is not a usable image; rendering without it");
        // Too large, or not usable (damaged or crafted): the owner hears of it, once a day per clinic.
        if ((ready.reason === "too-large" || ready.reason === "undecodable") && opts.alertAs) {
          const a = { clinic: await clinicRef(db, clinicId), key, detail: ready.detail ?? "", job: opts.alertAs };
          await ownerAlert(ready.reason === "too-large" ? logoTooLargeAlert(a) : logoUnusableAlert(a)).catch(() => "failed");
        }
      }
    }
  }
  return { ownerId, profile, logoPath, logoStyle };
}

/**
 * readyLogo, with a failure that is not the file's fault (a decode killed from outside, a full
 * disk) turned into the transient LogoUnavailableError while the run will be retried, or when it
 * re-renders a video that has the logo (the old one stays). On a week's last attempt, or a run
 * that is not retried, it counts as an unusable logo: made without it, the owner told, as before
 * the logo pipeline. A machine that kills every decode can then never fail a week for good.
 */
async function readyLogoOrRetry(key: string, bytes: Uint8Array, workDir: string, load: LoadClinicOpts, opts: Parameters<typeof readyLogo>[3]): Promise<ReadyLogo> {
  try {
    return await readyLogo(bytes, workDir, undefined, opts);
  } catch (e) {
    const why = cleanError(e);
    if (load.rerender || load.willRetry === true || load.retryInterruptedDecode === true) throw new LogoUnavailableError(key, why);
    logger.error({ key, err: why }, "dentvid: logo decode interrupted on a run that is not retried; made without the logo");
    return { ok: false, reason: "undecodable", detail: `the decode was interrupted by the machine (not the file) on the run's last attempt: ${why}` };
  }
}

/** A logo error from loadClinic: the run stopped before any paid call, so its reservation is given back. */
const isLogoStop = (e: unknown) => e instanceof LogoUnavailableError || e instanceof LogoMissingError || e instanceof LogoMissingForNowError;

/**
 * The logo, read once per job: its colours fill a brand colour the clinic
 * left empty and supply the accent; its shape and brightness decide how it
 * is drawn.
 */
function brandWithLogo(profile: ClinicProfile, analysis: LogoAnalysis, clinicId: string): LogoStyle {
  const brand = brandFromLogo(profile.brandColor, analysis);
  if (brand.brandColor) profile.brandColor = brand.brandColor;
  if (brand.brandAccent) profile.brandAccent = brand.brandAccent;
  logger.info(
    { clinicId, treatment: analysis.treatment, brandColor: profile.brandColor, brandAccent: profile.brandAccent },
    "dentvid: logo analysed",
  );
  return logoStyleOf(analysis);
}

async function upload(db: SupabaseClient, key: string, file: string, contentType: string) {
  const { error } = await db.storage
    .from(BUCKET)
    .upload(key, createReadStream(file) as unknown as Blob, { contentType, upsert: true, duplex: "half" } as never);
  if (error) throw new Error(`upload ${key}: ${error.message}`);
}

/** Duration of an uploaded recording; NaN unless it is a plain local MP4/MOV/WebM/Matroska file (lib/media-input.ts). */
const durationSec = (file: string) => probeDuration(file, "video");

function frameAt(video: string, out: string, atSec: number): Promise<string> {
  return new Promise((resolve, reject) =>
    ffmpeg(video).seekInput(atSec).frames(1).size("540x960").on("end", () => resolve(out)).on("error", reject).save(out),
  );
}

async function storeVideo(db: SupabaseClient, ownerId: string, videoPath: string, thumbPath?: string) {
  const key = randomUUID();
  const videoKey = storageKey(ownerId, key, "mp4");
  await upload(db, videoKey, videoPath, "video/mp4");
  let thumbKey: string | undefined;
  const thumb = thumbPath ?? (await frameAt(videoPath, `${videoPath}.jpg`, 1.5).catch(() => undefined));
  if (thumb) {
    thumbKey = storageKey(ownerId, key, "jpg");
    await upload(db, thumbKey, thumb, "image/jpeg").catch(() => (thumbKey = undefined));
  }
  return { videoPath: videoKey, thumbPath: thumbKey };
}

/**
 * Insert a finished week's rows, with retries (backoff + jitter) for a database blip.
 * The rows are the last step of a run that has already paid for every script, voice and
 * render: one failed insert used to fail the whole job, and BullMQ's retry made the
 * week again from scratch — paid twice, with the first run's files left orphaned.
 */
async function insert(db: SupabaseClient, rows: ItemRow[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await insertOnce(db, rows);
    } catch (e) {
      // The clinic is gone (account deleted mid-run): no retry brings it back.
      if (attempt >= INSERT_ATTEMPTS || FK_VIOLATION.test((e as Error).message)) throw e;
      const wait = Math.round(insertRetryMs * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5));
      logger.warn({ attempt, waitMs: wait, err: (e as Error).message }, "dentvid: insert failed — retrying");
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

export const INSERT_ATTEMPTS = 4;
const FK_VIOLATION = /violates foreign key constraint|\b23503\b/i;

/** The clinic row no longer exists (deleted, not merely unreadable). */
async function clinicGone(db: SupabaseClient, clinicId: string): Promise<boolean> {
  const { data, error } = await db.from("dentvid_clinics").select("id").eq("id", clinicId).maybeSingle();
  return !error && !data;
}
let insertRetryMs = 2_000;

/**
 * Columns a week can be stored without: Liman without 0003_dentvid_backgrounds.sql
 * (the web app recomputes the photo suggestions from the plan) or without
 * 0025_dentvid_clinic_requests.sql (no subtitle file for these videos). A week
 * of videos is never lost over either.
 */
export const OPTIONAL_ITEM_COLUMNS = ["suggested_backgrounds", "subtitles", "posted_at"] as const;

async function insertOnce(db: SupabaseClient, rows: ItemRow[]) {
  if (!rows.length) return;
  let list: Record<string, unknown>[] = rows;
  let { error } = await db.from("dentvid_items").insert(list);
  for (const col of OPTIONAL_ITEM_COLUMNS) {
    if (!error || !error.message.includes(col)) continue;
    logger.warn({ err: error.message }, `dentvid: ${col} column missing; inserting without it`);
    list = list.map(({ [col]: _drop, ...r }) => r);
    ({ error } = await db.from("dentvid_items").insert(list));
  }
  if (error) throw new Error(`insert items: ${error.message}`);
}

/** An update of one item that drops the optional columns a database does not have yet (OPTIONAL_ITEM_COLUMNS). */
export async function updateItem(db: SupabaseClient, id: string, patch: Record<string, unknown>): Promise<{ message: string } | null> {
  let p = patch;
  let { error } = await db.from("dentvid_items").update(p).eq("id", id);
  for (const col of OPTIONAL_ITEM_COLUMNS) {
    if (!error || !(col in p) || !error.message.includes(col)) continue;
    p = Object.fromEntries(Object.entries(p).filter(([k]) => k !== col));
    ({ error } = await db.from("dentvid_items").update(p).eq("id", id));
  }
  return error;
}

/** The subtitle cues of a narration just made (dental/subtitles.ts), or undefined without one. */
export function narrationSubtitles(voice: { plan: ScenePlan; voiceSeconds?: number; pauses?: { start: number; end: number }[]; voiceoverPath?: string }, language: string | undefined): Subtitles | undefined {
  if (!voice.voiceoverPath) return undefined;
  return subtitleCues(voice.plan.voiceover?.text, voice.voiceSeconds, voice.pauses, language) ?? undefined;
}

/**
 * Last line of defence for "no API spend before payment": the web routes,
 * the payment webhook and the Monday dispatch only queue work for paying
 * clinics, and the worker checks again before calling any model.
 */
async function paying(db: SupabaseClient, clinicId: string, kind: string): Promise<boolean> {
  return (await payingTier(db, clinicId, kind)) !== false;
}

/**
 * As `paying`, with the clinic's plan tier when it may run (null: no tier stored, treated
 * as Starter by entitlements.ts), or false when it may not. The week reads its size and
 * the second language from it at run time, so a downgrade counts from the next week.
 */
async function payingTier(db: SupabaseClient, clinicId: string, kind: string): Promise<string | null | false> {
  // "*": admin_paused_at (0010_dentvid_admin.sql) may not exist yet on a given database.
  const { data, error } = await db.from("dentvid_clinics").select("*").eq("id", clinicId).maybeSingle();
  // Liman unreachable is not "not paying": skipping here would complete the job
  // with nothing made (and its job id would block the week). Fail so it is retried.
  if (error) throw new TransientWeekError(`clinic ${clinicId} could not be read (service unavailable): ${error.message}`);
  const row = (data ?? null) as { plan?: string; plan_tier?: string | null; admin_paused_at?: string | null; review_demo?: boolean | null } | null;
  if (kind !== "recording" && row?.review_demo) {
    // The App Review demo clinic (0024): its plan is set by hand without a payment, so no week and
    // no restyle is made for it, however the job was queued. Its own recordings still work (the
    // app's recording flow, which the reviewer tries).
    logger.warn({ clinicId, kind }, "dentvid: skipped — App Review demo clinic");
    return false;
  }
  if (kind === "recording" && row && !recordingsIncluded(row.plan_tier)) {
    // Own recordings are a Practice/Group feature (web: storage-quota canRecord, /api/dentvideo/recording).
    // A job queued before a downgrade to Starter must not be transcribed and rendered.
    logger.warn({ clinicId, tier: row.plan_tier }, "dentvid: recording skipped — the clinic's plan has no own recordings (Starter)");
    return false;
  }
  if (row && shouldRun({ plan: row.plan ?? "", admin_paused_at: row.admin_paused_at })) return row.plan_tier ?? null;
  logger.warn({ clinicId, plan: row?.plan ?? null, adminPaused: !!row?.admin_paused_at, kind }, "dentvid: skipped — clinic has no active plan or is paused by the owner");
  return false;
}

/** Does this plan tier include the dentist's own recordings? Starter does not (same rule as the web's canRecord). */
export function recordingsIncluded(tier: string | null | undefined): boolean {
  return tier !== "starter";
}

/**
 * A week delivered with fewer than WEEK_VIDEOS usable videos (after re-attempts and the one top-up round)
 * is a broken promise: the owner gets an urgent "short week" alert, once per clinic and week. Nothing is
 * topped up automatically after that; the owner decides (admin requeue makes only the missing ones).
 */
export const SHORT_WEEK_ALERT_KEY = (clinicId: string, week: string) => `dv:ops:short-week:${clinicId}:${week}`;

export type WeekCtx = {
  jobId?: string;
  attemptsMade?: number;
  attempts?: number;
  /**
   * The job runs under the dentvid worker, whose "failed" handler
   * (stalled-week.ts handleFailedWeek) tells the owner about every final
   * failure of a week, knowing whether it queued the week once more. Then
   * runDentvidWeek sends no "week failed" email of its own: one failure, one
   * email (before, an exhausted week sent "week failed, retry it by hand"
   * and then "queued once more, no need to retry", and a failed extra run sent
   * "week failed" and "failed again"). Unset (a direct call): it alerts itself.
   */
  failedHandlerAlerts?: boolean;
};
export type WeekResult = { ready: number; flagged: number; rejected: number; toppedUp?: number; already?: number; translated?: number };

/** Videos a Starter week promises (web/src/lib/dentvid/week-job.ts WEEK_VIDEOS); a Practice week promises 7 (entitlements.ts). */
export const WEEK_VIDEOS = STARTER_WEEK_VIDEOS;

/** Usable generated videos the clinic already has for this week. Throws (transient) when it cannot be read. */
async function usableInWeek(db: SupabaseClient, clinicId: string, week: string): Promise<number> {
  const { count, error } = await db
    .from("dentvid_items")
    .select("id", { count: "exact", head: true })
    .eq("clinic_id", clinicId)
    .eq("kind", "generated")
    .eq("week_of", week)
    .in("status", ["ready", "flagged"]);
  if (error) throw new TransientWeekError(`the week's items could not be read (service unavailable): ${error.message}`);
  return count ?? 0;
}

/**
 * How many videos this run should make: what the job asked for, but never past the
 * promised week. A run that finds the week already (partly) made — a job re-run after
 * the worker died between storing the videos and finishing (BullMQ "stalled"), a
 * watchdog re-queue racing a slow first run, the Monday batch for a week the first-week
 * run already made — only makes what is missing, so a clinic never gets (and we never
 * pay for) the same week twice. A top-up (count = the missing ones) is unchanged.
 */
export function videosToMake(requested: number | undefined, already: number, weekSize: number = WEEK_VIDEOS): number {
  // A job asking for a whole week (every dispatcher sends 5, Starter's week, and jobs queued before
  // Practice grew to 7 do too) means the clinic's whole week; fewer is a top-up of that many.
  const asked = requested === undefined || requested >= WEEK_VIDEOS ? weekSize : requested;
  return Math.min(asked, Math.max(0, weekSize - Math.max(0, already)));
}

const usableRow = (r: ItemRow) => (r.status === "ready" || r.status === "flagged") && !!r.video_path;

/**
 * A paying clinic's week, made to heal itself before anyone is told:
 *  - each video that fails for a technical reason is re-attempted once (week.ts);
 *  - a finished video that fails to upload is uploaded once more;
 *  - fewer usable videos than promised (job.count, five) → extra topics top
 *    the week up to the promised count (one round, budgeted as a "topup" by
 *    the spend guard — refused, the week is delivered as it is); still fewer
 *    than WEEK_VIDEOS in the library afterwards → the owner gets an urgent "short week" alert;
 *  - nothing usable and the failures were technical → nothing is stored and
 *    the job fails with a transient error, so BullMQ runs it again later
 *    (WEEK_JOB_OPTS: 4 attempts, 2/4/8 min apart);
 *  - transient errors are retried, permanent ones are not (retry.ts).
 * While it retries the library says "taking a little longer"; when every
 * attempt failed it says "delayed, we're on it" and the owner gets one email.
 */
export async function runDentvidWeek(job: WeekJob, ctx: WeekCtx = {}): Promise<WeekResult> {
  const week = jobWeek(job);
  const last = isLastAttempt(ctx.attemptsMade ?? 0, ctx.attempts ?? 1);
  // Paid calls this run made (model calls that answered, narrations made): a refusal after any of
  // them is not "nothing was spent" (below).
  const run: RunSpend = { paid: 0 };
  try {
    const result = await makeWeek(job, ctx, week, run);
    // Videos were made: whatever refusal was remembered is over.
    if (result.ready + result.flagged > 0) for (const p of weekProviders()) await clearProviderDown(opsStore(), p);
    await setWeekDelay(job.clinicId, week, null);
    return result;
  } catch (e) {
    if (e instanceof SpendRefusedError) {
      // Parked: it runs by itself once the guard has room; the guard told the owner.
      await setWeekDelay(job.clinicId, week, "retrying");
      throw e;
    }
    const kind = classifyFailure(e);
    // A real call refused for a reason on our side: the next weeks stop before spending (provider-health.ts).
    if (!(e instanceof ProviderPreflightError)) await noteProviderRefused(opsStore(), providerOfError(e), e);
    if (providerRefused(e) && !(e instanceof TransientWeekError) && run.paid === 0) {
      // The provider refused the week's first call (out of credit, bad key):
      // nothing was spent, so the clinic's week budget is given back and its
      // retry after the outage is not refused by the spend guard.
      if (run.weekReserved) await spend.guard.release("week", job.clinicId, { week }).catch(() => false);
      // An extras run reserved only Practice: that goes back too, and it is parked as extras again.
      if (run.practiceReserved) await spend.guard.release("practice", job.clinicId).catch(() => false);
      // R2: parked like a pre-flight refusal, resumed once the free check passes, instead of
      // failing for good while the account is topped up (out of credit does not show on the free
      // check). Only when nothing was paid: a refusal after paid calls (the voice out of quota
      // mid-run while its free check still passes) keeps its spend on the guard and fails as
      // before, or every resume would pay again unseen (review #1). Capped (parkWeek).
      if (await parkWeek(ctx.jobId, { ...job, week }, "provider_down", run.extrasRun ? "practice" : undefined, { realCall: true })) {
        await setWeekDelay(job.clinicId, week, "retrying");
        throw new SpendRefusedError("provider_down", cleanError(e), true);
      }
    }
    if (kind === "transient" && !last) {
      logger.warn({ clinicId: job.clinicId, attempt: (ctx.attemptsMade ?? 0) + 1, err: (e as Error).message }, "dentvid: week failed — will retry");
      await setWeekDelay(job.clinicId, week, "retrying");
      throw e;
    }
    await setWeekDelay(job.clinicId, week, "delayed");
    if (ctx.failedHandlerAlerts) {
      // The worker's "failed" handler sends the one email for this failure (WeekCtx).
      logger.error({ clinicId: job.clinicId, week, kind, err: (e as Error).message }, "dentvid: week failed for good; the failed-job handler tells the owner");
    } else {
      await ownerAlert(
        alerts.weekFailed({
          clinic: await clinicRef(safeDb(), job.clinicId),
          week,
          attempts: (ctx.attemptsMade ?? 0) + 1,
          error: cleanError(e),
          permanent: kind === "permanent",
        }),
      ).catch(() => "failed");
    }
    // Permanent: tell BullMQ not to spend more attempts on it.
    if (kind === "permanent" && !(e instanceof UnrecoverableError)) throw new UnrecoverableError((e as Error).message);
    throw e;
  }
}

function safeDb(): SupabaseClient | null {
  try {
    return dentvidDb();
  } catch {
    return null;
  }
}

/**
 * Before a week spends anything: can the text provider and the ElevenLabs voice work (provider-health.ts: a refusal remembered from a real
 * call, else the free key check)? Replaceable in tests, which never reach the network.
 */
let preflightCheck: () => Promise<Preflight> = () => preflight(opsStore());
export function _setPreflight(fn: () => Promise<Preflight>): void {
  preflightCheck = fn;
}

/** The provider refused before the week started: nothing was spent; retried with backoff while the owner tops up. */
export class ProviderPreflightError extends TransientWeekError {}

/** Tries of one week video's narration before its render is given up (a TTS blip gets a second chance in place). */
export const NARRATION_TRIES = 2;
let narrationRetryMs = 5_000;

/**
 * A failure of the voice provider's own call (an HTTP error, a timeout, the
 * network: dental/elevenlabs.ts), which a second try a few
 * seconds later may get past. Anything else (the loudness pass or ffprobe
 * after the synthesis, a full disk, a missing key) is not tried again in
 * place: the voice may already have been paid for, and a second try would pay
 * for it again, unmetered (meterNarration runs only on success). week.ts still
 * re-attempts the topic once.
 */
const TTS_CALL_FAILED = /\btts (failed|timed out|returned no audio)\b|fetch failed|socket hang up|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|UND_ERR|\bterminated\b/i;
export function ttsCallFailed(e: unknown): boolean {
  return TTS_CALL_FAILED.test(`${(e as { message?: unknown } | null | undefined)?.message ?? ""}`);
}

/**
 * A week video's narration could not be made. The video is NOT rendered: week.ts
 * re-attempts the topic once (VIDEO_ATTEMPTS), then records it as a technical
 * rejection with no file, and a spare topic takes its place. Before, the render
 * went on without a voice: during a TTS outage every attempt rendered and
 * uploaded ten silent videos that were all rejected afterwards (about two
 * minutes of the one render slot each, and files no row pointed to).
 */
export class NarrationFailedError extends Error {}

/**
 * The clinic picked a voice that is not allowed for its language (a voice
 * since removed from the map, or another language's voice after a language
 * change): the language's default voice speaks and the video is made all the
 * same. Logged so the owner can see it; never a failed video.
 */
const voiceFallbackLog =
  (clinicId: string) =>
  (info: { language: string | undefined; rejected: string; used: string; gender: string }) =>
    logger.warn({ clinicId, ...info }, "dentvid: narrator voice not allowed for the language, used the language default");

/**
 * What one week run's narrations did: for the top-up decision (`failed`, a
 * script with no narration text included) and for the voice-down breaker
 * (voice-down.ts: `failedTopics`, failures of the voice only).
 */
type NarrationTally = VoiceTally & { failed: number };

/**
 * The video inspector for one job run (inspect/gate.ts, docs/VIDEO_INSPECTOR.md):
 * every render is inspected before it is stored, repaired where it can be, and
 * held with an owner alert when it is not clean. Claude only; a render the
 * inspector could not look at is held, never delivered unchecked.
 */
let inspectEnv: () => Record<string, string | undefined> = () => process.env;
let inspectDeps: Partial<Pick<ConstructorParameters<typeof VideoGate>[0], "evidence" | "inspect" | "api">> = {};
/** Tests: the inspector's environment and its evidence / model call. */
export function __setInspectorForTests(env?: Record<string, string | undefined>, deps: typeof inspectDeps = {}): void {
  inspectEnv = env ? () => env : () => process.env;
  inspectDeps = deps;
}
async function videoGate(db: SupabaseClient, clinicId: string, profile: ClinicProfile, o: { week?: string; hasLogo: boolean }): Promise<VideoGate> {
  const cfg = inspectConfig(inspectEnv(), (m) => logger.warn({ clinicId }, `dentvid: inspector ${m}`));
  return new VideoGate({
    cfg,
    api: () => anthropicApi(),
    clinic: cfg.mode === "off" ? { id: clinicId } : await clinicRef(db, clinicId),
    week: o.week,
    ctx: { clinicName: profile.name, country: profile.country, language: profile.language, hasLogo: o.hasLogo, ...(profile.brandColor ? { brandColor: profile.brandColor } : {}) },
    record: (usd, info) => recordInspectSpend(opsStore(), { usd, clinic: clinicId, ...info }),
    alert: (onceKey, a) => ownerAlertOnce(onceKey, 7 * 86_400, a),
    digest: (a) => ownerAlert(a),
    log: (msg, extra) => logger.info({ clinicId, ...extra }, `dentvid: ${msg}`),
    ...inspectDeps,
  });
}
const renderedOf = (res: { outputPath: string; footageIds: number[]; loudness?: { after: { I: number; TP: number } } }): Rendered => ({
  videoPath: res.outputPath,
  shownClips: res.footageIds,
  ...(res.loudness ? { loudness: { I: res.loudness.after.I, TP: res.loudness.after.TP } } : {}),
});
/** A render function for the inspector's repairs: each try writes its own file in `dir`. */
function rerenderIn(dir: string, base: Omit<Parameters<typeof renderPlan>[0], "plan" | "voiceoverSrc" | "workDir" | "outputPath">): CheckArgs["render"] {
  let n = 0;
  return async (plan: ScenePlan, voice: Voice) => renderedOf(await renderPlan({ ...base, plan, voiceoverSrc: voice.voiceoverPath, workDir: dir, outputPath: path.join(dir, `video-fix${++n}.mp4`) }));
}

/**
 * The narration for one week video; throws NarrationFailedError instead of returning a silent one.
 * A failed call to the voice provider is tried NARRATION_TRIES times in place (ttsCallFailed).
 */
async function narrateWeekVideo(plan: ScenePlan, dir: string, profile: ClinicProfile, topic: Topic, clinicId: string, tally: NarrationTally, week: string, /** A re-voice after the inspector: another sampling seed, or the same take would come back. */ reseed?: string): Promise<Narration> {
  let last: Error | undefined;
  for (let n = 1; n <= NARRATION_TRIES; n++) {
    try {
      const voice = await prepareNarration(plan, dir, profile.language, {
        ...clinicVoice(profile, process.env, voiceFallbackLog(clinicId), `${voiceSeedKey(clinicId, week)}${reseed ? `|${reseed}` : ""}`),
        // This loop is the retry (NARRATION_TRIES); one ElevenLabs call per pass.
        tries: 1,
        onMasterError: (e) => logger.warn({ err: e.message, topic: topic.title }, "dentvid: narration mastering failed, used the plain voice"),
      });
      await meterNarration(voice, clinicId, { topic: topic.title });
      if (!voice.voiceoverPath) {
        // No narration text at all (prepareVoiceover only returns no file then): a week video must speak.
        tally.failed++;
        throw new NarrationFailedError("narration failed: the script has no narration text");
      }
      tally.ok++;
      return voice;
    } catch (e) {
      if (e instanceof NarrationFailedError) throw e;
      last = e as Error;
      const again = n < NARRATION_TRIES && ttsCallFailed(e);
      logger.warn({ err: last.message, topic: topic.title, clinicId, try: n, again }, "dentvid: voiceover failed");
      if (!again) break;
      await new Promise((r) => setTimeout(r, narrationRetryMs));
    }
  }
  tally.failed++;
  tally.failedTopics.add(topic.title);
  throw new NarrationFailedError(`narration failed: ${last?.message ?? "unknown error"}`);
}

/**
 * Remove files this run uploaded that no stored row will point to (the week
 * stored nothing, or its clinic is gone). Only inside the owner's folder.
 * Never throws; returns how many keys it asked storage to remove.
 */
async function discardUploads(db: SupabaseClient, ownerId: string, keys: Iterable<string>, clinicId: string, why: string): Promise<number> {
  const own = [...new Set(keys)].filter((k) => ownedKey(k, ownerId));
  if (!own.length) return 0;
  const res = await Promise.resolve(db.storage.from(BUCKET).remove(own)).then(
    (r) => (r as { error?: { message?: string } | null })?.error ?? null,
    (e: Error) => ({ message: e.message }),
  );
  if (res) logger.error({ clinicId, keys: own.length, err: res.message }, `dentvid: uploaded files not removed (${why})`);
  else logger.warn({ clinicId, removed: own.length }, `dentvid: uploaded files removed (${why})`);
  return own.length;
}

/**
 * The week's "your videos are ready" email is OWED from just before its videos are stored until it
 * went out, was held for the clinic's morning, was handed to the mail queue, or was refused for
 * good (no address, a test account, nothing ready). makeWeek sends it after the second-language
 * versions, so a run that stopped in between (worker restart, a stalled job) stored the week and
 * never told the dentist: the next run of the week found it delivered (want 0) and returned. The
 * mark is what that run reads: it sends the email once (resumeReadyEmail). A week stored before
 * this mark existed has none, so an old week is never announced again.
 */
export const READY_OWED_KEY = (clinicId: string, week: string) => `dv:ready:owed:${clinicId}:${week}`;
/** Held by the one run that sends an owed email, so two runs of the week at once never send two. */
export const READY_RESUME_KEY = (clinicId: string, week: string) => `dv:ready:resume:${clinicId}:${week}`;
const READY_OWED_TTL_SEC = 14 * 86_400;
const READY_RESUME_TTL_SEC = 3_600;
type ReadyOwed = { batch?: boolean };
type ReadyOutcome = { sent: boolean; held: boolean; retryQueued?: boolean; retry?: boolean } | undefined;

/** Done with the email: sent, held, queued for a retry, or refused for good (never sent, never will be). */
const readySettled = (r: ReadyOutcome) => !!r && (r.sent || r.held || r.retryQueued === true || r.retry === false);

/**
 * Mark the week's ready email as owed, just before its videos are stored. Resolves to whether an
 * earlier run of the week left it owed already (its videos were stored and never announced).
 * Never throws: without the store (tests, CLI, Redis down) nothing is marked, as before.
 */
async function markReadyOwed(clinicId: string, week: string, batch: boolean): Promise<boolean> {
  const store = opsStore();
  if (!store) return false;
  try {
    const earlier = await store.get(READY_OWED_KEY(clinicId, week));
    await store.set(READY_OWED_KEY(clinicId, week), JSON.stringify({ batch } satisfies ReadyOwed), READY_OWED_TTL_SEC);
    return !!earlier;
  } catch (e) {
    logger.warn({ clinicId, week, err: (e as Error).message }, "dentvid: the ready email could not be marked as owed");
    return false;
  }
}

/** The email is done (settled): the mark goes. Otherwise it stays, and a later run of the week sends it. */
async function settleReadyOwed(clinicId: string, week: string, outcome: ReadyOutcome): Promise<void> {
  if (!readySettled(outcome)) {
    logger.warn({ clinicId, week }, "dentvid: the ready email did not go out and was not queued; a later run of the week sends it");
    return;
  }
  await opsStore()?.del(READY_OWED_KEY(clinicId, week)).catch(() => {});
}

/** The week's usable generated videos by status: what the ready email announces for the whole week. */
async function weekReadyCounts(db: SupabaseClient, clinicId: string, week: string): Promise<{ ready: number; flagged: number }> {
  const { data, error } = await db.from("dentvid_items").select("status").eq("clinic_id", clinicId).eq("kind", "generated").eq("week_of", week).in("status", ["ready", "flagged"]);
  if (error) throw new Error(`the week's videos could not be counted: ${error.message}`);
  const rows = (data ?? []) as { status?: string }[];
  return { ready: rows.filter((r) => r.status === "ready").length, flagged: rows.filter((r) => r.status === "flagged").length };
}

/**
 * A run of the week that found nothing to make: if an earlier run stored the week and stopped
 * before its "videos ready" email, send it now, exactly once. Only the run that claims the week
 * (READY_RESUME_KEY) sends; the mark goes once the email is settled (readySettled), and stays for
 * a later run when it is not (the web app or the email provider down and no mail queue).
 * Resolves to what happened, for the log and the tests. Never throws.
 */
export async function resumeReadyEmail(
  db: SupabaseClient,
  clinicId: string,
  week: string,
  batch: boolean,
  /** The run that sends it (runTag, H3): its own ready-email job id. */
  run?: string,
): Promise<"none" | "busy" | "sent" | "kept" | "nothing ready"> {
  const store = opsStore();
  if (!store) return "none";
  let claimed = false;
  try {
    if (!(await store.get(READY_OWED_KEY(clinicId, week)))) return "none";
    if (!(await store.setNx(READY_RESUME_KEY(clinicId, week), READY_RESUME_TTL_SEC))) return "busy";
    claimed = true;
    // Read again under the claim: a run that sent it meanwhile has cleared it.
    const raw = await store.get(READY_OWED_KEY(clinicId, week));
    if (!raw) return "none";
    let owed: ReadyOwed = {};
    try {
      owed = JSON.parse(raw) as ReadyOwed;
    } catch {
      owed = {};
    }
    const counts = await weekReadyCounts(db, clinicId, week);
    if (counts.ready + counts.flagged === 0) {
      await store.del(READY_OWED_KEY(clinicId, week));
      return "nothing ready";
    }
    const { data: clinic } = await db.from("dentvid_clinics").select("profile").eq("id", clinicId).maybeSingle();
    const profile = ((clinic as { profile?: { country?: string; timezone?: string } } | null)?.profile ?? {}) as { country?: string; timezone?: string };
    const out = await sendReadyAtCivilHour({
      clinicId,
      week,
      tz: clinicTimeZone(profile.country ?? "", profile.timezone),
      batch: typeof owed.batch === "boolean" ? owed.batch : batch,
      counts,
      // The run's own id (H3), no suffix: a retry of the same job that stalled after queueing its
      // email lands on that email's id and BullMQ ignores the second add (review #4).
      ...(run ? { run } : {}),
    });
    if (readySettled(out)) {
      await store.del(READY_OWED_KEY(clinicId, week));
      logger.info({ clinicId, week, ...counts, held: out?.held === true }, "dentvid: the ready email an earlier run of the week owed was sent");
      return "sent";
    }
    // Not settled: give the claim back so a later run of the week tries again.
    await store.del(READY_RESUME_KEY(clinicId, week)).catch(() => {});
    return "kept";
  } catch (e) {
    if (claimed) await store.del(READY_RESUME_KEY(clinicId, week)).catch(() => {});
    logger.warn({ clinicId, week, err: (e as Error).message }, "dentvid: the owed ready email could not be sent; a later run of the week tries again");
    return "kept";
  }
}

async function makeWeek(job: WeekJob, ctx: WeekCtx, week: string, run: RunSpend = { paid: 0 }): Promise<WeekResult> {
  const db = dentvidDb();
  const tier = await payingTier(db, job.clinicId, "week");
  if (tier === false) return { ready: 0, flagged: 0, rejected: 0 };
  // The plan decides the week's size (entitlements.ts): read now, so a downgrade counts from the next week.
  let weekSize = weekVideosFor(tier);
  const already = await usableInWeek(db, job.clinicId, week);
  let want = videosToMake(job.count, already, weekSize);
  if (want === 0) {
    logger.info({ clinicId: job.clinicId, week, already }, "dentvid: week already delivered — nothing to make");
    // Practice: a run that stopped after storing the week's videos and before their second-language
    // versions left those owed. Only the missing ones are made now; a complete week makes nothing.
    const translated = await resumeVersions(db, job.clinicId, week, tier).catch((e) => {
      logger.error({ clinicId: job.clinicId, week, err: (e as Error).message }, "dentvid: owed second-language versions could not be made");
      return 0;
    });
    // A run that stopped after storing the week also never sent its "videos ready" email: send it now, once.
    await resumeReadyEmail(db, job.clinicId, week, job.batch === true, runTag(job, week, ctx));
    return { ready: 0, flagged: 0, rejected: 0, already, ...(translated !== undefined ? { translated } : {}) };
  }
  // Fail fast, before the budget and before any paid call, when the provider is known to refuse
  // (out of credit, bad key): the clinic sees "taking a little longer", the owner gets one urgent alert.
  const pre = await preflightCheck().catch(() => ({ ok: true }) as Preflight);
  if (!pre.ok) {
    await ownerAlert(alerts.providerDown({ provider: pre.provider, reason: pre.reason, when: "preflight", clinic: await clinicRef(db, job.clinicId), week })).catch(() => "failed");
    const detail = `preflight: ${pre.provider} refuses (${pre.reason}); nothing was spent`;
    // R2: parked and resumed once the pre-flight passes (park.ts), like a spend-guard refusal. Before,
    // the week burnt its 4 attempts in ~14 minutes against a refusal remembered for 6 hours.
    if (await parkWeek(ctx.jobId, { ...job, week }, "provider_down")) throw new SpendRefusedError("provider_down", detail, true);
    throw new ProviderPreflightError(detail);
  }
  // A Practice week's parked extras (R3) run under their own job id: they reserve only the Practice
  // budget. Before, that run reserved a whole week too and, refused again, returned without giving
  // it back, so each 15-minute resume leaked a week into the guard's counters (review #3).
  const extrasRun = ctx.jobId !== undefined && ctx.jobId === extrasJobId(job.clinicId, week);
  const promised = weekSize;
  let downgrade: { reason: string; parked: boolean } | null = null;
  let extras = weekSize > WEEK_VIDEOS || tier === "practice";
  if (extrasRun) {
    if (!extras) return { ready: 0, flagged: 0, rejected: 0, already }; // moved to Starter: nothing owed
    const d = await spend.guard.reserve("practice", job.clinicId);
    if (!d.ok) {
      const parked = await parkWeek(ctx.jobId, { clinicId: job.clinicId, count: WEEK_VIDEOS, week, ...(job.batch ? { batch: true } : {}) }, d.reason, "practice");
      logger.warn({ clinicId: job.clinicId, week, reason: d.reason, parked }, "dentvid: Practice extras refused again by the spend guard; still parked");
      return { ready: 0, flagged: 0, rejected: 0, already };
    }
    run.extrasRun = true;
    run.practiceReserved = true;
    // Only the extras, on the Practice budget (re-review): at most the promised size minus a Starter
    // week (2 videos, and their second-language versions). Videos missing from the Starter part are
    // the week's own business, on the week budget (its top-up, the thin-week alert, the delivery
    // watchdog's re-run); made here they would be paid from the Practice reservation unseen.
    const extrasOwed = Math.max(0, promised - Math.max(already, WEEK_VIDEOS));
    if (want > extrasOwed) {
      logger.warn({ clinicId: job.clinicId, week, already, want, extrasOwed }, "dentvid: extras run made only the Practice extras; the Starter part of the week is short and stays with the week's own path");
      want = extrasOwed;
    }
    if (want === 0) {
      await spend.guard.release("practice", job.clinicId).catch(() => false);
      run.practiceReserved = false;
      return { ready: 0, flagged: 0, rejected: 0, already };
    }
  } else {
    // Budget first: nothing below may call a paid API before this passes. Counted against the
    // Monday this week delivers, not the week the job runs in (the batch runs the Saturday before).
    await reserveOrPark("week", { ...job }, ctx.jobId, week);
    run.weekReserved = true;
  }
  // Practice: its two extra videos and the second-language versions are budgeted on top. Refused,
  // the week is still made at Starter's size, with no second language for now (R3): the thin-week
  // alert counts against the promised size, the week is marked downgraded (DOWNGRADED_WEEK_KEY and
  // the ready email's `downgraded`), and the extras are parked under their own job id and made by
  // themselves once the guard has room (resumeParked; the run makes only what the week misses).
  if (extras && !extrasRun) {
    const d = await spend.guard.reserve("practice", job.clinicId);
    if (d.ok) run.practiceReserved = true;
    if (!d.ok) {
      extras = false;
      weekSize = WEEK_VIDEOS;
      want = videosToMake(job.count, already, weekSize);
      const parked = await parkWeek(extrasJobId(job.clinicId, week), { clinicId: job.clinicId, count: WEEK_VIDEOS, week, ...(job.batch ? { batch: true } : {}) }, d.reason, "practice");
      downgrade = { reason: d.reason, parked };
      logger.warn({ clinicId: job.clinicId, reason: d.reason, parked }, "dentvid: Practice extras refused by the spend guard; making a Starter-size week, the extras follow");
      await alertRefusal(spend.guard, { op: "practice", clinicId: job.clinicId, reason: d.reason, detail: d.detail, parked }, spend.alert).catch(() => false);
      if (want === 0) {
        // Nothing to make: the week's reservation goes back (review #3).
        await spend.guard.release("week", job.clinicId, { week }).catch(() => false);
        run.weekReserved = false;
        logger.info({ clinicId: job.clinicId, week, already }, "dentvid: week already has a Starter week's videos — nothing to make");
        await resumeReadyEmail(db, job.clinicId, week, job.batch === true, runTag(job, week, ctx));
        return { ready: 0, flagged: 0, rejected: 0, already };
      }
    }
  }
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-week-"));
  try {
    // A logo file reported missing (or a decode interrupted) stops the week as transient until its last attempt (LoadClinicOpts.willRetry).
    const lastTry = isLastAttempt(ctx.attemptsMade ?? 0, ctx.attempts ?? 1);
    const { ownerId, profile, logoPath, logoStyle } = await loadClinic(db, job.clinicId, workDir, { alertAs: "week", willRetry: !lastTry }).catch(async (e) => {
      // The logo could not be had: nothing was spent, the budget goes back, the queue retries the week.
      if (isLogoStop(e)) {
        if (run.weekReserved) await spend.guard.release("week", job.clinicId, { week }).catch(() => false);
        if (extras) await spend.guard.release("practice", job.clinicId).catch(() => false);
        run.weekReserved = false;
        run.practiceReserved = false;
      }
      throw e;
    });
    // Practice: every usable video of this run is made again in the clinic's second language (entitlements.ts).
    const owedLanguage = weekSecondLanguage(tier, profile);
    const second = extras ? owedLanguage : null;
    // The clinic's last 200 items, newest weeks first: titles for the repeat
    // filter, and topic + week for the strategist's memory (services covered
    // lately, recent hooks and their shapes — dental/memory.ts). Before, only
    // titles were read (in no particular order), so the memory saw no hooks,
    // services or dates at all. The dentist's decisions come along (approval,
    // the decline note, when it was decided, the posted tick) so the planner
    // learns from them, and the plan's photos for the week's variety. A
    // database without posted_at (0012) still reads the decisions (0001);
    // only if that fails too does it fall back to the bare columns: a week is
    // never planned without its history.
    const pastQuery = (cols: string) => db.from("dentvid_items").select(cols).eq("clinic_id", job.clinicId).order("week_of", { ascending: false }).limit(200);
    const DECIDED = "title, topic, week_of, status, approval, approval_note, updated_at, backgrounds:plan->backgrounds, footageIds:plan->footageIds";
    let read = await pastQuery(`${DECIDED}, posted_at`);
    if (read.error) {
      logger.warn({ clinicId: job.clinicId, err: read.error.message }, "dentvid: history without the posted tick");
      read = await pastQuery(DECIDED);
    }
    if (read.error) {
      logger.warn({ clinicId: job.clinicId, err: read.error.message }, "dentvid: history without the dentist's decisions");
      read = await pastQuery("title, topic, week_of, status");
    }
    const past = read.data;
    const pastRows = (past ?? []) as PastItemRow[];
    const history = historyFromRows(pastRows);
    const ids = { clinicId: job.clinicId, ownerId };
    // Subtitle cues of each rendered file, from its own narration (dental/subtitles.ts).
    const subtitlesByFile = new Map<string, Subtitles>();
    // The clinic's suggested topics, planned first (topic-requests.ts); [] without 0025.
    // "Who chooses the topics?" (topic-prefs.ts): three of them when DentVideo chooses, up to five when
    // the clinic does, never more than this run makes. The default without 0039. No extra paid call either way.
    const topicPrefs = await loadTopicPrefs(db, job.clinicId);
    const requests = await loadPendingRequests(db, job.clinicId, requestLimit(topicPrefs.mode, want));
    let refused: RequestRefusal[] = [];
    // Every narration of this run: none made and some failed means the voice is down for now.
    const narration: NarrationTally = { ok: 0, failed: 0, failedTopics: new Set() };
    // The voice-down breaker (voice-down.ts): once the narration failed for two topics and worked
    // for none, the run's model client refuses every further call, so no more scripts are paid for.
    let breakerLogged = false;
    const voiceIsDown = () => {
      const down = runVoiceDown(narration);
      if (down && !breakerLogged) {
        breakerLogged = true;
        logger.warn({ clinicId: job.clinicId, topics: [...narration.failedTopics] }, "dentvid: the voice is down for this run; the topics still to go are skipped without paid calls");
      }
      return down;
    };
    // Every storage key this run uploaded (videos, thumbnails, and the files of silent renders,
    // which rows.ts names only in the owner's error): removed again when no row will point to them.
    const uploaded: string[] = [];

    // The video inspector (inspect/gate.ts): every render is checked before it is stored.
    const gate = await videoGate(db, job.clinicId, profile, { week, hasLogo: !!logoPath });
    const weekDeps: WeekDeps = {
          client: gatedClient(countPaid(textClient(), run), voiceIsDown),
          log: (msg, extra) => logger.info({ clinicId: job.clinicId, ...extra }, `dentvid: ${msg}`),
          searches: (p) => patientSearches(p.services, p.language, p.country),
          // A topic the breaker skipped is not a render failure (the error-spike alert counts those).
          onVideoError: (e) => (isVoiceDownSkip(e) ? undefined : noteRenderFailure(e).catch(() => {})),
          render: async (plan, topic) => {
            // A script that got here without a model call (all of them caught) is not voiced either.
            if (voiceIsDown()) throw new VoiceDownError();
            const dir = await fs.mkdtemp(path.join(workDir, "v-"));
            // No voice, no render: a silent video is never made (NarrationFailedError).
            const voice = await narrateWeekVideo(plan, dir, profile, topic, job.clinicId, narration, week);
            run.paid++;
            const how = { pexelsApiKey: process.env.PEXELS_API_KEY, concurrency: renderConcurrency(), logoSrc: logoPath, logoStyle };
            const res = await renderPlan({ ...how, plan: voice.plan, voiceoverSrc: voice.voiceoverPath, workDir: dir, outputPath: path.join(dir, "video.mp4") });
            // Inspected, and repaired where it can be. A video that is not clean is still returned here
            // (throwing would pay for the topic's script and voice again); gate.settle holds it.
            const seen = await gate.check({
              topic,
              plan: voice.plan,
              voice,
              rendered: renderedOf(res),
              workDir: dir,
              originalSeconds: plan.scenes.map((sc) => sc.seconds),
              render: rerenderIn(dir, how),
              // The one paid repair: the narration made again with another seed (metered like any narration).
              revoice: async (p) => {
                const v = await narrateWeekVideo(p, await fs.mkdtemp(path.join(dir, "rv-")), profile, topic, job.clinicId, narration, week, "rv1");
                run.paid++;
                await recordInspectSpend(opsStore(), { usd: ttsCostUsd(v.ttsChars ?? 0), clinic: job.clinicId, topic: topic.title, kind: "revoice" });
                return { voice: v, plan: v.plan, usd: ttsCostUsd(v.ttsChars ?? 0) };
              },
              otherPhotos: (p) => otherPhotos(p, topic, `${job.clinicId}:${week}:${topic.title}:inspect`, voice.voiceSeconds ?? 30),
            });
            const subs = narrationSubtitles({ ...voice, ...seen.voice, plan: seen.plan }, profile.language);
            if (subs) subtitlesByFile.set(seen.rendered.videoPath, subs);
            return seen.rendered.videoPath;
          },
    };
    const produce = async (count: number, avoidTitles: string[], history: PastTopic[], withRequests = false) =>
      gate.settle(
        await produceWeek(
        weekDeps,
        profile,
        {
          count,
          avoidTitles,
          history,
          // What the clinic asked to leave out applies to every round of the week (the top-up too).
          ...(topicPrefs.avoid.length ? { avoidTopics: topicPrefs.avoid } : {}),
          ...(withRequests && requests.length ? { requests: requests.map((r) => r.text), onRefused: (r: RequestRefusal[]) => (refused = r) } : {}),
        },
        ),
        // A text finding: the writer and both reviewers again, with the inspector's note, on the version it saw.
        (pkg, note) =>
          produceVideo(weekDeps, profile, pkg.topic, new Set(), undefined, {
            note,
            presets: [],
            base: { scenes: pkg.plan.scenes, voiceover: pkg.plan.voiceover, ...(pkg.plan.backgrounds !== undefined ? { backgrounds: pkg.plan.backgrounds } : {}), ...(pkg.plan.theme !== undefined ? { theme: pkg.plan.theme } : {}) },
          }),
      );

    // Each made video's place in the week (videos already in the library first), so
    // the post kits' closing lines rotate across the week instead of by a hash (KM-112).
    let slot = already;
    const toRows = async (pkgs: VideoPackage[]): Promise<ItemRow[]> => {
      const rows: ItemRow[] = [];
      for (const pkg of pkgs) {
        if (pkg.status === "ready" && pkg.videoPath) {
          const stored = await storeWithRetry(db, ownerId, pkg.videoPath);
          // The ready-to-paste Instagram / Shorts texts (post-kit.ts: deterministic, no model call).
          if (stored) {
            const row: ItemRow = withPostKit(rowFromPackage(pkg, ids, stored), profile, { index: slot++, week });
            uploaded.push(stored.videoPath);
            if (stored.thumbPath) {
              // A render rows.ts turned away (silent despite a voice) keeps its video for the owner,
              // named in the row's error; its thumbnail is on no row and named nowhere, so it goes now.
              if (row.video_path) uploaded.push(stored.thumbPath);
              else await discardUploads(db, ownerId, [stored.thumbPath], job.clinicId, "the thumbnail of a render that was turned away");
            }
            const subs = subtitlesByFile.get(pkg.videoPath);
            if (subs) row.subtitles = subs;
            // A suggested topic's video gets its id now, so the suggestion can point to it.
            if ((pkg.topic as { request?: number }).request !== undefined) row.id = randomUUID();
            rows.push(row);
          }
          // A video we could not store is not shown as a card that never loads.
          else rows.push(rowFromPackage({ status: "rejected", topic: pkg.topic, stage: "copy", reasons: [], error: "could not store the video file" }, ids));
        } else {
          rows.push(rowFromPackage(pkg, ids));
        }
      }
      return rows;
    };

    const avoid = pastRows.map((p) => p.title).filter((t): t is string => typeof t === "string");
    const rows: ItemRow[] = [];
    let toppedUp = 0;
    const usable = () => rows.filter(usableRow).length;
    let topupNote: string | null = null;
    try {
      rows.push(...(await toRows(await produce(want, avoid, history, true))));

      // Top-up: a week short of the promised count (topics the reviewers turned
      // down) gets extra topics for the missing ones — one round, within the
      // spend guard's caps.
      const voiceDown = narration.ok === 0 && narration.failed > 0;
      if (usable() < want && voiceDown) {
        // No voice could be made for any video of this run: extra topics would only pay for
        // scripts that cannot be narrated either. The week is retried later instead.
        logger.warn({ clinicId: job.clinicId, narrationFailures: narration.failed }, "dentvid: no top-up, the narration failed for every video");
        topupNote = "no extra topics: the narration could not be made for any video in this run";
      } else if (usable() < want) {
        const d = await spend.guard.reserve("topup", job.clinicId);
        if (d.ok) {
          // This week's usable videos count as history too, so the top-up neither repeats them nor piles onto their services.
          const thisWeek = historyFromRows(rows.filter(usableRow).map((r) => { const plan = r.plan as { backgrounds?: unknown; footageIds?: unknown } | null | undefined; return { title: r.title, topic: r.topic, week_of: week, status: r.status, backgrounds: plan?.backgrounds, footageIds: plan?.footageIds }; }));
          const extra = await produce(want - usable(), [...avoid, ...rows.map((r) => r.title)], [...history, ...thisWeek]).catch((e) => {
            logger.warn({ clinicId: job.clinicId, err: (e as Error).message }, "dentvid: top-up failed");
            topupNote = `extra topics could not be made: ${cleanError(e)}`;
            return [] as VideoPackage[];
          });
          const more = await toRows(extra);
          toppedUp = more.filter(usableRow).length;
          rows.push(...more);
          logger.info({ clinicId: job.clinicId, toppedUp }, "dentvid: week topped up");
        } else {
          logger.warn({ clinicId: job.clinicId, reason: d.reason }, "dentvid: top-up refused by the spend guard");
          topupNote = `no extra topics: the spend guard refused the top-up (${d.reason})`;
        }
      }

      const technical = rows.filter((r) => r.status === "rejected" && r.error);
      if (usable() === 0 && technical.length > 0) {
        // Nothing to show and it was not the reviewers: store nothing, run again later.
        // Topics the voice-down breaker skipped say nothing about why: the owner reads the real errors.
        const real = technical.filter((r) => !isVoiceDownSkip(r.error));
        const notTried = technical.filter((r) => isVoiceDownSkip(r.error) && !narration.failedTopics.has(r.title ?? "")).length;
        const detail =
          real.length < technical.length
            ? `the narration failed for ${narration.failedTopics.size} topics, last: ${(real.at(-1) ?? technical.at(-1))!.error}; ${notTried} more topics skipped with no paid call once the voice was found down`
            : `${technical.length} technical failures; last: ${technical.at(-1)!.error}`;
        // Every video was refused by the provider (out of credit mid-week): retrying in minutes would not help.
        if (real.length && real.every((r) => providerRefused({ message: r.error }))) throw new Error(`zero usable videos — the AI provider refused (${detail})`);
        throw new TransientWeekError(`zero usable videos (${detail})`);
      }
      if (usable() === 0 && already === 0) {
        // B1: the review turned down every topic, the top-up's too. Before, those rejected rows were
        // stored and the week counted as made: the clinic got nothing, no email and no alert. Now
        // nothing is stored and the week is retried (new topics); after its last attempt the owner
        // is told (runDentvidWeek / stalled-week.ts) and the delivery watchdog sees it as late.
        const turned = rows.filter((r) => r.status === "rejected").length;
        throw new TransientWeekError(`zero usable videos: the review turned down all ${turned} topics of this run (top-up included)`);
      }
    } catch (e) {
      // Nothing of this run will be stored (zero usable videos, or an error before the insert):
      // no row will point to what it uploaded, silent renders included, so it goes again.
      await discardUploads(db, ownerId, uploaded, job.clinicId, "the week stored nothing");
      throw e;
    }

    // Stamped with the week the job was queued for, not the day it happens to run (a Sunday job finishing Monday).
    for (const r of rows) r.week_of = week;
    // A second-language version points to its video: the videos get their ids now, and each one
    // records that it is owed a version in this language, in the same insert. A run that stops
    // before the versions (worker restart, stalled job) leaves them owed, and the next run of the
    // week makes exactly those (owedVersions), never one twice.
    // A downgraded Practice week (R3) marks its videos too: the extras run, or any later run of the
    // week (resumeVersions), makes their versions once the guard has room.
    const mark = second ?? (downgrade ? owedLanguage : null);
    if (mark)
      for (const r of rows)
        if (usableRow(r) && r.kind === "generated") {
          r.id ??= randomUUID();
          r.topic = { ...(r.topic as Record<string, unknown>), secondLanguage: mark };
        }
    // From here the dentist is owed the "videos ready" email until it is settled (resumeReadyEmail).
    const earlierOwed = await markReadyOwed(job.clinicId, week, job.batch === true);
    try {
      await insert(db, rows);
    } catch (e) {
      // Deleted mid-run (account deletion): its account's files were removed at deletion, so the
      // videos this run just uploaded would outlive it. Compensate: remove every file this run
      // uploaded (also a silent render's, which no video_path names), make nothing.
      if (await clinicGone(db, job.clinicId).catch(() => false)) {
        const removed = await discardUploads(db, ownerId, uploaded, job.clinicId, "the clinic was deleted during its week");
        await opsStore()?.del(READY_OWED_KEY(job.clinicId, week)).catch(() => {});
        logger.warn({ clinicId: job.clinicId, removed }, "dentvid: clinic deleted during its week — uploaded files removed, nothing stored");
        return { ready: 0, flagged: 0, rejected: 0 };
      }
      // Any other insert failure keeps the files: the insert may have reached the database
      // before the error came back, and a row pointing to a removed file is worse than a stray file.
      throw e;
    }
    // What became of the clinic's suggestions (used, refused with a reason, or still pending).
    if (requests.length) {
      const outcomes = requestOutcomes(requests, rows, refused, week);
      if (outcomes.length) await saveOutcomes(db, job.clinicId, outcomes);
      logger.info({ clinicId: job.clinicId, suggestions: requests.length, outcomes: outcomes.map((o) => o.status) }, "dentvid: topic suggestions");
    }
    // The first-language videos are stored: only now the second-language versions, so none of their
    // failures (a review refusal, the voice, a render, a database without 0031) can cost the week.
    let translated: number | undefined;
    // This run's videos, and any an earlier run of the week stored but did not make a version of.
    const thisRun = rows.filter((r) => usableRow(r) && r.kind === "generated");
    if (second) {
      translated = await makeTranslations({
        db,
        clinicId: job.clinicId,
        ownerId,
        week,
        profile,
        language: second,
        sources: await owedVersions(db, job.clinicId, week, second, thisRun).catch(() => thisRun),
        renderWith: { workDir, logoPath, logoStyle },
      }).catch((e) => {
        logger.error({ clinicId: job.clinicId, week, err: (e as Error).message }, "dentvid: second-language versions failed");
        return 0;
      });
    }
    const count = (s: ItemRow["status"]) => rows.filter((r) => r.status === s).length;
    const result = { ready: count("ready"), flagged: count("flagged"), rejected: count("rejected"), toppedUp, ...(translated !== undefined ? { translated } : {}) };
    // The promise is the plan's week (five, seven on Practice), also when the extras were refused
    // (R3: `promised`): count what the library now holds for the week (earlier runs included).
    const delivered = already + usable();
    if (delivered < promised) {
      const missing = promised - delivered;
      const reasons = rows
        .filter((r) => !usableRow(r))
        .map((r) => `${r.title ?? "untitled"}: ${r.error ? cleanError(r.error) : r.findings.map(reasonText).join("; ") || "rejected by review"}`);
      if (topupNote) reasons.push(topupNote);
      if (downgrade) for (let i = 1; i <= promised - weekSize; i++) reasons.push(`Practice extra video ${i}: not made, the spend guard refused the Practice extras (${downgrade.reason})`);
      while (reasons.length < missing) reasons.push("no video was attempted for this slot");
      await ownerAlertOnce(
        SHORT_WEEK_ALERT_KEY(job.clinicId, week),
        14 * 86_400,
        alerts.thinWeek({
          clinic: await clinicRef(db, job.clinicId),
          week,
          usable: delivered,
          wanted: promised,
          reasons,
          ...(downgrade ? { downgrade: { ...downgrade, language: owedLanguage } } : {}),
        }),
      ).catch(() => "failed");
    }
    // The downgrade the web reads (DOWNGRADED_WEEK_KEY): set while the week is short of its plan's
    // size because of it, gone once a later run filled it.
    const downgraded: WeekDowngrade | undefined = downgrade ? { promised, made: delivered, secondLanguage: owedLanguage, reason: downgrade.reason } : undefined;
    if (downgraded) await opsStore()?.set(DOWNGRADED_WEEK_KEY(job.clinicId, week), JSON.stringify(downgraded), 14 * 86_400).catch(() => {});
    else if (delivered >= promised) await opsStore()?.del(DOWNGRADED_WEEK_KEY(job.clinicId, week)).catch(() => {});
    // The dentist hears about it — they should not have to keep checking —
    // at a civil hour of their own morning (notify.ts). When an earlier run of the week stored
    // videos and stopped before telling the dentist, the email counts the whole week, not this run.
    const counts = earlierOwed
      ? await weekReadyCounts(db, job.clinicId, week).catch(() => ({ ready: result.ready, flagged: result.flagged }))
      : { ready: result.ready, flagged: result.flagged };
    const mailed = await sendReadyAtCivilHour({
      clinicId: job.clinicId,
      week,
      tz: clinicTimeZone(profile.country, (profile as { timezone?: string }).timezone),
      batch: job.batch === true,
      counts: downgraded ? { ...counts, downgraded } : counts,
      run: runTag(job, week, ctx),
    });
    await settleReadyOwed(job.clinicId, week, mailed);
    return result;
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/** A version the reviewers turned down: not made again by a later run of the same week (it would be paid for twice). */
const DECLINED_VERSION_KEY = (clinicId: string, week: string, sourceId: string) => `dv:practice:declined:${clinicId}:${week}:${sourceId}`;

/**
 * The week's videos that are owed a second-language version in `language` and have none:
 * every usable generated video of the week stored with `topic.secondLanguage` = the language
 * (makeWeek marks them in the insert), plus `thisRun` (just stored), minus those that already
 * have a stored version in that language and those whose version the reviewers turned down.
 * Unreadable (Liman down): only `thisRun`, as before; the next run of the week tries again.
 */
export async function owedVersions(db: SupabaseClient, clinicId: string, week: string, language: string, thisRun: ItemRow[] = []): Promise<ItemRow[]> {
  const { data, error } = await db
    .from("dentvid_items")
    .select("id, title, topic, plan, copy, status, video_path, kind")
    .eq("clinic_id", clinicId)
    .eq("week_of", week)
    .in("kind", ["generated", "translation"]);
  if (error) logger.warn({ clinicId, week, err: error.message }, "dentvid: the week's versions could not be read; only this run's videos get one");
  const stored = (error ? [] : ((data ?? []) as ItemRow[])).filter((r) => r && typeof r.id === "string");
  const topicOf = (r: ItemRow) => (r.topic ?? {}) as { secondLanguage?: unknown; translationOf?: unknown; language?: unknown };
  const made = new Set(stored.filter((r) => r.kind === "translation" && topicOf(r).language === language).map((r) => topicOf(r).translationOf));
  const owed = new Map<string, ItemRow>();
  for (const r of [...thisRun, ...stored.filter((r) => r.kind === "generated" && usableRow(r) && topicOf(r).secondLanguage === language)])
    if (r.id && !made.has(r.id) && !owed.has(r.id)) owed.set(r.id, r);
  const store = opsStore();
  const out: ItemRow[] = [];
  for (const r of owed.values()) {
    const declined = store ? await store.get(DECLINED_VERSION_KEY(clinicId, week, r.id!)).catch(() => null) : null;
    if (!declined) out.push(r);
  }
  return out;
}

/**
 * A Practice week whose videos are all stored (want 0): make the second-language versions an
 * earlier run of the week left owed, and nothing else. Starter, a clinic without a second
 * language and a complete week return at once, before any paid call or budget. The spend guard
 * reserves the Practice extras as for a full run; refused, nothing is made.
 * Resolves to how many versions were stored (undefined: none were owed).
 */
async function resumeVersions(db: SupabaseClient, clinicId: string, week: string, tier: string | null): Promise<number | undefined> {
  if (!secondLanguageIncluded(tier)) return undefined;
  // Owed in any language first (no profile needed): a complete week stops here, having read one query.
  const marked = await owedVersionsAnyLanguage(db, clinicId, week);
  if (!marked) return undefined;
  const pre = await preflightCheck().catch(() => ({ ok: true }) as Preflight);
  if (!pre.ok) {
    logger.warn({ clinicId, week, provider: pre.provider }, "dentvid: owed second-language versions wait: the provider refuses");
    return 0;
  }
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-versions-"));
  try {
    const { ownerId, profile, logoPath, logoStyle } = await loadClinic(db, clinicId, workDir, { alertAs: "week", retryInterruptedDecode: true });
    const language = weekSecondLanguage(tier, profile);
    if (!language) return undefined;
    const sources = await owedVersions(db, clinicId, week, language);
    if (!sources.length) return undefined;
    const d = await spend.guard.reserve("practice", clinicId);
    if (!d.ok) {
      logger.warn({ clinicId, week, reason: d.reason, owed: sources.length }, "dentvid: owed second-language versions refused by the spend guard");
      await alertRefusal(spend.guard, { op: "practice", clinicId, reason: d.reason, detail: d.detail, parked: false }, spend.alert).catch(() => false);
      return 0;
    }
    logger.info({ clinicId, week, language, owed: sources.length }, "dentvid: making the second-language versions an earlier run left owed");
    return await makeTranslations({ db, clinicId, ownerId, week, profile, language, sources, renderWith: { workDir, logoPath, logoStyle } });
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Whether any stored video of the week is owed a version in the language it was marked with. */
async function owedVersionsAnyLanguage(db: SupabaseClient, clinicId: string, week: string): Promise<boolean> {
  const { data, error } = await db
    .from("dentvid_items")
    .select("id, topic, status, video_path, kind")
    .eq("clinic_id", clinicId)
    .eq("week_of", week)
    .in("kind", ["generated", "translation"]);
  if (error) throw new Error(`the week's versions could not be read: ${error.message}`);
  const rows = ((data ?? []) as ItemRow[]).filter((r) => r && typeof r.id === "string");
  const topicOf = (r: ItemRow) => (r.topic ?? {}) as { secondLanguage?: unknown; translationOf?: unknown; language?: unknown };
  const made = new Set(rows.filter((r) => r.kind === "translation").map((r) => `${topicOf(r).translationOf}:${topicOf(r).language}`));
  return rows.some((r) => r.kind === "generated" && usableRow(r) && typeof topicOf(r).secondLanguage === "string" && !made.has(`${r.id}:${topicOf(r).secondLanguage}`));
}

/** The text client the second-language versions use (replaceable in tests, which never reach the network). */
let translationClient: () => ReturnType<typeof textClient> = () => textClient();
export function _setTranslationClient(fn: () => ReturnType<typeof textClient>): void {
  translationClient = fn;
}

/**
 * Practice: each usable first-language video of this run, made again in the clinic's
 * second language (dental/translate.ts), stored as its own item (kind "translation",
 * topic.translationOf = the video's id, topic.language = the language) in the same week.
 * Each version stands alone: a review refusal, a voice or render failure, a failed
 * upload or insert costs that version only, and leaves no file behind. The owner hears
 * of the ones not made (one email per clinic and week). Resolves to how many were stored.
 */
async function makeTranslations(a: {
  db: SupabaseClient;
  clinicId: string;
  ownerId: string;
  week: string;
  profile: ClinicProfile;
  language: string;
  sources: ItemRow[];
  renderWith: { workDir: string; logoPath?: string; logoStyle?: LogoStyle };
}): Promise<number> {
  const { db, clinicId, ownerId, week, profile, language } = a;
  if (!a.sources.length) return 0;
  const ids = { clinicId, ownerId };
  const voiced = secondProfile(profile, language);
  // Its own voice-down breaker: two versions that could not be voiced stop the rest before they pay for text.
  const tally: NarrationTally = { ok: 0, failed: 0, failedTopics: new Set() };
  const down = () => runVoiceDown(tally);
  const notMade: string[] = [];
  let made = 0;
  for (const src of a.sources) {
    // The "owed a version" mark belongs to the first-language video, not to its version.
    const { secondLanguage: _owed, ...topic } = src.topic as Topic & { secondLanguage?: string };
    const plan = src.plan as Parameters<typeof produceTranslation>[3]["plan"] | undefined;
    const copy = src.copy as (PostCopy & { post?: unknown }) | undefined;
    if (!src.id || !plan || !copy?.caption) {
      // H2: owed but not makeable (a row stored without its id, plan or caption): named for the
      // owner like any version not made, instead of silently skipped.
      notMade.push(`${src.title ?? "untitled"}: the stored video has no ${!src.id ? "id" : !plan ? "plan" : "caption"} to make a version from`);
      continue;
    }
    const uploaded: string[] = [];
    let subs: Subtitles | undefined;
    try {
      if (down()) throw new VoiceDownError();
      const pkg = await produceTranslation(
        {
          client: gatedClient(translationClient(), down),
          log: (msg, extra) => logger.info({ clinicId, language, ...extra }, `dentvid: ${msg}`),
          render: async (p, t) => {
            if (down()) throw new VoiceDownError();
            const dir = await fs.mkdtemp(path.join(a.renderWith.workDir, "t-"));
            const voice = await narrateWeekVideo(p, dir, voiced, t, clinicId, tally, week);
            const how = { pexelsApiKey: process.env.PEXELS_API_KEY, concurrency: renderConcurrency(), logoSrc: a.renderWith.logoPath, logoStyle: a.renderWith.logoStyle };
            const res = await renderPlan({ ...how, plan: voice.plan, voiceoverSrc: voice.voiceoverPath, workDir: dir, outputPath: path.join(dir, "video.mp4") });
            // Inspected in its own language; not clean means this version is not made (the owner is told).
            const gate = await videoGate(db, clinicId, voiced, { week, hasLogo: !!a.renderWith.logoPath });
            const seen = await gate.mustBeClean({ topic: t, plan: voice.plan, voice, rendered: renderedOf(res), workDir: dir, render: rerenderIn(dir, how) }, `${language} version`);
            subs = narrationSubtitles({ ...voice, plan: seen.plan }, language);
            return seen.rendered.videoPath;
          },
        },
        profile,
        language,
        { topic, plan, copy: { caption: copy.caption, hashtags: copy.hashtags ?? [] } },
      );
      if (pkg.status !== "ready") {
        notMade.push(`${src.title}: turned down by review (${pkg.reasons.slice(0, 2).join("; ") || "no reason given"})`);
        // Not owed any more: a later run of the week does not pay for it again.
        await opsStore()?.set(DECLINED_VERSION_KEY(clinicId, week, src.id), "1", 14 * 86_400).catch(() => {});
        continue;
      }
      if (!pkg.videoPath) throw new Error("the version was not rendered");
      const stored = await storeWithRetry(db, ownerId, pkg.videoPath);
      if (!stored) throw new Error("could not store the video file");
      uploaded.push(stored.videoPath, ...(stored.thumbPath ? [stored.thumbPath] : []));
      const row: ItemRow = withPostKit(rowFromPackage(pkg, ids, stored), voiced);
      // A render rows.ts turned away (silent despite a voice) is not a version the clinic can post.
      if (row.status === "rejected" || !row.video_path) throw new Error(row.error ?? "the render was turned away by the quality check");
      row.kind = "translation";
      row.week_of = week;
      row.topic = { ...topic, translationOf: src.id, language };
      if (subs) row.subtitles = subs;
      await insert(db, [row]);
      made++;
    } catch (e) {
      const msg = isVoiceDownSkip(e) ? "skipped: the voice could not be made for two versions in this run" : cleanError(e);
      notMade.push(`${src.title}: ${msg}`);
      logger.warn({ clinicId, week, language, title: src.title, err: (e as Error).message }, "dentvid: second-language version not made");
      if (!isVoiceDownSkip(e)) await noteRenderFailure(e).catch(() => {});
      await discardUploads(db, ownerId, uploaded, clinicId, "a second-language version was not stored");
    }
  }
  logger.info({ clinicId, week, language, made, wanted: a.sources.length }, "dentvid: second-language versions");
  if (notMade.length) {
    await ownerAlertOnce(
      `dv:ops:second-language-short:${clinicId}:${week}`,
      14 * 86_400,
      alerts.secondLanguageShort({ clinic: await clinicRef(db, clinicId), week, language, made, wanted: a.sources.length, reasons: notMade }),
    ).catch(() => "failed");
  }
  return made;
}

/** Upload a finished video, once more if the first try fails (storage blips). Undefined when both fail. */
async function storeWithRetry(db: SupabaseClient, ownerId: string, videoPath: string) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await storeVideo(db, ownerId, videoPath);
    } catch (e) {
      logger.error({ attempt, err: (e as Error).message }, "dentvid: store failed");
      if (attempt === 2) await noteRenderFailure(e).catch(() => {});
      else await new Promise((r) => setTimeout(r, storeRetryMs));
    }
  }
  return undefined;
}

let storeRetryMs = 3_000;
/** For tests: the waits between store, insert and narration tries. */
export function _setStoreRetryMs(ms: number) {
  storeRetryMs = ms;
  insertRetryMs = ms;
  narrationRetryMs = ms;
}

export async function runDentvidRecording(job: RecordingJob, ctx: { jobId?: string; attemptsMade?: number; attempts?: number } = {}): Promise<{ clips: number }> {
  const db = dentvidDb();
  if (!(await paying(db, job.clinicId, "recording"))) return { clips: 0 };
  await reserveOrPark("recording", { ...job }, ctx.jobId);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-rec-"));
  try {
    const { ownerId, profile, logoPath, logoStyle } = await loadClinic(db, job.clinicId, workDir, { alertAs: "recording", retryInterruptedDecode: !isLastAttempt(ctx.attemptsMade ?? 0, ctx.attempts ?? 1) }).catch(async (e) => {
      // The logo could not be had: nothing was spent, the budget goes back, the queue retries it.
      if (isLogoStop(e)) await spend.guard.release("recording", job.clinicId).catch(() => false);
      throw e;
    });
    // The path came from the browser via the web app: it must be this
    // owner's recording (the service role below bypasses storage RLS).
    if (!ownedKey(job.sourcePath, ownerId) || !job.sourcePath.startsWith(`${ownerId}/recordings/`)) {
      throw new UnrecoverableError(`recording path outside the owner's folder: ${job.sourcePath}`);
    }
    const { data: blob, error } = await db.storage.from(BUCKET).download(job.sourcePath);
    if (error || !blob) throw new Error(`download ${job.sourcePath}: ${error?.message ?? "empty"}`);
    if (blob.size > MAX_RECORDING_BYTES) throw new UnrecoverableError(`recording too large: ${blob.size} bytes`);
    const source = path.join(workDir, `source${path.extname(job.sourcePath) || ".mp4"}`);
    await fs.writeFile(source, Buffer.from(await blob.arrayBuffer()));
    // Transcription and rendering scale with length: refuse very long files
    // before any of it runs.
    const minutes = (await durationSec(source)) / 60;
    if (!Number.isFinite(minutes)) throw new UnrecoverableError("recording is not a readable MP4/MOV/WebM video");
    if (!(minutes <= maxRecordingMinutes())) {
      throw new UnrecoverableError(`recording is ${Number.isFinite(minutes) ? minutes.toFixed(1) : "?"} min; the limit is ${maxRecordingMinutes()} min`);
    }

    const clips = await clipsFromRecording(
      { client: textClient(), workDir, render: true, logoPath, logoStyle, log: (msg, extra) => logger.info({ clinicId: job.clinicId, ...extra }, `dentvid: ${msg}`) },
      profile,
      source,
      undefined,
      { maxClips: 6 },
    );

    const rows: ItemRow[] = [];
    for (const clip of clips) {
      const stored = clip.videoPath
        ? await storeVideo(db, ownerId, clip.videoPath, clip.thumbPath).catch(() => undefined)
        : undefined;
      rows.push(withPostKit(rowFromClip(clip, { clinicId: job.clinicId, ownerId, sourcePath: job.sourcePath }, stored), profile));
    }
    await insert(db, rows);
    await notifyReady(job.clinicId, "recording", {
      ready: rows.filter((r) => r.status === "ready").length,
      flagged: rows.filter((r) => r.status === "flagged").length,
    });
    return { clips: rows.length };
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Re-renders one generated video with the background photos the clinic
 * picked (web: POST /api/dentvideo/items/[id]/backgrounds writes them into
 * plan.backgrounds and sets restyle_status = 'queued').
 *
 * Re-uses the stored plan, copy and reviews unchanged — only the photos
 * differ, so nothing is re-written or re-reviewed. Narration audio is not
 * stored, so it is synthesised again from the stored narration text: same
 * text, same voice, about 1–2 US cents of TTS per re-render.
 * The old file is replaced only once the new one is stored; on failure the
 * old video stays and the card says the update did not work.
 */
export async function runDentvidRestyle(job: RestyleJob): Promise<{ ok: boolean }> {
  const db = dentvidDb();
  const { data: item, error } = await db
    .from("dentvid_items")
    .select("id, clinic_id, owner_id, kind, status, findings, plan, video_path, thumb_path, week_of")
    .eq("id", job.itemId)
    .single();
  if (error || !item) throw new Error(`item ${job.itemId} not found: ${error?.message ?? ""}`);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-restyle-"));
  try {
    if (item.kind !== "generated" || !item.plan) throw new Error("only generated videos with a stored plan can be re-rendered");
    // Same rule as weeks and recordings: no paid TTS for a clinic that is not paying,
    // and never past the spend guard. A refused restyle is not retried; the card says it failed.
    const clinicId = item.clinic_id as string;
    const markFailed = () =>
      db
        .from("dentvid_items")
        .update({ restyle_status: "failed", updated_at: new Date().toISOString() })
        .eq("id", item.id)
        .then(
          () => {},
          () => {},
        );
    if (!(await paying(db, clinicId, "restyle"))) {
      await markFailed();
      return { ok: false };
    }
    // The stock clips the dentist saw (remotion/stock.ts shownClipIds): the parser drops them, and a
    // render without them would swap a rotated clip for the top one. Only the photos change. Read
    // before the budget: a plan the parser no longer takes reserves nothing.
    let stored: StoredPlan;
    try {
      stored = { ...parseScenePlan(item.plan), footageIds: shownClipIds(item.plan) };
    } catch (e) {
      logger.warn({ err: (e as Error).message, itemId: item.id }, "dentvid: restyle plan unreadable; nothing reserved");
      await markFailed();
      return { ok: false };
    }
    const d = await spend.guard.reserve("restyle", clinicId);
    if (!d.ok) {
      await alertRefusal(spend.guard, { op: "restyle", clinicId, reason: d.reason, detail: d.detail, parked: false }, spend.alert).catch(() => false);
      await markFailed();
      return { ok: false };
    }
    // A logo storage will not give us (or a logo file gone from it) stops the restyle before any
    // paid call: the video the clinic has keeps its logo, and the budget goes back.
    const { profile: clinicProfile, logoPath, logoStyle } = await loadClinic(db, clinicId, workDir, { alertAs: "restyle", rerender: true }).catch(async (e) => {
      if (isLogoStop(e)) await spend.guard.release("restyle", clinicId).catch(() => false);
      throw e;
    });
    // Re-voiced with the clinic's narrator choice (settings), as a new week would be, unless this video
    // was given the other narrator ("Other voice" on a change): that choice stays with it.
    const before = (item.plan ?? {}) as { voiceover?: { voice?: unknown; picked?: unknown } } & Record<string, unknown>;
    const profile = withVideoNarrator(clinicProfile, before.voiceover);
    // Painted in the clinic's colour exactly as the weekly run does (week.ts).
    const plan: ScenePlan = profile.brandColor
      ? { ...stored, brandColor: profile.brandColor, ...(profile.brandAccent ? { brandAccent: profile.brandAccent } : {}) }
      : stored;
    const label = openaiVoiceFor(profile.language, narratorOf(profile));
    const voiced: ScenePlan = plan.voiceover ? { ...plan, voiceover: { ...plan.voiceover, voice: label } } : plan;
    const voice = await prepareNarration(voiced, workDir, profile.language, {
      // The video's own week: re-voiced with the seed of its siblings.
      ...clinicVoice(profile, process.env, voiceFallbackLog(clinicId), voiceSeedKey(clinicId, item.week_of as string | null | undefined)),
      onRetry: (e) => logger.warn({ err: e.message, itemId: item.id, clinicId }, "dentvid: restyle elevenlabs tts failed, trying once more"),
      onMasterError: (e) => logger.warn({ err: e.message, itemId: item.id }, "dentvid: restyle narration mastering failed, used the plain voice"),
    }).catch((e) => {
      // The stored video is narrated: replacing it with a silent one would be
      // worse than no update. Fail instead — the old video stays and the card
      // says the update did not work (it can be tried again).
      if (plan.voiceover?.text?.trim()) throw new Error(`restyle voiceover failed; the narrated video is kept: ${(e as Error).message}`);
      logger.warn({ err: (e as Error).message, itemId: item.id }, "dentvid: restyle voiceover failed");
      return { plan, voiceoverPath: undefined };
    });
    await meterNarration(voice, clinicId, { itemId: item.id });
    const how = { pexelsApiKey: process.env.PEXELS_API_KEY, concurrency: renderConcurrency(), logoSrc: logoPath, logoStyle, onWarn: (m: string) => logger.warn({ itemId: item.id }, `dentvid: restyle ${m}`) };
    const first = await renderPlan({ ...how, plan: voice.plan, voiceoverSrc: voice.voiceoverPath, workDir, outputPath: path.join(workDir, "video.mp4") });
    // Inspected like a new video; not clean throws, so the video the clinic has stays.
    const seen = await (await videoGate(db, clinicId, profile, { week: (item.week_of as string | null) ?? undefined, hasLogo: !!logoPath })).mustBeClean(
      { topic: { title: `video ${String(item.id)}` }, plan: voice.plan, voice, rendered: renderedOf(first), workDir, render: rerenderIn(workDir, how) },
      "restyle",
    );
    const res = { outputPath: seen.rendered.videoPath };
    const files = await storeVideo(db, item.owner_id as string, res.outputPath);
    // The new narration has its own pauses: its subtitles are timed again (none before 0025: dropped by updateItem).
    const subs = narrationSubtitles(voice, profile.language);
    // The plan says which narrator the video now has (its voice label), so "Other voice" switches from it.
    const voiceover = voice.voiceoverPath && before.voiceover && typeof before.voiceover === "object" ? narratorRecord(before.voiceover, label, clinicProfile, profile) : undefined;
    const upd = await updateItem(db, item.id as string, {
      ...(voiceover ? { plan: { ...before, voiceover } } : {}),
      video_path: files.videoPath,
      thumb_path: files.thumbPath ?? null,
      restyle_status: null,
      // A row flagged only because its file was missing (or a legacy failed one) is healed by the new file.
      ...afterRerender(item.status as string | null, item.findings),
      ...(subs ? { subtitles: subs } : {}),
      updated_at: new Date().toISOString(),
    });
    if (upd) throw new Error(`update item: ${upd.message}`);
    // Only ever delete inside this owner's folder (the paths are on a row the owner can edit).
    const old = [item.video_path, item.thumb_path].filter((p): p is string => ownedKey(p, item.owner_id as string));
    if (old.length) await db.storage.from(BUCKET).remove(old).catch(() => {});
    return { ok: true };
  } catch (e) {
    await db
      .from("dentvid_items")
      .update({ restyle_status: "failed", updated_at: new Date().toISOString() })
      .eq("id", job.itemId)
      .then(
        () => {},
        () => {},
      );
    throw e;
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/* ------------------------------------------------------------ change request */

/** "Ask for a change" on one video (web: POST /api/dentvideo/items/[id]/change; table dentvid_change_requests, 0025). */
export type ChangeJob = { requestId: string };
export type ChangeResult = { status: "done" | "refused" | "failed" | "skipped"; reason?: string };

type ChangeRow = { id: string; clinic_id: string; owner_id: string; item_id: string; note: string; status: string; presets?: unknown };

const CHANGE_COLS = "id, clinic_id, owner_id, item_id, note, status";

/** The request, with its one-tap choices (0041); a database without that column reads as none. */
async function readChange(db: SupabaseClient, id: string): Promise<{ data: ChangeRow | null; error: { message: string } | null }> {
  const first = await db.from("dentvid_change_requests").select(`${CHANGE_COLS}, presets`).eq("id", id).maybeSingle();
  if (first.error && /presets/.test(first.error.message)) {
    const plain = await db.from("dentvid_change_requests").select(CHANGE_COLS).eq("id", id).maybeSingle();
    return { data: plain.data as ChangeRow | null, error: plain.error };
  }
  return { data: first.data as ChangeRow | null, error: first.error };
}

/**
 * Re-makes ONLY the one video the clinic asked about, with its note as
 * guidance (dental/week.ts changeBrief), through exactly the same writer,
 * reviewers, render and QA as a weekly video:
 *  - nothing is spent for a clinic that is not paying, and never past the
 *    spend guard ("change": its $ estimate in the global and clinic caps,
 *    and at most DENTVID_MAX_CHANGES_PER_CLINIC_WEEK a week) — refused, the
 *    request fails with "busy" and the owner is alerted;
 *  - the old video is replaced only once the new one passed every review and
 *    is stored; a version the reviewers turn down leaves the old one in place
 *    ("refused", reason "checks");
 *  - the changed video goes back to "waiting for your approval" (approval
 *    pending, posted tick cleared): the dentist approves it again;
 *  - one attempt only (CHANGE_JOB_OPTS on the web side): a technical failure
 *    marks the request failed and alerts the owner, it is not retried, so a
 *    change is never paid twice.
 * Idempotent: a request that is no longer "queued" is left alone.
 */
export async function runDentvidChange(job: ChangeJob, notice?: Omit<ChangeNoticeDeps, "alert" | "clinic">): Promise<ChangeResult> {
  const ran: { clinicId?: string } = {};
  const r = await makeChange(job, ran);
  // The dentist hears how it ended (web kind "change"). After the request is marked; never throws,
  // so the email can neither fail nor undo the change. A skipped run (duplicate, already finished)
  // sends nothing: the run that finished it did.
  if (ran.clinicId && r.status !== "skipped") {
    await sendChangeNotice({ clinicId: ran.clinicId, requestId: job.requestId, outcome: r.reason ? `${r.status} (${r.reason})` : r.status }, { ...notice, alert: ownerAlert, clinic: (id) => clinicRef(dentvidDb(), id) });
  }
  return r;
}

async function makeChange(job: ChangeJob, ran: { clinicId?: string }): Promise<ChangeResult> {
  const db = dentvidDb();
  const { data: req, error: reqErr } = await readChange(db, job.requestId);
  if (reqErr) throw new Error(`change request ${job.requestId} could not be read: ${reqErr.message}`);
  if (!req) return { status: "skipped", reason: "no such request" };
  if (req.status !== "queued") return { status: "skipped", reason: `already ${req.status}` };
  // Claim it atomically (queued → working): a duplicate delivery, or a second worker running the
  // same job at the same moment, finds nothing to claim and stops before anything is spent.
  const { data: claimed, error: claimErr } = await db
    .from("dentvid_change_requests")
    .update({ status: "working", updated_at: new Date().toISOString() })
    .eq("id", req.id)
    .eq("status", "queued")
    .select("id");
  if (claimErr) throw new Error(`change request ${req.id} could not be claimed: ${claimErr.message}`);
  if (!claimed?.length) return { status: "skipped", reason: "already claimed" };
  ran.clinicId = req.clinic_id;

  const mark = async (status: "working" | "done" | "refused" | "failed", reason: string | null = null) => {
    const now = new Date().toISOString();
    await db
      .from("dentvid_change_requests")
      .update({ status, reason, updated_at: now, ...(status === "working" ? {} : { finished_at: now }) })
      .eq("id", req.id)
      .in("status", ["queued", "working"])
      .then(
        () => {},
        () => {},
      );
  };

  const { data: itemRow } = await db
    .from("dentvid_items")
    .select("id, clinic_id, owner_id, kind, status, findings, topic, plan, video_path, thumb_path, week_of")
    .eq("id", req.item_id)
    .maybeSingle();
  const item = itemRow as { id: string; clinic_id: string; owner_id: string; kind: string; status: string; findings?: unknown; topic: unknown; plan: unknown; video_path: string | null; thumb_path: string | null; week_of?: string | null } | null;
  // The request names its clinic, owner and video: all three must agree before anything runs.
  const topic = topicSchema.safeParse(item?.topic);
  if (!item || item.clinic_id !== req.clinic_id || item.owner_id !== req.owner_id || item.kind !== "generated" || !item.plan || !topic.success) {
    await mark("refused", "not_possible");
    return { status: "refused", reason: "not_possible" };
  }
  if (!(await paying(db, req.clinic_id, "change"))) {
    await mark("refused", "no_plan");
    return { status: "refused", reason: "no_plan" };
  }
  // The one-tap choices (dental/change-presets.ts). A change of voice or photos alone re-voices the
  // stored script word for word: no rewrite, no model. One that cannot apply to this video (the web
  // turns it off, so only an old tab or a direct call sends it) is refused before anything is spent,
  // and does not count as one of the week's changes.
  const presets = parsePresets(req.presets);
  const guidance: ChangeGuidance = { note: req.note ?? "", presets };
  const stored = item.plan as { voiceover?: { text?: unknown; voice?: unknown }; backgrounds?: unknown; theme?: unknown; scenes?: unknown };
  const voiced = typeof stored.voiceover?.text === "string" && !!stored.voiceover.text.trim();
  const rewrite = rewriteAsked(guidance);
  // A change of voice or photos alone re-renders the stored plan as it is: it is read once, here,
  // before the budget. One the parser no longer takes is refused uncounted, with nothing reserved.
  // (A rewrite builds a new plan from the stored scenes and text, as it always did: week.ts.)
  let parsed: StoredPlan | undefined;
  if (!rewrite) {
    try {
      parsed = { ...parseScenePlan(item.plan), footageIds: shownClipIds(item.plan) };
    } catch (e) {
      logger.warn({ err: (e as Error).message, requestId: req.id }, "dentvid: change plan unreadable; refused before any spend");
      await mark("refused", "not_possible");
      return { status: "refused", reason: "not_possible" };
    }
  }
  const earlier = shownPhotos(item.plan);
  const newPhotos = parsed && presets.includes("photos") ? otherPhotos(stored, topic.data, item.id, totalSeconds(parsed), earlier) : [];
  if ((presets.includes("voice") && !voiced) || (!rewrite && presets.includes("photos") && !newPhotos.length) || (!rewrite && !presets.length)) {
    await mark("refused", "not_possible");
    return { status: "refused", reason: "not_possible" };
  }
  // Budget first: nothing below may call a paid API before this passes.
  const d = await spend.guard.reserve("change", req.clinic_id);
  if (!d.ok) {
    await alertRefusal(spend.guard, { op: "change", clinicId: req.clinic_id, reason: d.reason, detail: d.detail, parked: false }, spend.alert).catch(() => false);
    await mark("failed", "busy");
    return { status: "failed", reason: "busy" };
  }

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "dentvid-change-"));
  try {
    // A change replaces a video that has the logo: without the logo it does not run (the error
    // reaches the owner in the change alert below; no separate logo alert).
    const { ownerId, profile: clinicProfile, logoPath, logoStyle } = await loadClinic(db, req.clinic_id, workDir, { rerender: true });
    // "Other voice": this video only, the clinic's other narrator (its settings are not touched).
    // Otherwise the video keeps the narrator it has, also one an earlier "Other voice" gave it.
    const profile = presets.includes("voice") ? withOtherNarrator(clinicProfile, stored.voiceover?.voice) : withVideoNarrator(clinicProfile, stored.voiceover);
    if (parsed) {
      await revoiceChange(db, { req, item, parsed, profile, clinicProfile, ownerId, logoPath, logoStyle, workDir, photos: newPhotos, earlier });
      await mark("done");
      return { status: "done" };
    }
    const { request: _drop, ...plainTopic } = topic.data;
    const base = item.plan as Pick<ScenePlan, "scenes" | "voiceover">;
    let subtitles: Subtitles | undefined;
    const pkg = await produceVideo(
      {
        client: textClient(),
        log: (msg, extra) => logger.info({ clinicId: req.clinic_id, requestId: req.id, ...extra }, `dentvid: change ${msg}`),
        onVideoError: (e) => noteRenderFailure(e).catch(() => {}),
        render: async (plan, t) => {
          const dir = await fs.mkdtemp(path.join(workDir, "v-"));
          const voice = await prepareNarration(plan, dir, profile.language, {
            ...clinicVoice(profile, process.env, voiceFallbackLog(req.clinic_id), voiceSeedKey(req.clinic_id, item.week_of)),
            onRetry: (e) => logger.warn({ err: e.message, requestId: req.id }, "dentvid: change elevenlabs tts failed, trying once more"),
            onMasterError: (e) => logger.warn({ err: e.message, requestId: req.id }, "dentvid: change narration mastering failed, used the plain voice"),
          });
          await meterNarration(voice, req.clinic_id, { requestId: req.id, topic: t.title });
          const how = { pexelsApiKey: process.env.PEXELS_API_KEY, concurrency: renderConcurrency(), logoSrc: logoPath, logoStyle };
          const res = await renderPlan({ ...how, plan: voice.plan, voiceoverSrc: voice.voiceoverPath, workDir: dir, outputPath: path.join(dir, "video.mp4") });
          // Inspected like a new video; not clean throws: the change fails and the clinic keeps the video it has.
          const seen = await (await videoGate(db, req.clinic_id, profile, { week: item.week_of ?? undefined, hasLogo: !!logoPath })).mustBeClean(
            { topic: t, plan: voice.plan, voice, rendered: renderedOf(res), workDir: dir, render: rerenderIn(dir, how) },
            "change request",
          );
          subtitles = narrationSubtitles({ ...voice, plan: seen.plan }, profile.language);
          return seen.rendered.videoPath;
        },
      },
      profile,
      plainTopic as Topic,
      new Set(),
      undefined,
      // The photos and look it shows travel with it: kept, unless "photos" asks for others (week.ts keptPhotos, otherBackgrounds).
      { ...guidance, photoSeed: item.id, ...(earlier.length ? { shownPhotos: earlier } : {}), base: { scenes: base.scenes, voiceover: base.voiceover, ...(stored.backgrounds !== undefined ? { backgrounds: stored.backgrounds } : {}), ...(stored.theme !== undefined ? { theme: stored.theme } : {}) } },
    );
    if (pkg.status === "rejected") {
      if (pkg.error) throw new Error(pkg.error);
      // The changed version did not pass the reviews: the clinic keeps the video it has.
      logger.info({ clinicId: req.clinic_id, requestId: req.id, reasons: pkg.reasons.slice(0, 3) }, "dentvid: change did not pass the checks; old video kept");
      await mark("refused", "checks");
      return { status: "refused", reason: "checks" };
    }
    if (!pkg.videoPath) throw new Error("the changed video was not rendered");
    const files = await storeVideo(db, ownerId, pkg.videoPath);
    const row = withPostKit(rowFromPackage(pkg, { clinicId: req.clinic_id, ownerId }, files), profile);
    if (row.status === "rejected") {
      // A change that rendered with no sound must never replace the video the dentist has.
      // Drop the new files, keep the old video and let the catch below tell the owner.
      await db.storage.from(BUCKET).remove([files.videoPath, files.thumbPath].filter((k): k is string => !!k)).catch(() => {});
      const why = (row.error ?? "no audio").replace(/^silent render: /, "").replace(/ \(file kept for the owner: [^)]*\)$/, "");
      throw new Error(`the changed video came out silent (${why}); its files were removed and the old video was kept`);
    }
    // The photos it showed before travel with it, plus the ones "Different photos" just replaced.
    const nowIds = currentPhotoIds(stored);
    const newIds = currentPhotoIds(row.plan as { backgrounds?: unknown });
    const history = presets.includes("photos") && newIds.join() !== nowIds.join() ? photoHistory(earlier, nowIds, newIds) : earlier;
    // Which narrator the video now has, and whether it was picked for it ("Other voice"), so a restyle
    // or a later change keeps it; and the photos it showed before.
    const newPlan = row.plan && typeof row.plan === "object" ? (row.plan as Record<string, unknown>) : undefined;
    const newVoice = newPlan?.voiceover && typeof newPlan.voiceover === "object" ? (newPlan.voiceover as { voice?: unknown }) : undefined;
    const planOut = newPlan
      ? { ...newPlan, ...(newVoice ? { voiceover: narratorRecord(newVoice, newVoice.voice, clinicProfile, profile) } : {}), ...(history.length ? { shownPhotos: history } : {}) }
      : row.plan;
    const upd = await updateItem(db, item.id, {
      title: row.title,
      topic: row.topic,
      plan: planOut,
      copy: row.copy,
      checks: row.checks,
      findings: row.findings,
      status: row.status,
      shoot_card: row.shoot_card ?? null,
      qa: row.qa ?? null,
      video_path: row.video_path,
      thumb_path: row.thumb_path ?? null,
      error: null,
      restyle_status: null,
      // A changed video is a new video: the dentist approves it again before it goes anywhere.
      approval: "pending",
      approval_note: null,
      posted_at: null,
      ...(row.suggested_backgrounds?.length ? { suggested_backgrounds: row.suggested_backgrounds } : {}),
      subtitles: subtitles ?? null,
      updated_at: new Date().toISOString(),
    });
    if (upd) {
      // The new files are not referenced by anything: remove them, keep the old video.
      await db.storage.from(BUCKET).remove([files.videoPath, files.thumbPath].filter((k): k is string => !!k)).catch(() => {});
      throw new Error(`update item: ${upd.message}`);
    }
    const old = [item.video_path, item.thumb_path].filter((p): p is string => ownedKey(p, ownerId));
    if (old.length) await db.storage.from(BUCKET).remove(old).catch(() => {});
    await mark("done");
    return { status: "done" };
  } catch (e) {
    // Stopped by the logo before any paid call: the change is given back, so the clinic can ask again.
    if (isLogoStop(e)) await spend.guard.release("change", req.clinic_id).catch(() => false);
    const error = cleanError(e);
    logger.error({ clinicId: req.clinic_id, requestId: req.id, err: (e as Error).message }, "dentvid: change request failed");
    await mark("failed", "technical");
    await ownerAlert(alerts.changeFailed({ clinic: await clinicRef(db, req.clinic_id), requestId: req.id, itemId: req.item_id, reason: "technical", error })).catch(() => "failed");
    return { status: "failed", reason: "technical" };
  } finally {
    void fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * The clinic's profile with its other narrator, for one changed video: the
 * opposite of the narrator this video was voiced by (its plan's voice label,
 * else the clinic's setting), with the language's default voice for it. The
 * clinic's own voice pick belongs to its usual narrator, so it is dropped.
 */
export function withOtherNarrator<P extends ClinicProfile>(profile: P, label: unknown): P {
  const now = narratorOfLabel(label) ?? narratorOf(profile);
  const { narratorVoiceId: _picked, ...rest } = profile;
  return { ...rest, narratorVoice: otherNarrator(now) } as P;
}

/**
 * The clinic's profile with the narrator this video has: a video that was
 * given the other narrator ("Other voice") keeps it through a restyle and a
 * later change. A label that matches the clinic's setting (or none) leaves
 * the profile, and the clinic's own voice pick, as they are.
 */
export function withVideoNarrator<P extends ClinicProfile>(profile: P, voiceover: unknown): P {
  const v = voiceover && typeof voiceover === "object" ? (voiceover as { voice?: unknown; picked?: unknown }) : undefined;
  // Only a narrator picked for this video stays: a clinic that changed its setting since is heard
  // in its new voice on every other video (restyle-footage.test.ts).
  if (v?.picked !== true) return profile;
  const video = narratorOfLabel(v.voice);
  if (!video || video === narratorOf(profile)) return profile;
  const { narratorVoiceId: _picked, ...rest } = profile;
  return { ...rest, narratorVoice: video } as P;
}

/**
 * The plan's voiceover once re-voiced: the voice label it was spoken with, and
 * `picked: true` when that narrator is not the clinic's (an "Other voice"
 * choice), so withVideoNarrator keeps it later. Back on the clinic's narrator,
 * the mark goes.
 */
export function narratorRecord(voiceover: object, label: unknown, clinicProfile: ClinicProfile, profile: ClinicProfile): Record<string, unknown> {
  const { picked: _was, ...rest } = voiceover as Record<string, unknown>;
  return { ...rest, voice: label, ...(narratorOf(profile) !== narratorOf(clinicProfile) ? { picked: true } : {}) };
}

/** A stored plan as read for a re-render: parsed, with the stock clips the dentist saw (remotion/stock.ts shownClipIds). */
type StoredPlan = ScenePlan & { footageIds: ReturnType<typeof shownClipIds> };

/** The library ids of the photos a plan shows, in order. */
function currentPhotoIds(plan: { backgrounds?: unknown } | null | undefined): string[] {
  return (Array.isArray(plan?.backgrounds) ? plan.backgrounds : []).map((p) => (typeof p === "string" ? backgroundId(p) : undefined)).filter((id): id is string => !!id);
}

/**
 * "Different photos" on the stored video: library photos it does not show now
 * and did not show before (`earlier`, plan.shownPhotos), as plan paths
 * (backgrounds/suggest.ts otherBackgrounds, the rule the web's availability uses).
 */
export function otherPhotos(plan: { backgrounds?: unknown; scenes?: unknown; voiceover?: { text?: unknown } }, topic: Pick<Topic, "title" | "question" | "hook" | "service">, seed: string, seconds = 30, earlier: readonly string[] = []): string[] {
  const input = {
    plan: plan as Parameters<typeof otherBackgrounds>[0]["plan"],
    topic: `${topic.title} . ${topic.question} . ${topic.hook}`,
    service: topic.service,
  };
  return otherBackgrounds(input, currentPhotoIds(plan), seconds, seed, undefined, earlier).map(backgroundSrc);
}

/**
 * A change of voice and/or photos alone (no note, no "shorter" / "calmer"):
 * the stored script, caption and reviews stay exactly as they are, so no
 * model is asked. Like a photo restyle, the narration is synthesised again
 * from the stored text (in the other narrator's voice when asked) and the
 * video rendered with the new photos (or its own). The old video is replaced
 * only once the new one is stored, and it goes back to "waiting for your
 * approval". Throws on any failure: makeChange marks the request failed and
 * the old video stays.
 */
async function revoiceChange(
  db: SupabaseClient,
  c: {
    req: ChangeRow;
    item: { id: string; status: string; findings?: unknown; plan: unknown; video_path: string | null; thumb_path: string | null; week_of?: string | null };
    /** The stored plan, parsed before the budget (makeChange). */
    parsed: StoredPlan;
    profile: ClinicProfile;
    /** The clinic's own profile, to tell whether `profile` carries a narrator picked for this video. */
    clinicProfile: ClinicProfile;
    ownerId: string;
    logoPath?: string;
    logoStyle?: LogoStyle;
    workDir: string;
    photos: string[];
    /** The photos it showed before (plan.shownPhotos). */
    earlier: string[];
  },
): Promise<void> {
  const { req, item, profile, parsed } = c;
  const withPhotos: ScenePlan = c.photos.length ? { ...parsed, backgrounds: c.photos } : parsed;
  const plan: ScenePlan = profile.brandColor ? { ...withPhotos, brandColor: profile.brandColor, ...(profile.brandAccent ? { brandAccent: profile.brandAccent } : {}) } : withPhotos;
  const label = openaiVoiceFor(profile.language, narratorOf(profile));
  const voicedPlan: ScenePlan = plan.voiceover ? { ...plan, voiceover: { ...plan.voiceover, voice: label } } : plan;
  // A narrated video is never replaced by a silent one: a failed narration fails the change.
  const voice = await prepareNarration(voicedPlan, c.workDir, profile.language, {
    ...clinicVoice(profile, process.env, voiceFallbackLog(req.clinic_id), voiceSeedKey(req.clinic_id, item.week_of)),
    onRetry: (e) => logger.warn({ err: e.message, requestId: req.id }, "dentvid: change elevenlabs tts failed, trying once more"),
    onMasterError: (e) => logger.warn({ err: e.message, requestId: req.id }, "dentvid: change narration mastering failed, used the plain voice"),
  });
  if (plan.voiceover?.text?.trim() && !voice.voiceoverPath) throw new Error("the changed narration was not made; the old video was kept");
  await meterNarration(voice, req.clinic_id, { requestId: req.id, topic: "change (voice/photos)" });
  const how = { pexelsApiKey: process.env.PEXELS_API_KEY, concurrency: renderConcurrency(), logoSrc: c.logoPath, logoStyle: c.logoStyle, onWarn: (m: string) => logger.warn({ requestId: req.id }, `dentvid: change ${m}`) };
  const first = await renderPlan({ ...how, plan: voice.plan, voiceoverSrc: voice.voiceoverPath, workDir: c.workDir, outputPath: path.join(c.workDir, "video.mp4") });
  // Inspected like a new video; not clean throws: the change fails and the clinic keeps the video it has.
  const seen = await (await videoGate(db, req.clinic_id, profile, { week: item.week_of ?? undefined, hasLogo: !!c.logoPath })).mustBeClean(
    { topic: { title: `video ${item.id}` }, plan: voice.plan, voice, rendered: renderedOf(first), workDir: c.workDir, render: rerenderIn(c.workDir, how) },
    "change request (voice/photos)",
  );
  const res = { outputPath: seen.rendered.videoPath };
  const files = await storeVideo(db, c.ownerId, res.outputPath);
  const subs = narrationSubtitles(voice, profile.language);
  // The stored plan keeps everything it had (clip ids, look); only the photos and the voice label change.
  const before = (item.plan ?? {}) as Record<string, unknown>;
  const voiceover = before.voiceover && typeof before.voiceover === "object" ? narratorRecord(before.voiceover, label, c.clinicProfile, profile) : before.voiceover;
  const history = c.photos.length ? photoHistory(c.earlier, currentPhotoIds(before), c.photos.map((p) => backgroundId(p)).filter((id): id is string => !!id)) : c.earlier;
  const upd = await updateItem(db, item.id, {
    plan: { ...before, ...(c.photos.length ? { backgrounds: c.photos } : {}), ...(voiceover ? { voiceover } : {}), ...(history.length ? { shownPhotos: history } : {}) },
    video_path: files.videoPath,
    thumb_path: files.thumbPath ?? null,
    restyle_status: null,
    ...afterRerender(item.status, item.findings),
    // A changed video is a new video: the dentist approves it again before it goes anywhere.
    approval: "pending",
    approval_note: null,
    posted_at: null,
    subtitles: subs ?? null,
    updated_at: new Date().toISOString(),
  });
  if (upd) {
    await db.storage.from(BUCKET).remove([files.videoPath, files.thumbPath].filter((k): k is string => !!k)).catch(() => {});
    throw new Error(`update item: ${upd.message}`);
  }
  const old = [item.video_path, item.thumb_path].filter((p): p is string => ownedKey(p, c.ownerId));
  if (old.length) await db.storage.from(BUCKET).remove(old).catch(() => {});
}
