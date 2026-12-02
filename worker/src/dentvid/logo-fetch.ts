import { TransientWeekError } from "./retry.js";
import { cleanError, type ClinicRef, type OwnerAlert } from "./ops-alert.js";

/**
 * The clinic's logo, downloaded from storage for a render, with retries.
 *
 * Before, jobs.ts read only the data of storage.download and ignored its
 * error: one storage blip and five videos were made without the clinic's
 * logo (and without the colours taken from it) and marked ready, and a photo
 * restyle could replace a video that had the logo with one that did not.
 *
 * Now a download is tried LOGO_TRIES times, a little apart, and then:
 *   unreachable  storage did not answer, or answered with an error other than
 *                "not found": the run stops before any paid call. A week
 *                (and a recording) fails as transient, so BullMQ retries it
 *                in a few minutes; a restyle or a change keeps the old video.
 *                Nothing is ever made without a logo the clinic has.
 *   missing      storage says the object itself is not there ("Object not
 *                found": deleted by hand, a failed migration). Only that
 *                answer: a bucket that is not found, a gateway with no route
 *                or any other 404 is storage misrouted or misconfigured, so
 *                "unreachable" above. A week before its last attempt stops
 *                as transient all the same (LogoMissingForNowError), because
 *                storage that lost track of its files for a while (a volume
 *                not mounted after a restart) answers just like a deleted
 *                file. A week on its last attempt, or a recording, is made
 *                without it (the clinic's name is drawn in the corner, as for
 *                a clinic that never uploaded one), so the clinic still gets
 *                its videos, and the owner is asked to have the logo uploaded
 *                again. A restyle or a change, which would replace a video
 *                that has the logo, does not run.
 * Either way a run that stops gives its spend reservation back: nothing was spent.
 */

/** Tries per download, and the waits between them (1 s, then 3 s). */
export const LOGO_TRIES = 3;
let waitsMs = [1_000, 3_000];

/** For tests. */
export function _setLogoRetryWaits(ms: number[]): void {
  waitsMs = ms;
}

/** The logo could not be downloaded (not "missing"): the run stops before it spends, and is retried. */
export class LogoUnavailableError extends TransientWeekError {
  constructor(
    public key: string,
    public detail: string,
  ) {
    super(`the clinic's logo could not be downloaded after ${LOGO_TRIES} tries (${detail}); nothing was made without it`);
  }
}

/** The logo file is not in storage: a restyle or a change, which would drop it from a video, does not run. */
export class LogoMissingError extends Error {
  constructor(public key: string) {
    super(`the clinic's logo file is missing from storage (${key}); the video with the logo is kept`);
  }
}

/**
 * A week stopped because its logo file is reported missing, before its last
 * attempt: retried by the queue in case storage is only out of step. On the
 * last attempt the week is made without the logo.
 */
export class LogoMissingForNowError extends TransientWeekError {
  constructor(public key: string) {
    super(`the clinic's logo file is reported missing from storage (${key}); the week is tried again in case storage is only out of step, and made without the logo on its last attempt`);
  }
}

type StorageError = { message?: unknown; status?: unknown; statusCode?: unknown; error?: unknown } | null | undefined;

/**
 * Storage answered that the object itself does not exist. Supabase storage
 * says "Object not found" (code NoSuchKey, statusCode "404", over HTTP 400 or
 * 404). storage-js gives every error the HTTP status, and the body's
 * statusCode (or its code, or the status again), so a 404 alone proves
 * nothing: "Bucket not found", Kong's "no Route matched with those values"
 * and a proxy's bare 404 all carry one. Those are storage misrouted or
 * misconfigured, and count as unreachable (retried, nothing made without the logo).
 */
export function isNotFound(e: StorageError): boolean {
  if (!e) return false;
  const msg = typeof e.message === "string" ? e.message.trim() : "";
  if (/^object not found\.?$/i.test(msg)) return true;
  return e.statusCode === "NoSuchKey" || e.error === "NoSuchKey";
}

export type LogoDownload = { ok: true; blob: Blob; tries: number } | { ok: false; missing: boolean; error: string; tries: number };

/** The slice of a Supabase storage bucket a download needs. */
export type LogoBucket = { download(key: string): PromiseLike<{ data: Blob | null; error: StorageError }> };

/** Download the logo, tried LOGO_TRIES times; a "not found" answer is not retried. Never throws. */
export async function downloadLogo(bucket: LogoBucket, key: string, onRetry: (tryNo: number, error: string) => void = () => {}): Promise<LogoDownload> {
  let last = "no answer";
  for (let n = 1; n <= LOGO_TRIES; n++) {
    let data: Blob | null = null;
    let error: StorageError = null;
    try {
      ({ data, error } = await bucket.download(key));
    } catch (e) {
      error = { message: (e as Error)?.message ?? String(e) };
    }
    if (!error && data) return { ok: true, blob: data, tries: n };
    if (error && isNotFound(error)) return { ok: false, missing: true, error: describe(error), tries: n };
    last = error ? describe(error) : "storage returned no file";
    if (n < LOGO_TRIES) {
      onRetry(n, last);
      await new Promise((r) => setTimeout(r, waitsMs[Math.min(n - 1, waitsMs.length - 1)] ?? 0));
    }
  }
  return { ok: false, missing: false, error: last, tries: LOGO_TRIES };
}

function describe(e: NonNullable<StorageError>): string {
  const msg = typeof e.message === "string" && e.message ? e.message : "storage error";
  const code = e.statusCode ?? e.status;
  return (code !== undefined && code !== null && !msg.includes(String(code)) ? `${msg} (${String(code)})` : msg).slice(0, 300);
}

/**
 * The run that needed the logo, for the owner's alert. A change request has
 * its own failure alert (jobs.ts runDentvidChange, which carries this error),
 * so it raises no logo alert: one email per failure.
 *   week, recording  retried by the queue in a few minutes
 *   restyle          the clinic's card says the update did not work; the old video stays
 */
export type LogoJob = "week" | "recording" | "restyle";

const UNREACHABLE_DONE: Record<LogoJob, string> = {
  week: "The week was stopped before any paid call and will be retried by itself in a few minutes. No video is made without the logo. Its budget was given back.",
  recording: "The recording was stopped before any paid call and will be retried by itself in a few minutes. No clip is made without the logo. Its budget was given back.",
  restyle: "The photo update was not made: the clinic keeps the video it has, and its card says the update did not work (it is tried once more by itself). Its budget was given back.",
};

/**
 * Storage would not give us a clinic's logo. One alert a day for the whole worker (key
 * logo_unavailable): a storage outage hits every clinic in the batch at once, and the
 * runs retry by themselves; the week's own failure alert names each clinic if it lasts.
 */
export function logoUnavailableAlert(a: { clinic: ClinicRef; key: string; error: string; job: LogoJob }): OwnerAlert {
  return {
    key: "logo_unavailable",
    severity: "warning",
    titleTr: "Klinik logosu depodan indirilemedi",
    titleEn: "A clinic's logo could not be downloaded",
    clinic: a.clinic,
    what: [`Storage did not give us the clinic's logo after ${LOGO_TRIES} tries, so its ${a.job === "restyle" ? "photo update" : a.job} could not be made with it.`],
    facts: [
      ["Logo file", a.key],
      ["Error", a.error],
    ],
    done: [UNREACHABLE_DONE[a.job], "No email went to the clinic. Other clinics' logo failures today are only in the worker logs."],
    todo: ["Nothing if it was a short storage blip. If it keeps failing, check Liman's storage service (dentvid bucket) and the worker logs."],
  };
}

/**
 * The clinic's logo file is gone from storage: once a day per clinic (key logo_missing:<clinic>).
 * `retrying`: a week stopped before its last attempt (LogoMissingForNowError). Its later attempts the
 * same day send nothing more, so this one says what happens if the file is still not there.
 */
export function logoMissingAlert(a: { clinic: ClinicRef; key: string; error: string; job: LogoJob; retrying?: boolean }): OwnerAlert {
  return {
    key: `logo_missing:${a.clinic.id}`,
    severity: "warning",
    titleTr: "Klinik logosu depoda yok",
    titleEn: "A clinic's logo file is missing",
    clinic: a.clinic,
    what: ["The clinic's profile points to a logo, but storage says the file is not there."],
    facts: [
      ["Logo file", a.key],
      ["Storage said", a.error],
    ],
    done: [
      a.job === "restyle"
        ? "The photo update was not made, so the clinic keeps the video it has, with its logo. Its budget was given back."
        : a.retrying
          ? "The week was stopped before any paid call and its budget was given back. It is tried again by itself in a few minutes, in case storage had only lost track of the file for a while (after a restart, for example). If the file is still not there on its last attempt, the week is made without the logo: the clinic's name is shown in the corner instead, as for a clinic that never uploaded one."
          : `The ${a.job} was made without the logo: the clinic's name is shown in the corner instead, as for a clinic that never uploaded one.`,
      "No email went to the clinic.",
    ],
    todo: [
      "Ask the clinic to upload its logo again in Settings, or look in the dentvid bucket for what happened to the file.",
      "If several clinics' logos are reported missing at the same time, storage itself is the likelier cause: check Liman's storage service first.",
    ],
  };
}

/**
 * The clinic's logo is too large to decode safely (over 16 megapixels, and not a JPEG the decoder
 * can read at a fraction of its size): the videos are made without it. Once a day per clinic
 * (key logo_too_large:<clinic>), as the other logo alerts.
 */
export function logoTooLargeAlert(a: { clinic: ClinicRef; key: string; detail: string; job: LogoJob }): OwnerAlert {
  return {
    key: `logo_too_large:${a.clinic.id}`,
    severity: "warning",
    titleTr: "Klinik logosu çok büyük, videolar logosuz yapıldı",
    titleEn: "A clinic's logo is too large to use",
    clinic: a.clinic,
    what: ["The clinic's logo file is larger than a logo may be (over 16 megapixels, or a side over 16384 px) and is not a baseline JPEG that can be read at a fraction of its size, so it was not decoded (a file like this can exhaust the worker's memory)."],
    facts: [
      ["Logo file", a.key],
      ["Decoder said", shortDetail(a.detail)],
    ],
    done: [`The ${a.job} was made without the logo: the clinic's name is shown in the corner instead.`, "No email went to the clinic."],
    todo: ["Ask the clinic to upload its logo again from Settings: the web app scales any logo down to 1024 px before it is stored, so a new upload fixes it."],
  };
}

/**
 * The clinic's logo file could not be used (damaged, or crafted: two frame headers, a bomb in a text
 * chunk, a WebP whose frame is not its canvas): the videos are made without it. Once a day per clinic
 * (key logo_unusable:<clinic>), as the other logo alerts.
 */
export function logoUnusableAlert(a: { clinic: ClinicRef; key: string; detail: string; job: LogoJob }): OwnerAlert {
  return {
    key: `logo_unusable:${a.clinic.id}`,
    severity: "warning",
    titleTr: "Klinik logosu kullanılamadı, videolar logosuz yapıldı",
    titleEn: "A clinic's logo file could not be used",
    clinic: a.clinic,
    what: ["The clinic's logo file could not be decoded safely, so the videos were made without it."],
    facts: [
      ["Logo file", a.key],
      ["Decoder said", shortDetail(a.detail)],
    ],
    done: [`The ${a.job} was made without the logo: the clinic's name is shown in the corner instead.`, "No email went to the clinic."],
    todo: ["Ask the clinic to upload its logo again from Settings (the web app re-encodes any logo it accepts)."],
  };
}

const mb = (kb: number | null) => (kb ? `${Math.round(kb / 1000)} MB` : "none");

/**
 * The worker's self-check (dental/logo.ts checkLogoCap) found the logo memory cap too small for
 * this machine's ffmpeg and raised it, or switched it off, for the worker process. Logos are still
 * decoded. One email a day (key logo_cap_calibration), whichever worker raised it.
 */
export function logoCapCalibrationAlert(a: { outcome: "raised" | "disabled"; cause: "memory" | "cap"; ffmpeg: string; defaultKb: number; capKb: number | null; detail: string }): OwnerAlert {
  const raised = a.outcome === "raised";
  const capBroken = a.cause === "cap";
  return {
    key: "logo_cap_calibration",
    severity: "warning",
    titleTr: raised ? "Logo bellek sınırı otomatik olarak yükseltildi" : "Logo bellek sınırı bu işçide kapatıldı",
    titleEn: raised ? "The logo memory cap was raised automatically" : "The logo memory cap was switched off on a worker",
    what: [
      `Before its first logo, the worker checks that the largest logo it accepts (a 25-megapixel 16-bit PNG) decodes under its memory cap of ${mb(a.defaultKb)} with this machine's ffmpeg (${a.ffmpeg}). ` +
        (capBroken
          ? "It did not, and the same decode without the cap did: the cap itself cannot be set or used on this machine, so every logo would have failed under it."
          : "It did not: this ffmpeg needs more address space than the one the cap was measured on."),
    ],
    facts: [
      ["ffmpeg", a.ffmpeg],
      ["Default cap", mb(a.defaultKb)],
      ["Cap now", mb(a.capKb)],
      ["Check said", shortDetail(a.detail)],
    ],
    done: raised
      ? [`The cap was raised automatically to ${mb(a.capKb)} for this worker process, and the check passed there. Clinics' logos are decoded as usual.`, "Every worker start checks again."]
      : [
          `${capBroken ? "So" : "It ran out of memory at 2,000 MB too, so"} the cap is off for this worker process. Logos are still decoded, with the pixel and allocation limits and the 20-second time limit, so a crafted file still cannot run for long, but its memory is no longer bounded.`,
          "No clinic's week was stopped. Every worker start checks again.",
        ],
    todo: raised
      ? ["Nothing urgent. Tell the developer, so LOGO_FFMPEG_VM_KB in worker/src/dental/logo.ts is set to fit this ffmpeg and the check passes at the default again."]
      : [
          capBroken
            ? "Tell the developer: `ulimit -v` does not work in the worker's container (\"Check said\" has the shell's words). Until it is looked at, logos are decoded without the memory cap."
            : "Tell the developer: needing more than 2 GB for one logo is not expected from any ffmpeg build. Until it is looked at, logos are decoded without the memory cap.",
        ],
  };
}

/** What the decoder said, for an email: its last words (the error), cleaned, at most 240 characters. */
function shortDetail(detail: string): string {
  // The decoder's last words are its error: keep the end (cleanError keeps the start, 240 characters),
  // starting at a whole word so a cut never leaves half a secret that the cleaning cannot recognise.
  const flat = detail.replace(/\s+/g, " ").trim();
  return cleanError(flat.length > 230 ? `…${flat.slice(-230).replace(/^\S*\s/, "")}` : flat);
}
