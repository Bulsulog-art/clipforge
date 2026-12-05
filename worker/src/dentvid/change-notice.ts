import { logger } from "../logger.js";
import { alerts, cleanError, type ClinicRef, type OwnerAlert } from "./ops-alert.js";
import { noticeLost, notifyChangeChecked, queueChangeNoticeRetry, type ChangeNoticeJob, type NotifyOutcome } from "./notify.js";

/**
 * Telling the dentist how their change request ended (web kind "change", PR #334).
 *
 * - {sent:true}: done.
 * - A final reason from the web app (no clinic, no request, not finished, no email, test account): done, quietly.
 * - "send failed", a 5xx, 408/429 or the network: handed to the dentvid-mail queue as
 *   "change-notice:<requestId>" with the ready email's backoff (READY_MAIL_JOB_OPTS); one job id per
 *   request, so it can never send twice. After the last attempt the owner is told (job-failures.ts).
 * - Any other 4xx (an older web app that does not know kind "change") or no token: final, one owner alert.
 *
 * Never throws: the change itself is already marked done, refused or failed and must not be undone
 * or failed by its email.
 */
export type ChangeNoticeDeps = {
  notify?: (clinicId: string, requestId: string) => Promise<NotifyOutcome>;
  queueRetry?: (job: ChangeNoticeJob) => Promise<boolean>;
  alert: (a: OwnerAlert) => Promise<unknown>;
  clinic: (clinicId: string) => Promise<ClinicRef>;
};

export type ChangeNoticeResult = NotifyOutcome & { queued?: boolean; alerted?: boolean };

export async function sendChangeNotice(job: ChangeNoticeJob, deps: ChangeNoticeDeps): Promise<ChangeNoticeResult> {
  try {
    const r = await (deps.notify ?? notifyChangeChecked)(job.clinicId, job.requestId);
    if (r.sent) return r;
    if (r.retry) {
      const queued = await (deps.queueRetry ?? queueChangeNoticeRetry)(job).catch(() => false);
      if (queued) return { ...r, queued: true };
      // No queue to retry on: the dentist would hear nothing and nobody would know.
      return { ...r, queued: false, alerted: await alertOnce(job, r.reason, deps) };
    }
    if (noticeLost(r)) return { ...r, alerted: await alertOnce(job, r.reason, deps) };
    logger.info({ clinicId: job.clinicId, requestId: job.requestId, reason: r.reason }, "dentvid: change notice not sent (final)");
    return r;
  } catch (e) {
    logger.error({ clinicId: job.clinicId, requestId: job.requestId, err: (e as Error).message }, "dentvid: change notice failed");
    return { sent: false, retry: false, reason: cleanError(e) };
  }
}

/** The queued retry (index.ts, dentvid-mail "change-notice"): a passing failure throws so BullMQ retries. */
export async function runChangeNotice(job: ChangeNoticeJob, deps: ChangeNoticeDeps): Promise<NotifyOutcome> {
  const r = await (deps.notify ?? notifyChangeChecked)(job.clinicId, job.requestId);
  if (!r.sent && r.retry) throw new Error(`change notice not sent: ${r.reason}`);
  // A 4xx on a retry (the web app was rolled back meanwhile): final, one alert, not retried.
  if (noticeLost(r)) await alertOnce(job, r.reason, deps);
  return r;
}

async function alertOnce(job: ChangeNoticeJob, error: string, deps: ChangeNoticeDeps, attempts?: number): Promise<boolean> {
  try {
    const clinic = await deps.clinic(job.clinicId).catch(() => ({ id: job.clinicId }));
    // Keyed by request id (ops-alert dedupes per key and day): one alert per request.
    await deps.alert(alerts.changeNoticeFailed({ clinic, requestId: job.requestId, outcome: job.outcome, error, ...(attempts ? { attempts } : {}) }));
    return true;
  } catch {
    return false;
  }
}
