import { alerts, cleanError, type ClinicRef, type OwnerAlert } from "./ops-alert.js";

/**
 * Which failed BullMQ jobs the owner must hear about, decided in one place
 * (index.ts wires it to the workers' "failed" events) so it is unit-tested.
 *
 *   dentvid-mail   watchdogs, billing reconcile, digest, lifecycle: a cron
 *                  that fails is otherwise silent — the very checks meant to
 *                  catch a missed Monday or a lapsed subscription would stop
 *                  without anyone noticing.
 *   dentvid        the Saturday dispatch; a dentist's own recording. A week is
 *                  not handled here: runDentvidWeek alerts on its own final
 *                  failure, and a week that failed for good outside it (BullMQ
 *                  "stalled") goes to stalled-week.ts, which also queues it once more.
 *
 * Only on the job's last attempt (no alert for a failure BullMQ will retry),
 * never for a spend-guard refusal (parked, already alerted), and the alert
 * keys de-duplicate per day (ops-alert.ts) so an hourly cron that keeps
 * failing is one email a day, not 24.
 */

/** Scheduled jobs and the retries their scheduler gives them (index.ts upsertJobScheduler). */
export const CRON_JOB_OPTS = { attempts: 3, backoff: { type: "exponential" as const, delay: 5 * 60_000 } };

export const MAIL_CRONS = new Set(["watchdog-monday", "watchdog-first-week", "watchdog-delivery", "billing-reconcile", "digest", "lifecycle", "retention"]);

export type FailedJob = {
  name: string;
  id?: string | null;
  data?: unknown;
  attemptsMade: number;
  opts?: { attempts?: number };
};

export type FailureAlert =
  | { kind: "cron"; alert: OwnerAlert }
  | { kind: "recording" | "ready_email"; clinicId: string; build: (clinic: ClinicRef) => OwnerAlert }
  | null;

const isFinal = (job: FailedJob) => job.attemptsMade >= Math.max(1, job.opts?.attempts ?? 1);

export function failureAlert(queue: "dentvid" | "dentvid-mail", job: FailedJob | undefined, err: unknown, opts: { spendRefusal?: boolean } = {}): FailureAlert {
  if (!job || opts.spendRefusal) return null;
  // UnrecoverableError ends a job early: BullMQ will not retry it either.
  const final = isFinal(job) || (err as { name?: string } | null)?.name === "UnrecoverableError";
  if (!final) return null;
  const error = cleanError(err);
  if (queue === "dentvid-mail") {
    if (job.name === "notify") {
      // A "videos ready" email that every retry failed to send: the dentist does not know the week is there.
      const d = (job.data ?? {}) as { clinicId?: string; week?: string };
      const clinicId = d.clinicId ?? "unknown";
      return { kind: "ready_email", clinicId, build: (clinic) => alerts.readyEmailFailed({ clinic, week: d.week ?? "unknown", attempts: job.attemptsMade, error }) };
    }
    if (job.name === "delay-notice") {
      // A "running late" email that every retry failed to send (watchdog.ts, R4): the dentist heard nothing.
      const d = (job.data ?? {}) as { clinicId?: string; week?: string; kind?: string };
      const clinicId = d.clinicId ?? "unknown";
      return { kind: "ready_email", clinicId, build: (clinic) => alerts.delayNoticeFailed({ clinic, week: d.week ?? "unknown", kind: d.kind ?? "late", attempts: job.attemptsMade, error }) };
    }
    if (job.name === "change-notice") {
      // A "your change is done / could not be made" email that every retry failed to send (change-notice.ts).
      const d = (job.data ?? {}) as { clinicId?: string; requestId?: string; outcome?: string };
      const clinicId = d.clinicId ?? "unknown";
      return { kind: "ready_email", clinicId, build: (clinic) => alerts.changeNoticeFailed({ clinic, requestId: d.requestId ?? "unknown", outcome: d.outcome ?? "unknown", attempts: job.attemptsMade, error }) };
    }
    return MAIL_CRONS.has(job.name) ? { kind: "cron", alert: alerts.cronFailed({ job: job.name, error, attempts: job.attemptsMade }) } : null;
  }
  if (job.name === "dispatch") return { kind: "cron", alert: alerts.cronFailed({ job: "dispatch", error, attempts: job.attemptsMade }) };
  if (job.name === "recording") {
    const clinicId = (job.data as { clinicId?: string } | null)?.clinicId ?? "unknown";
    return { kind: "recording", clinicId, build: (clinic) => alerts.recordingFailed({ clinic, attempts: job.attemptsMade, error, jobId: String(job.id ?? "") }) };
  }
  return null;
}

/** A lifecycle / digest run reports {ok:false} instead of throwing; turn that into a failure BullMQ (and failureAlert) sees. */
export function assertRunOk<T extends { ok: boolean; status?: number }>(name: string, run: T): T {
  if (!run.ok) throw new Error(`${name}: the web app did not complete the run${run.status ? ` (HTTP ${run.status})` : " (unreachable or no WORKER_INTERNAL_TOKEN)"}`);
  return run;
}
