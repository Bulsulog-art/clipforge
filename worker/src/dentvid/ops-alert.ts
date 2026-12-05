/**
 * Owner alerts and the daily digest — ONE helper shared by the web app and
 * the worker. This file exists twice, byte for byte:
 *
 *   worker/src/dentvid/ops-alert.ts      (canonical)
 *   web/src/lib/dentvid/ops-alert.ts     (copy; a web test fails if they differ)
 *
 * It has no imports on purpose: each side passes in its own counter store
 * (Redis), mail transport and clock, so the rules — what an alert says, one
 * email per incident key per day, never a storm, the kill switch — are the
 * same wherever an alert is raised, and are unit-tested with fakes.
 *
 * Every alert answers four questions, in this order: what happened, which
 * clinic (name + id), what the system already did, and what — if anything —
 * the owner should do. Subjects are Turkish + English so they read at a
 * glance on a phone's lock screen.
 *
 * Kill switch: DENTVID_OWNER_ALERTS=off (also 0 / false) — alerts are only
 * logged, the digest is not sent. Recipient: OWNER_ALERT_EMAIL. Transport:
 * Resend (RESEND_API_KEY); without either, alerts are only logged.
 */

export type Env = Record<string, string | undefined>;

/** The slice of Redis the alerts need. Implemented over ioredis on each side, and in memory for tests. */
export interface OpsStore {
  /** SET key NX EX ttl — true when this call created the key. */
  setNx(key: string, ttlSec: number): Promise<boolean>;
  /** INCR key, setting its TTL — the new value. */
  incr(key: string, ttlSec: number): Promise<number>;
  /** Append to a capped list (newest last), setting its TTL. */
  push(key: string, value: string, ttlSec: number, max: number): Promise<void>;
  list(key: string): Promise<string[]>;
  /** Read a list and remove it in one step (MULTI LRANGE + DEL): nothing pushed meanwhile is lost. Optional. */
  take?(key: string): Promise<string[]>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class MemoryOpsStore implements OpsStore {
  kv = new Map<string, string>();
  lists = new Map<string, string[]>();
  down = false;
  private check() {
    if (this.down) throw new Error("store down");
  }
  async setNx(key: string, _ttlSec?: number): Promise<boolean> {
    this.check();
    if (this.kv.has(key)) return false;
    this.kv.set(key, "1");
    return true;
  }
  async incr(key: string, _ttlSec?: number): Promise<number> {
    this.check();
    const n = Number(this.kv.get(key) ?? "0") + 1;
    this.kv.set(key, String(n));
    return n;
  }
  async push(key: string, value: string, _ttl: number, max: number): Promise<void> {
    this.check();
    const l = [...(this.lists.get(key) ?? []), value];
    this.lists.set(key, l.slice(-max));
  }
  async list(key: string): Promise<string[]> {
    this.check();
    return [...(this.lists.get(key) ?? [])];
  }
  async take(key: string): Promise<string[]> {
    this.check();
    const l = [...(this.lists.get(key) ?? [])];
    this.lists.delete(key);
    return l;
  }
  async get(key: string): Promise<string | null> {
    this.check();
    return this.kv.get(key) ?? null;
  }
  async set(key: string, value: string, _ttlSec?: number): Promise<void> {
    this.check();
    this.kv.set(key, value);
  }
  async del(key: string): Promise<void> {
    this.check();
    this.kv.delete(key);
    this.lists.delete(key);
  }
}

/* ------------------------------------------------------------------ config */

export function alertsEnabled(env: Env): boolean {
  const v = (env.DENTVID_OWNER_ALERTS ?? "").trim().toLowerCase();
  return !(v === "off" || v === "0" || v === "false" || v === "no");
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) && n > 0 ? n : d;
};

/** Spike thresholds (per clock hour unless noted). Env overrides in parentheses. */
export function thresholds(env: Env) {
  return {
    /** Dodo signature failures in one hour before "someone is poking the webhook / the secret changed" (DENTVID_ALERT_WEBHOOK_SIG_PER_HOUR). */
    webhookSigPerHour: num(env.DENTVID_ALERT_WEBHOOK_SIG_PER_HOUR, 5),
    /** Resend send failures in one hour (DENTVID_ALERT_EMAIL_FAIL_PER_HOUR). */
    emailFailPerHour: num(env.DENTVID_ALERT_EMAIL_FAIL_PER_HOUR, 3),
    /** Video render failures in one hour, across clinics (DENTVID_ALERT_RENDER_FAIL_PER_HOUR). */
    renderFailPerHour: num(env.DENTVID_ALERT_RENDER_FAIL_PER_HOUR, 5),
    /** Server errors (5xx) in one hour (DENTVID_ALERT_5XX_PER_HOUR). */
    serverErrorPerHour: num(env.DENTVID_ALERT_5XX_PER_HOUR, 10),
    /** Most alert emails in one clock hour; past it, one "muted" note and silence until the next hour (DENTVID_ALERT_MAX_PER_HOUR). */
    maxPerHour: num(env.DENTVID_ALERT_MAX_PER_HOUR, 8),
    /** Declined-video alerts in one clock hour, on their own budget so a clinic declining a week of videos never mutes urgent alerts (DENTVID_ALERT_DECLINES_PER_HOUR). */
    declinesPerHour: num(env.DENTVID_ALERT_DECLINES_PER_HOUR, 6),
    /** First week not in the library this many minutes after payment → re-queued automatically (DENTVID_FIRST_WEEK_REQUEUE_MIN). */
    firstWeekRequeueMin: num(env.DENTVID_FIRST_WEEK_REQUEUE_MIN, 45),
    /** …and the owner is told after this many minutes (DENTVID_FIRST_WEEK_ALERT_MIN). */
    firstWeekAlertMin: num(env.DENTVID_FIRST_WEEK_ALERT_MIN, 120),
  };
}

/* ------------------------------------------------------------------ alerts */

export type Severity = "urgent" | "warning" | "good";

export type ClinicRef = {
  id: string;
  name?: string | null;
  country?: string | null;
  tier?: string | null;
  email?: string | null;
};

export type OwnerAlert = {
  /** Incident key: one email per key per UTC day. No clinic data beyond ids. */
  key: string;
  severity: Severity;
  titleTr: string;
  titleEn: string;
  clinic?: ClinicRef;
  /** What happened. */
  what: string[];
  /** What the system already did. */
  done: string[];
  /** What the owner should do; empty → "nothing". */
  todo: string[];
  /** Small label/value table (tier, error, counts). */
  facts?: [string, string][];
  /**
   * An hourly budget of its own instead of the shared maxPerHour, for alerts
   * that come in bursts from ordinary use ("declines": a dentist declining a
   * week of videos). They never use up the budget urgent alerts need.
   */
  budget?: "declines" | "summary";
};

const SEVERITY: Record<Severity, { tr: string; en: string; color: string; bg: string }> = {
  urgent: { tr: "ACİL", en: "URGENT", color: "#8a1f1f", bg: "#fbeaea" },
  warning: { tr: "DİKKAT", en: "HEADS-UP", color: "#7a4b00", bg: "#fdf1dc" },
  good: { tr: "GÜZEL HABER", en: "GOOD NEWS", color: "#0f5c5c", bg: "#e6f2ef" },
};

const DAY = 86_400;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const hourOf = (d: Date) => d.toISOString().slice(0, 13);

export const clinicLabel = (c: ClinicRef) => (c.name?.trim() ? `${c.name.trim()} (${c.id})` : c.id);
const short = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Error text safe to put in an email: one line, short, no bearer tokens or keys. */
export function cleanError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? "");
  return short(
    raw
      .replace(/\s+/g, " ")
      .replace(/(bearer\s+)[\w.-]+/gi, "$1***")
      .replace(/\b(sk|re|pk|rk)_[A-Za-z0-9_-]{8,}/g, "$1_***")
      .trim(),
    240,
  );
}

/**
 * A mail subject is one header line. A clinic name is typed by the clinic
 * (older profiles may hold a line break), so every subject is folded to one
 * line before it is sent (security round 3: no header injection, and no
 * alert silently refused by the mail API because of a stray newline).
 */
export const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export function alertSubject(a: OwnerAlert): string {
  const s = SEVERITY[a.severity];
  const who = a.clinic?.name?.trim() ? ` — ${a.clinic.name.trim()}` : "";
  return short(oneLine(`[DentVideo] ${s.tr}: ${a.titleTr} / ${s.en}: ${a.titleEn}${who}`), 180);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const ALERT_FOOTER = "One email per incident per day. Kill switch: DENTVID_OWNER_ALERTS=off. See docs/SECURITY.md → Owner alerts.";

function shell(title: string, preheader: string, inner: string, footer = ALERT_FOOTER): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#faf7f2;font-family:${FONT};color:#14211f;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#faf7f2"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 4px 12px;font-size:17px;font-weight:700;color:#14211f">Dent<span style="color:#0f5c5c">Video</span> <span style="font-weight:500;color:#5b6a67;font-size:13px">ops</span></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e8e1d5;border-radius:14px;padding:20px 18px">${inner}</td></tr>
<tr><td style="padding:12px 4px 0;font-size:11px;line-height:16px;color:#5b6a67">${esc(footer)}</td></tr>
</table></td></tr></table></body></html>`;
}

function section(trTitle: string, enTitle: string, lines: string[]): string {
  if (!lines.length) return "";
  const items = lines.map((l) => `<li style="margin:0 0 4px">${esc(l)}</li>`).join("");
  return `<p style="margin:16px 0 4px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#5b6a67">${esc(trTitle)} · ${esc(enTitle)}</p><ul style="margin:0;padding:0 0 0 18px;font-size:15px;line-height:22px">${items}</ul>`;
}

function factsTable(rows: [string, string][]): string {
  if (!rows.length) return "";
  const tr = rows
    .map(
      ([k, v]) =>
        `<tr><td valign="top" style="padding:4px 10px 4px 0;font-size:13px;color:#5b6a67;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;font-size:14px;color:#14211f;word-break:break-word">${esc(v)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0;width:100%;background:#faf7f2;border-radius:10px"><tr><td style="padding:8px 12px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${tr}</table></td></tr></table>`;
}

function clinicFacts(c: ClinicRef | undefined): [string, string][] {
  if (!c) return [];
  return [
    ["Klinik / Clinic", c.name?.trim() || "(no name)"],
    ["ID", c.id],
    ...(c.tier ? ([["Plan", c.tier]] as [string, string][]) : []),
    ...(c.country ? ([["Ülke / Country", c.country]] as [string, string][]) : []),
    ...(c.email ? ([["E-posta / Email", c.email]] as [string, string][]) : []),
  ];
}

export function renderAlert(a: OwnerAlert): { subject: string; text: string; html: string } {
  const subject = alertSubject(a);
  const s = SEVERITY[a.severity];
  const todo = a.todo.length ? a.todo : ["Nothing — this is for your information."];
  const facts = [...clinicFacts(a.clinic), ...(a.facts ?? [])];
  const text = [
    `${s.tr} / ${s.en}: ${a.titleTr} / ${a.titleEn}`,
    "",
    "Ne oldu / What happened:",
    ...a.what.map((l) => `- ${l}`),
    ...(facts.length ? ["", ...facts.map(([k, v]) => `${k}: ${v}`)] : []),
    "",
    "Sistem ne yaptı / What the system already did:",
    ...(a.done.length ? a.done : ["Nothing automatic for this one."]).map((l) => `- ${l}`),
    "",
    "Senin yapman gereken / What you should do:",
    ...todo.map((l) => `- ${l}`),
    "",
    "—",
    "One email per incident per day. Kill switch: DENTVID_OWNER_ALERTS=off.",
  ].join("\n");
  const inner = [
    `<p style="margin:0"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${s.bg};color:${s.color};font-size:12px;font-weight:700;letter-spacing:.04em">${s.tr} · ${s.en}</span></p>`,
    `<h1 style="margin:10px 0 0;font-size:20px;line-height:26px;font-weight:700">${esc(a.titleTr)}</h1>`,
    `<p style="margin:2px 0 0;font-size:15px;line-height:21px;color:#3d4c49">${esc(a.titleEn)}</p>`,
    section("Ne oldu", "What happened", a.what),
    factsTable(facts),
    section("Sistem ne yaptı", "Already done", a.done.length ? a.done : ["Nothing automatic for this one."]),
    section("Senin yapman gereken", "What you should do", todo),
  ].join("");
  return { subject, text, html: shell(subject, a.what[0] ?? a.titleEn, inner) };
}

/* ------------------------------------------------------------------ delivery */

export type Mail = { subject: string; text: string; html: string };
export type MailSender = (msg: Mail) => Promise<boolean>;
export type DeliverResult = "sent" | "failed" | "deduped" | "muted" | "disabled" | "no_recipient";

export type AlertDeps = {
  store: OpsStore | null;
  send: MailSender;
  env?: Env;
  now?: () => Date;
  log?: (level: "info" | "warn" | "error", msg: string, extra?: Record<string, unknown>) => void;
};

/** In-process de-duplication when the store is unreachable (so Redis down ≠ storm). */
const localOnce = new Map<string, number>();
export function _resetLocalOnce() {
  localOnce.clear();
}

async function once(store: OpsStore | null, key: string, ttlSec: number, now: Date): Promise<boolean> {
  if (store) {
    try {
      return await store.setNx(key, ttlSec);
    } catch {
      // fall through to the in-process gate
    }
  }
  const until = localOnce.get(key) ?? 0;
  if (until > now.getTime()) return false;
  localOnce.set(key, now.getTime() + ttlSec * 1000);
  return true;
}

async function safe<T>(p: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await p();
  } catch {
    return fallback;
  }
}

export const ALERT_LOG_KEY = (day: string) => `dv:ops:alerts:${day}`;

/**
 * Send one alert to the owner unless: alerts are switched off; this incident
 * key was already sent today; or more than `maxPerHour` alerts went out this
 * clock hour (then one "muted" note, then silence until the next hour).
 * Every alert raised (sent or not) is logged once per key and day for the
 * daily digest. An alert that was muted or whose email failed does not use up
 * its key: the next time the incident is raised (next hour, next run) it is
 * sent, so a Resend outage or a noisy hour never hides an incident for the
 * rest of the day. Never throws.
 */
export async function deliverAlert(deps: AlertDeps, a: OwnerAlert): Promise<DeliverResult> {
  const env = deps.env ?? {};
  const now = deps.now?.() ?? new Date();
  const log = deps.log ?? (() => {});
  const day = dayOf(now);
  const dedupeKey = `dv:alert:${a.key}:${day}`;
  // Give the key back so a later raise of the same incident is delivered.
  const release = async () => {
    localOnce.delete(dedupeKey);
    if (deps.store) await safe(() => deps.store!.del(dedupeKey), undefined);
  };
  let claimed = false;
  try {
    log("warn", `owner alert: ${a.titleEn}`, { key: a.key, clinicId: a.clinic?.id, severity: a.severity });
    if (!alertsEnabled(env)) return "disabled";
    if (!(await once(deps.store, dedupeKey, 2 * DAY, now))) return "deduped";
    claimed = true;
    if (deps.store && (await safe(() => deps.store!.setNx(`dv:alertlog:${a.key}:${day}`, 2 * DAY), false))) {
      const entry = JSON.stringify({ at: now.toISOString(), severity: a.severity, title: a.titleEn, key: a.key, clinic: a.clinic?.name ?? a.clinic?.id ?? null });
      await safe(() => deps.store!.push(ALERT_LOG_KEY(day), entry, 3 * DAY, 200), undefined);
    }
    const max = a.budget === "declines" ? thresholds(env).declinesPerHour : thresholds(env).maxPerHour;
    const hourKey = a.budget ? `dv:alert:hour:${a.budget}:${hourOf(now)}` : `dv:alert:hour:${hourOf(now)}`;
    const sentThisHour = deps.store ? await safe(() => deps.store!.incr(hourKey, 2 * 3600), 0) : 0;
    if (sentThisHour > max) {
      if (sentThisHour === max + 1) {
        await safe(() => deps.send(renderAlert(a.budget === "declines" ? declinesMutedAlert(max) : mutedAlert(max))), false);
      }
      log("error", "owner alert muted (hourly cap)", { key: a.key, budget: a.budget ?? "shared" });
      await release();
      return "muted";
    }
    const ok = await deps.send(renderAlert(a));
    if (!ok) {
      log("error", "owner alert not delivered", { key: a.key });
      // No transport configured at all: keep the key (retrying cannot help, and the log has it).
      if ((deps.send as { configured?: boolean }).configured !== false) await release();
    }
    return ok ? "sent" : "failed";
  } catch (e) {
    log("error", "owner alert failed", { key: a.key, err: (e as Error).message });
    if (claimed) await release();
    return "failed";
  }
}

function mutedAlert(max: number): OwnerAlert {
  return {
    key: "muted",
    severity: "urgent",
    titleTr: "Çok fazla uyarı — bu saat sessize alındı",
    titleEn: "Too many alerts — muted for this hour",
    what: [`More than ${max} different alerts were raised within one hour. Something broad is probably wrong (database, Redis, Anthropic, ElevenLabs or the worker).`],
    done: ["Further alerts this hour are only logged (and counted in tomorrow's digest). Alerts resume next hour."],
    todo: ["Check the worker logs and /dentvideo/admin now."],
  };
}

function declinesMutedAlert(max: number): OwnerAlert {
  return {
    key: "muted:declines",
    severity: "warning",
    titleTr: "Bu saat çok video reddedildi, gerisi özette",
    titleEn: "Many videos declined this hour, the rest are in the digest",
    what: [`More than ${max} videos were declined in the app within one hour, so the declines after this one are not emailed one by one.`],
    done: [
      "Every decline and its note is saved on its video, and next Monday's planning reads them all.",
      "The declines after this one are listed in tomorrow's digest. Other alerts are not affected: declines have their own hourly budget.",
    ],
    todo: ["Open /dentvideo/admin to read the declines and reply to the dentists."],
  };
}

/** A Resend transport to OWNER_ALERT_EMAIL. Never throws; false when it cannot send. */
export function resendSender(env: Env, fetchImpl: typeof fetch = fetch): MailSender & { configured: boolean } {
  const to = env.OWNER_ALERT_EMAIL?.trim();
  const key = env.RESEND_API_KEY?.trim();
  const from = env.DENTVIDEO_EMAIL_FROM || "DentVideo <hello@dentvideo.com>";
  const send = (async (msg: Mail) => {
    if (!to || !key) return false;
    try {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject: oneLine(msg.subject), text: msg.text, html: msg.html }),
        signal: AbortSignal.timeout(15_000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }) as MailSender & { configured: boolean };
  send.configured = !!to && !!key;
  return send;
}

/**
 * Count one event in this clock hour; true exactly when the count reaches
 * the threshold (so a spike raises one alert, not one per event).
 */
export async function countSpike(store: OpsStore | null, metric: string, threshold: number, now = new Date()): Promise<{ count: number; tripped: boolean }> {
  if (!store) return { count: 0, tripped: false };
  // Hourly buckets, kept two days: the spike check reads this hour, the digest the last 24.
  const count = await safe(() => store.incr(`dv:ops:count:${metric}:${hourOf(now)}`, 2 * DAY), 0);
  return { count, tripped: count === threshold };
}

/** The sum of a metric's hourly buckets over the 24 hours before `now`. */
export async function sumLastDay(store: OpsStore | null, metric: string, now = new Date()): Promise<number> {
  if (!store) return 0;
  let total = 0;
  for (let h = 0; h < 24; h++) {
    const v = await safe(() => store.get(`dv:ops:count:${metric}:${hourOf(new Date(now.getTime() - h * 3600_000))}`), null);
    total += Number(v ?? 0) || 0;
  }
  return total;
}

/** Alerts raised in the 24 hours before `now` (from the per-day logs deliverAlert keeps). */
export async function alertsLastDay(store: OpsStore | null, now = new Date()): Promise<{ at: string; severity: string; title: string; key: string; clinic: string | null }[]> {
  if (!store) return [];
  const since = now.getTime() - DAY * 1000;
  const days = [dayOf(new Date(since)), dayOf(now)].filter((d, i, a) => a.indexOf(d) === i);
  const out = [];
  for (const d of days) {
    for (const raw of await safe(() => store.list(ALERT_LOG_KEY(d)), [] as string[])) {
      try {
        const e = JSON.parse(raw) as { at: string; severity: string; title: string; key: string; clinic: string | null };
        if (Date.parse(e.at) >= since && Date.parse(e.at) <= now.getTime()) out.push(e);
      } catch {
        // ignore
      }
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}

/* ------------------------------------------------------------- week state */

/**
 * What the clinic's library may say about this week's run, written by the
 * worker and read by the web app — never an error message:
 *   retrying  a run failed for a passing reason and is being retried
 *   delayed   it failed after every retry; the owner has been alerted
 */
export type WeekDelay = "retrying" | "delayed";
export const weekStateKey = (clinicId: string, week: string) => `dv:weekstate:${clinicId}:${week}`;

/* ------------------------------------------------------------ the alerts */

const tierLabel = (c: ClinicRef) => (c.tier ? c.tier : "unknown tier");

/** The admin page of one clinic, as a link for an alert. */
export const adminClinicUrl = (clinicId: string) => `https://dentvideo.com/admin/clinic/${encodeURIComponent(clinicId)}`;

/** Why a dentist declined a video: the tag the app puts in front of the note (web lib/dentvid/app-ui.ts DECLINE_REASONS). */
export type DeclineReasonTag = "wrong" | "notUs" | "look" | "other";
/** The words the dentist tapped, as the English app shows them. */
const DECLINE_REASON_LABEL: Record<DeclineReasonTag, string> = {
  wrong: "Something is wrong or unclear",
  notUs: "Not a topic for our clinic",
  look: "Doesn't look right",
  other: "Something else",
};

/**
 * Why a provider refuses, read from the reason its free check or a refused call gave
 * (provider-health.ts probeAnthropic / probeElevenLabs, retry.ts providerRefused):
 *   quota    the balance, credit, plan quota or spend limit is used up (402, a 429 or 400 that
 *            names credit, billing or quota, ElevenLabs' used-up characters): top up.
 *   auth     the key itself is refused (401, 403, invalid or revoked key, missing permission,
 *            a deactivated account): a new key, not a top-up.
 *   missing  the worker has no key at all.
 *   other    none of these words: the reason is shown as it is.
 * Before 2026-12-02 every refusal was titled "balance or quota", so a rejected key sent the owner
 * to the billing page.
 */
export type RefusalKind = "quota" | "auth" | "missing" | "other";
export function refusalKind(reason: string): RefusalKind {
  if (/_API_KEY is not set/i.test(reason)) return "missing";
  if (/\b402\b|payment required|insufficient[_ ]quota|quota[_ ]exceeded|exceeded your current quota|quota used up|credit balance|\bcredits?\b|billing|spend[_ ]limit|organization_on_hold/i.test(reason)) return "quota";
  if (/\b40[13]\b|authentication_error|permission_error|invalid[_ ]api[_ ]key|invalid x-api-key|incorrect api key|\bapi key\b|unauthori[sz]ed|forbidden|account_deactivated/i.test(reason)) return "auth";
  return "other";
}

export const alerts = {
  cancelRequested(a: { clinic: ClinicRef; plan: string; subscriptionId: string | null; renewsAt: string | null; email: string | null }): OwnerAlert {
    return {
      key: `cancel_request:${a.clinic.id}`,
      severity: "urgent",
      titleTr: "Bir klinik iptal istiyor",
      titleEn: "A clinic asked to cancel",
      clinic: a.clinic,
      what: ["The clinic tapped “Ask to cancel” in Settings (online billing is off, so it cannot cancel there itself). We promised to cancel it today and confirm by email."],
      facts: [
        ["Plan", a.plan],
        ["Dodo subscription", a.subscriptionId ?? "none recorded"],
        ["Renews / ends", a.renewsAt ?? "unknown"],
        ["Reply to", a.email ?? "the clinic's login address (see /dentvideo/admin)"],
      ],
      done: ["Nothing was cancelled yet: no Dodo API key on the server.", "The clinic was told: cancelled today, confirmed by email, the plan runs to the end of the period paid for."],
      todo: ["Today: cancel the subscription in the Dodo dashboard at the end of the current period (not immediately).", "Reply to the clinic to confirm, in its language. The webhook keeps its plan active until the period ends."],
    };
  },

  providerDown(a: { provider: "Anthropic" | "OpenAI" | "ElevenLabs"; reason: string; when: "preflight" | "daily"; clinic?: ClinicRef; week?: string; fallback?: boolean }): OwnerAlert {
    const kind = refusalKind(a.reason);
    const envName = `${a.provider === "ElevenLabs" ? "ELEVENLABS" : a.provider.toUpperCase()}_API_KEY`;
    const retry = "then retry the failed week jobs (BullMQ queue dentvid → failed → retry, or requeue in /dentvideo/admin).";
    const title = {
      auth: { tr: `${a.provider} API anahtarını reddediyor`, en: `${a.provider} is refusing: API key rejected` },
      missing: { tr: `${a.provider} API anahtarı tanımlı değil`, en: `${a.provider}: API key not set` },
      quota: { tr: `${a.provider} hesabı reddediyor: bakiye/kota`, en: `${a.provider} is refusing: balance or quota` },
      other: { tr: `${a.provider} istekleri reddediyor`, en: `${a.provider} is refusing requests` },
    }[kind];
    const todo = {
      auth: `Replace the ${a.provider} API key: it is wrong, revoked, or lacks a permission it needs. Create a new key in the ${a.provider} console, paste it only into ${envName} on the worker in Coolify, redeploy the worker, ${retry} Topping up does not fix this.`,
      missing: `Set ${envName} on the worker in Coolify (paste it only there), redeploy the worker, ${retry}`,
      quota: `Top up or raise the ${a.provider} plan (billing, credit, quota), ${retry}`,
      other: `Check the ${a.provider} account (billing, quota, API key) against the reason above, ${retry}`,
    }[kind];
    return {
      // One per provider and kind of refusal: a bad key and an empty balance on the same day are two alerts.
      key: `provider_down:${a.provider.toLowerCase()}${kind === "quota" ? "" : `:${kind}`}`,
      severity: "urgent",
      titleTr: title.tr,
      titleEn: title.en,
      ...(a.clinic ? { clinic: a.clinic } : {}),
      what: [
        a.when === "preflight"
          ? `Before starting ${a.week ? `the week of ${a.week}` : "a week"} for a paying clinic, the free ${a.provider} check failed: ${a.reason}. No paid call was made.`
          : `The daily ${a.provider} check (free endpoints only) failed: ${a.reason}.`,
      ],
      facts: [["Provider", a.provider], ["Reason", a.reason]],
      done: [
        a.fallback
          ? "Work that does not need this provider goes on while this lasts."
          : "Week jobs stop before spending and are retried with growing waits; the clinic's library shows the calm “taking longer” note. No email went to the clinic.",
      ],
      todo: [todo],
    };
  },

  ttsQuotaLow(a: {
    left: number;
    limit: number;
    need: number;
    weeks: number;
    perBatch: number;
    payingClinics: number;
    clinicsPerMonth: number;
    /** Practice clinics (14 narrations a week) the plan carries; absent from older callers. */
    practiceClinicsPerMonth?: number;
    narrationsPerWeek?: number;
    resetsAt: string | null;
    urgent: boolean;
  }): OwnerAlert {
    const n = (x: number) => x.toLocaleString("en-US");
    return {
      key: "tts_quota_low",
      severity: a.urgent ? "urgent" : "warning",
      titleTr: a.urgent ? "ElevenLabs karakterleri bu haftaya yetmiyor" : "ElevenLabs karakterleri ay sonuna yetmeyecek",
      titleEn: a.urgent ? "ElevenLabs characters will not cover this week's videos" : "ElevenLabs characters will run out before the plan resets",
      what: [
        a.urgent
          ? `${n(a.left)} narration characters are left on the ElevenLabs plan; the next weekly batch for ${a.payingClinics} paying clinic(s) needs about ${n(a.perBatch)}. Narration has no fallback: when the characters run out, week videos fail.`
          : `${n(a.left)} narration characters are left on the ElevenLabs plan; ${a.payingClinics} paying clinic(s) need about ${n(a.need)} for the ${a.weeks} weekly batch(es) before it resets.`,
        a.practiceClinicsPerMonth !== undefined
          ? `The plan's ${n(a.limit)} characters a month carry about ${a.clinicsPerMonth} Starter clinic(s) (5 narrations a week) or ${a.practiceClinicsPerMonth} Practice clinic(s) (14 a week: 7 videos, each also in a second language).`
          : `The plan's ${n(a.limit)} characters a month carry about ${a.clinicsPerMonth} paying clinic(s) every week.`,
      ],
      facts: [
        ["Characters left", n(a.left)],
        ["Plan limit", n(a.limit)],
        ["Needed until reset", n(a.need)],
        ["Plan resets", a.resetsAt ?? "unknown"],
        ["Paying clinics", String(a.payingClinics)],
        ...(a.narrationsPerWeek !== undefined ? [["Narrations a week", n(a.narrationsPerWeek)] as [string, string]] : []),
      ],
      done: ["Nothing yet: this is a look-ahead from the free subscription check. Weeks still run while characters are left."],
      todo: [
        "Upgrade the ElevenLabs plan (or turn on usage-based billing) before the next Saturday 18:00 UTC batch, then nothing else is needed.",
      ],
    };
  },

  weekFailed(a: { clinic: ClinicRef; week: string; attempts: number; error: string; permanent: boolean }): OwnerAlert {
    return {
      key: `week_failed:${a.clinic.id}:${a.week}`,
      severity: "urgent",
      titleTr: "Haftalık videolar üretilemedi",
      titleEn: "A paying clinic's week failed",
      clinic: a.clinic,
      what: [`The week of ${a.week} could not be made for this paying clinic${a.permanent ? " (a permanent error — retrying would not help)" : ` after ${a.attempts} attempts`}.`],
      facts: [["Error", a.error]],
      done: [
        a.permanent ? "Not retried: the error will not go away by itself." : `Retried automatically ${Math.max(0, a.attempts - 1)} time(s) with growing waits.`,
        "The clinic's library shows a calm “your videos are delayed, we're on it” note — no error text — and a “Try again now” button that queues the week once more (the spend guard still caps the runs).",
        "No email went to the clinic.",
      ],
      todo: [
        "Look at the error above and the worker logs (job id week:" + a.clinic.id + ":" + a.week + ").",
        "When the cause is fixed, retry that job (BullMQ queue dentvid → failed → retry). The library updates itself and the clinic gets the usual “videos ready” email.",
        "If it will take more than a day, write the clinic a short note.",
      ],
    };
  },

  /**
   * A week short of what the plan promises. `wanted` is the promised size (Practice 7), also when the
   * spend guard refused the Practice extras and the week was made at Starter's size (`downgrade`).
   */
  thinWeek(a: {
    clinic: ClinicRef;
    week: string;
    usable: number;
    wanted: number;
    reasons: string[];
    /** Practice extras refused: the week was made at Starter's size, without its second-language versions. */
    downgrade?: { reason: string; parked: boolean; language: string | null };
  }): OwnerAlert {
    const missing = Math.max(0, a.wanted - a.usable);
    const d = a.downgrade;
    return {
      key: `thin_week:${a.clinic.id}:${a.week}`,
      // The plan promises its week every Monday: any week short of that is a broken promise, not a warning.
      severity: "urgent",
      titleTr: d ? "Practice haftası Starter boyutunda teslim edildi" : "Eksik hafta teslim edildi",
      titleEn: d ? "A Practice week was delivered at Starter size" : "A short week was delivered",
      clinic: a.clinic,
      what: [
        d
          ? `Only ${a.usable} of ${a.wanted} promised videos are in the library for the week of ${a.week}: ${missing} video${missing === 1 ? "" : "s"} missing because the spend guard refused the Practice extras (${d.reason}).`
          : `Only ${a.usable} of ${a.wanted} promised videos are in the library for the week of ${a.week} (${missing} missing), even after re-attempts and extra topics.`,
        ...(d?.language ? [`The ${d.language} second-language versions of the week are missing too.`] : []),
      ],
      facts: [
        ["Week", a.week],
        ["Delivered", `${a.usable} of ${a.wanted}`],
        ...(d ? ([["Second language", d.language ? `${d.language}: not made` : "none"]] as [string, string][]) : []),
        ...a.reasons.slice(0, 8).map((r, i) => [`Missing ${i + 1}`, r] as [string, string]),
      ],
      done: d
        ? [
            "The week was made at Starter's size so the clinic is not left with nothing; the ready email says the extras follow.",
            d.parked
              ? "The missing videos and the second-language versions are parked: they are made by themselves once the spend guard has room (checked every 15 minutes, dropped with an alert after 7 days)."
              : "The extras could not be parked (Redis): they will not follow by themselves.",
          ]
        : ["Each failed video was re-attempted once, and extra topics were tried to fill the week.", "The usable videos are in the clinic's library; the clinic got the usual email.", "Nothing more is made on its own: no automatic top-up after this."],
      todo: d
        ? ["Check the spend caps in /dentvideo/admin/system (DENTVID_CLINIC_DAILY_USD_CAP and the global caps).", d.parked ? "Nothing else unless the extras are still missing tomorrow." : "Requeue the week in /dentvideo/admin once there is room (it makes only the missing videos)."]
        : ["Look at the reasons. If it is the profile (an unusual service, language), check it in /dentvideo/admin.", "Requeue the week in /dentvideo/admin (it makes only the missing videos), or write to the clinic."],
    };
  },

  /** Practice: some of a week's second-language versions were not made (entitlements.ts, jobs.ts makeTranslations). */
  secondLanguageShort(a: { clinic: ClinicRef; week: string; language: string; made: number; wanted: number; reasons: string[] }): OwnerAlert {
    return {
      key: `second_language_short:${a.clinic.id}:${a.week}`,
      severity: "warning",
      titleTr: "İkinci dil sürümlerinin bir kısmı yapılamadı",
      titleEn: "Some second-language versions were not made",
      clinic: a.clinic,
      what: [`${a.made} of ${a.wanted} ${a.language} versions of the week of ${a.week} are in the library (Practice plan).`],
      facts: [["Week", a.week], ["Language", a.language], ["Made", `${a.made} of ${a.wanted}`], ...a.reasons.slice(0, 8).map((r, i) => [`Not made ${i + 1}`, r] as [string, string])],
      done: [
        "The clinic's first-language videos are all stored and announced as usual; a failed version never stops them.",
        "A version the compliance or accuracy review turned down is not stored (it never reaches the clinic).",
      ],
      todo: ["Look at the reasons. A review refusal needs nothing; a technical one may be worth a word to the clinic."],
    };
  },

  changeFailed(a: { clinic: ClinicRef; requestId: string; itemId: string; reason: "busy" | "technical"; error: string }): OwnerAlert {
    return {
      key: `change_failed:${a.requestId}`,
      severity: "warning",
      titleTr: "Video değişiklik isteği yapılamadı",
      titleEn: "A video change request could not be made",
      clinic: a.clinic,
      what: [
        a.reason === "busy"
          ? "A clinic asked for a change to one video, and the spend guard refused it (a cap was reached)."
          : "A clinic asked for a change to one video, and re-making it failed for a technical reason.",
      ],
      facts: [
        ["Request", a.requestId],
        ["Video", a.itemId],
        ["Error", a.error],
      ],
      done: [
        "The clinic's current video is unchanged and still in its library.",
        "The app shows the clinic that the change could not be made this time. Nothing was retried automatically, so nothing was spent twice.",
      ],
      todo: ["Look at the error. If it was passing, the clinic can ask again (it counts toward its 3 a week); or reply to the clinic in person."],
    };
  },

  retention(a: { mode: "dry-run" | "delete"; stamped: number; cleared: number; noticed: number; deleted: { clinics: number; items: number; files: number }; due: { clinics: number; items: number; files: number }; errors: string[] }): OwnerAlert {
    const dry = a.mode === "dry-run";
    return {
      key: `retention:${a.mode}`,
      severity: a.errors.length ? "warning" : "good",
      titleTr: dry ? "Arşiv saklama: deneme çalıştırması" : "Arşiv saklama: süresi dolan videolar silindi",
      titleEn: dry ? "Library retention: dry run" : "Library retention: expired libraries deleted",
      what: [
        dry
          ? `Dry run (DENTVID_RETENTION_MODE=dry-run): ${a.due.clinics} ended plan(s) are past their 90 days; nothing was deleted or emailed.`
          : `${a.deleted.clinics} clinic(s) whose plan ended more than 90 days ago had their videos and files deleted.`,
      ],
      facts: [
        [dry ? "Would delete · clinics" : "Deleted · clinics", String(dry ? a.due.clinics : a.deleted.clinics)],
        [dry ? "Would delete · videos" : "Deleted · videos", String(dry ? a.due.items : a.deleted.items)],
        [dry ? "Would delete · files" : "Deleted · files", String(dry ? a.due.files : a.deleted.files)],
        ["Plans marked ended", String(a.stamped)],
        ["Re-subscribed (dates cleared)", String(a.cleared)],
        ["Reminder emails", String(a.noticed)],
        ...a.errors.slice(0, 3).map((e, i) => [`Error ${i + 1}`, e] as [string, string]),
      ],
      done: [
        "Only clinics whose plan is cancelled were looked at; active, paused and trial clinics are never touched.",
        "Each clinic's settings and logo are kept, so it can choose a plan again.",
      ],
      todo: dry ? ["When the numbers look right, set DENTVID_RETENTION_MODE=delete on the worker."] : [],
    };
  },

  dispatchMissing(a: { week: string; activeClinics: number; jobs: number; missing: number; requeued: number; reason: string }): OwnerAlert {
    return {
      key: `dispatch:${a.week}`,
      severity: "urgent",
      titleTr: "Haftalık üretim başlamadı",
      titleEn: "Weekly dispatch did not run",
      what: [`At the Saturday 19:30 UTC check, ${a.activeClinics} paying clinic(s) should have the coming week's job, but ${a.missing} had none (${a.reason}).`],
      facts: [
        ["Week", a.week],
        ["Active clinics", String(a.activeClinics)],
        ["Jobs found", String(a.jobs)],
      ],
      done: [a.requeued ? `Queued the ${a.requeued} missing week(s) now (same job ids, so nothing doubles).` : "Could not queue the missing weeks (see the logs)."],
      todo: ["Check that the worker is running and its weekly scheduler exists (dentvid-monday, Saturday 18:00 UTC).", "Watch the batch over the weekend: every clinic is due by Monday 07:00 in its own time zone."],
    };
  },

  firstWeekLate(a: { clinic: ClinicRef; paidAt: string; minutes: number; requeued: boolean; jobState: string; returning?: boolean }): OwnerAlert {
    return {
      key: `first_week_late:${a.clinic.id}`,
      severity: "urgent",
      titleTr: a.returning ? "Geri dönen müşterinin haftası gecikti" : "Yeni müşterinin ilk haftası gecikti",
      titleEn: a.returning ? "Week not delivered 2 h after a clinic came back" : "First week not delivered 2 h after payment",
      clinic: a.clinic,
      what: [`This clinic paid ${a.minutes} minutes ago (${a.paidAt.slice(0, 16).replace("T", " ")} UTC) and still has no videos.`],
      facts: [["Job state", a.jobState]],
      done: [
        a.requeued ? "The first week was re-queued automatically at 45 minutes (idempotent job id)." : "The job is still queued or running; it was not re-queued.",
        "The clinic sees “your first week is being made”, and a calm “taking longer than usual” note if it failed.",
      ],
      todo: ["Check the worker (is it up? is a long Monday queue ahead of it?).", `A brand-new customer is waiting — consider a short personal note${a.clinic.email ? ` to ${a.clinic.email}` : ""}.`],
    };
  },

  webhookSignatures(a: { count: number; threshold: number }): OwnerAlert {
    return {
      key: "webhook_sig",
      severity: "warning",
      titleTr: "Ödeme webhook imza hataları",
      titleEn: "Payment webhook signature failures",
      what: [`${a.count} Dodo webhook calls in the last hour had an invalid signature (threshold ${a.threshold}).`],
      done: ["They were refused (401) and changed nothing. Dodo retries real events for days."],
      todo: [
        "If you rotated the webhook secret in Dodo, update DODO_WEBHOOK_SECRET on the web app — until then real payments are not recorded.",
        "Otherwise it is probably noise from a scanner; nothing to do.",
      ],
    };
  },

  webhookError(a: { event: string; error: string; clinic?: ClinicRef }): OwnerAlert {
    return {
      key: `webhook_error:${a.event}`,
      severity: "urgent",
      titleTr: "Ödeme olayı işlenemedi",
      titleEn: "Payment webhook processing failed",
      clinic: a.clinic,
      what: [`A signed Dodo event (${a.event}) could not be processed.`],
      facts: [["Error", a.error]],
      done: ["Answered 5xx so Dodo retries it (with backoff, for days); a retry that succeeds fixes the plan by itself."],
      todo: ["Check the web app logs and Liman. If a clinic paid but still shows unpaid, set its plan by hand in /dentvideo/admin or replay the event from Dodo."],
    };
  },

  /**
   * A paying clinic's payment failed, or its subscription stopped. What the clinic was told by email:
   *   clinicEmailed          the payment-problem email (what happened, how to update its card);
   *   cancellationConfirmed  the written confirmation of a cancellation (web billing-confirm-email.ts):
   *                          the day its weekly videos stop and how long its library stays. Only for a
   *                          cancellation; a payment problem keeps its own wording.
   * Neither: no email from DentVideo.
   */
  customerAtRisk(a: { clinic: ClinicRef; event: string; from: string; to: string; clinicEmailed?: boolean; cancellationConfirmed?: boolean }): OwnerAlert {
    const failed = /failed|on_hold|past_due/.test(a.event);
    return {
      key: `at_risk:${a.clinic.id}:${a.event}`,
      severity: "warning",
      titleTr: failed ? "Müşteri ödemesi başarısız" : "Müşteri aboneliği durdu",
      titleEn: failed ? "Customer payment failed" : "Customer subscription stopped",
      clinic: a.clinic,
      what: [`Dodo sent ${a.event}: plan ${a.from} → ${a.to} (${tierLabel(a.clinic)}).`],
      done: [
        a.to === "active" ? "Nothing changed yet — the clinic keeps access through Dodo's grace period." : "The clinic keeps its videos; new weeks stop until it pays again.",
        a.cancellationConfirmed && !failed
          ? "The clinic was emailed a confirmation of the end date and how long its library stays (in its language, once)."
          : a.clinicEmailed
            ? "The clinic was emailed what happened and how to update its card (in its language, once per incident); the app shows “update your payment” instead of the plan picker."
            : "No email was sent to the clinic by DentVideo (Dodo sends its own payment notices).",
      ],
      todo: failed
        ? [`Write a friendly note${a.clinic.email ? ` to ${a.clinic.email}` : ""}: their card may have expired; the billing portal link is in Settings.`]
        : [`Ask${a.clinic.email ? ` ${a.clinic.email}` : " the clinic"} why — one honest question often brings them back, and the answer is worth having.`],
    };
  },

  emailFailures(a: { count: number; threshold: number; lastError: string }): OwnerAlert {
    return {
      key: "email_failures",
      severity: "urgent",
      titleTr: "E-postalar gönderilemiyor",
      titleEn: "Emails are failing to send",
      what: [`${a.count} emails to clinics failed in the last hour (threshold ${a.threshold}).`],
      facts: [["Last error", a.lastError]],
      done: ["Lifecycle reminders release their claim and try again next hour; welcome emails are retried with the next Dodo retry or not at all.", "“Videos ready” emails are not retried — the videos are in the library either way."],
      todo: ["Check Resend (API key, domain verification, sending limits) at resend.com."],
    };
  },

  errorSpike(a: { kind: "render" | "5xx"; count: number; threshold: number; sample?: string }): OwnerAlert {
    const render = a.kind === "render";
    return {
      key: `spike:${a.kind}`,
      severity: "urgent",
      titleTr: render ? "Video üretim hataları arttı" : "Sunucu hataları arttı (5xx)",
      titleEn: render ? "Render failures spiking" : "Server errors (5xx) spiking",
      what: [`${a.count} ${render ? "video renders failed" : "requests failed with a server error"} in the last hour (threshold ${a.threshold}).`],
      facts: a.sample ? [[render ? "Last error" : "Last route", a.sample]] : [],
      done: render
        ? ["Each failed video is re-attempted once; weeks that fail are retried with backoff; short weeks are topped up once."]
        : ["Nothing automatic — each request failed for its user."],
      todo: render ? ["Check the worker logs: Anthropic / ElevenLabs / Pexels / storage / disk / memory."] : ["Check the web app logs for the route above."],
    };
  },

  newPayingClinic(a: { clinic: ClinicRef; interval?: string | null; returning: boolean; source?: "dodo" | "apple" }): OwnerAlert {
    return {
      key: `new_paying:${a.clinic.id}`,
      severity: "good",
      titleTr: a.returning ? "Bir klinik geri döndü" : "Yeni ödeme yapan klinik",
      titleEn: a.returning ? "A clinic came back" : "New paying clinic",
      clinic: a.clinic,
      what: [
        `${a.clinic.name?.trim() || "A clinic"} ${a.returning ? "re-activated" : "just paid for"} DentVideo ${a.clinic.tier ?? ""}${a.interval ? ` (${a.interval}ly)` : ""}${a.clinic.country ? ` from ${a.clinic.country}` : ""}${a.source === "apple" ? " in the iPhone app (App Store)" : ""}.`,
      ],
      done: ["Plan set to active, this week's videos queued, welcome email sent (once per clinic)."],
      todo: [`Say hello${a.clinic.email ? ` — ${a.clinic.email}` : ""}. A personal line from the founder in the first hour is remembered.`],
    };
  },

  duplicateSubscription(a: { clinic: ClinicRef; existing: string; existingStatus: string; duplicate: string; kept: string }): OwnerAlert {
    return {
      key: `dup_sub:${a.clinic.id}:${a.duplicate}`,
      severity: "urgent",
      titleTr: "Klinik iki kez abone oldu",
      titleEn: "A clinic has two live subscriptions",
      clinic: a.clinic,
      what: [`Subscription ${a.duplicate} became active while the clinic already had ${a.existing} (${a.existingStatus}). The clinic may be charged twice.`],
      facts: [
        ["Existing", `${a.existing} (${a.existingStatus})`],
        ["New", a.duplicate],
        ["Clinic now on", a.kept],
      ],
      done: ["Both subscriptions are recorded (dentvid_subscriptions); the clinic keeps one plan and nothing was cancelled automatically."],
      todo: [
        `In Dodo, cancel the subscription the clinic does not need and refund its charge${a.clinic.email ? `, then tell ${a.clinic.email}` : ""}.`,
        "If the clinic is now on the one you cancel, the next webhook moves it to the other live subscription by itself.",
      ],
    };
  },

  lateActivation(a: { clinic: ClinicRef; subscriptionId: string; event: string; status: string }): OwnerAlert {
    return {
      key: `late_activation:${a.clinic.id}:${a.subscriptionId}`,
      severity: "warning",
      titleTr: "Geç gelen ödeme olayı yok sayıldı",
      titleEn: "A late activation was ignored",
      clinic: a.clinic,
      what: [`Dodo sent ${a.event} for ${a.subscriptionId}, which we already recorded as ${a.status}. Without a newer timestamp (or a Dodo API check) it was not allowed to switch the clinic back on.`],
      done: ["The clinic's plan was left as it was."],
      todo: ["Check the subscription in Dodo. If it really is active again, set the clinic's plan by hand in /dentvideo/admin (or replay the event)."],
    };
  },

  billingDispute(a: { clinic: ClinicRef; event: string; paymentId?: string | null; paused: boolean; resumed?: boolean }): OwnerAlert {
    const dispute = a.event.startsWith("dispute.");
    return {
      key: `billing_dispute:${a.clinic.id}:${a.event}:${a.paymentId ?? ""}`,
      severity: dispute ? "urgent" : "warning",
      titleTr: dispute ? "Ödemeye itiraz (chargeback)" : "İade",
      titleEn: dispute ? "Chargeback / payment dispute" : "Refund",
      clinic: a.clinic,
      what: [`Dodo sent ${a.event}${a.paymentId ? ` for payment ${a.paymentId}` : ""} (${tierLabel(a.clinic)}).`],
      done: [
        a.resumed
          ? "The dispute was won: the clinic had been paused only by this chargeback, so its plan is active again and this week's videos were queued."
          : a.paused
            ? "The clinic was paused: no new weeks are made while the payment is disputed. Its app says the payment is under review and asks it to write to us (no plan picker, so no second subscription)."
            : "The clinic's plan was not changed.",
      ],
      todo: a.resumed
        ? []
        : dispute
          ? ["Answer the dispute in Dodo with the delivery evidence (videos made, emails sent).", "If the dispute is withdrawn and the clinic should carry on, re-activate its plan in /dentvideo/admin (a won dispute does this by itself)."]
          : ["Check the refund in Dodo matches what you agreed with the clinic."],
    };
  },

  /** A DentVideo subscription event with no clinic metadata that could not be matched to exactly one clinic by the customer's email. */
  unmatchedBillingEvent(a: { event: string; subscriptionId: string; email: string | null; reason: "no clinic" | "several clinics" | "no email" | "lookup failed" }): OwnerAlert {
    return {
      key: `unmatched_billing:${a.subscriptionId}:${a.event}`,
      severity: "urgent",
      titleTr: "Ödeme hiçbir klinikle eşleşmedi",
      titleEn: "A DentVideo payment matched no clinic",
      what: [
        `Dodo sent ${a.event} for subscription ${a.subscriptionId} without DentVideo's clinic metadata (e.g. made in the Dodo dashboard or a plain payment link).`,
        a.reason === "several clinics"
          ? `More than one DentVideo clinic belongs to the customer's email (${a.email ?? "?"}), so none was picked.`
          : a.reason === "no clinic"
            ? `No DentVideo clinic owner has the customer's email (${a.email ?? "?"}).`
            : a.reason === "no email"
              ? "The event carries no customer email to look the clinic up by."
              : `Looking the clinic up by the customer's email (${a.email ?? "?"}) failed.`,
      ],
      done: ["Nothing was changed: the webhook never guesses which clinic a payment is for."],
      todo: ["Find the clinic in /dentvideo/admin and set its plan by hand (or ask Dodo to replay the event once the subscription carries metadata.clinic_id).", "If nobody should be paying, refund the subscription in Dodo."],
    };
  },

  /**
   * A signed Dodo event whose buyer-set metadata does not add up: a DentVideo
   * activation for a product that is not a DentVideo plan, or metadata naming
   * a clinic its owner id does not match. Checkout metadata is typed by
   * whoever opens the (static) payment link, so the webhook never acts on it.
   */
  suspiciousBillingEvent(a: { event: string; subscriptionId: string; productId: string | null; reason: "not a DentVideo product" | "owner mismatch" }): OwnerAlert {
    return {
      key: `suspicious_billing:${a.subscriptionId}:${a.event}`,
      severity: "urgent",
      titleTr: "Şüpheli DentVideo ödemesi yok sayıldı",
      titleEn: "A suspicious DentVideo payment was ignored",
      what: [
        a.reason === "not a DentVideo product"
          ? `Dodo sent ${a.event} for subscription ${a.subscriptionId} marked as DentVideo, but its product (${a.productId ?? "none"}) is not a DentVideo plan. Someone may have bought a cheaper product with DentVideo's checkout metadata.`
          : `Dodo sent ${a.event} for subscription ${a.subscriptionId} whose metadata names a clinic that its owner id does not match.`,
      ],
      done: ["Nothing was changed: no clinic was switched on, paused or credited."],
      todo: ["Look the subscription up in Dodo. If it is not a genuine DentVideo purchase, refund or cancel it there."],
    };
  },

  /**
   * App Store (RevenueCat) billing events the owner must know about: a purchase that matched no clinic,
   * a clinic paying in both channels, a refund, a transfer, a sandbox purchase, a missing migration.
   * Apple refunds and cancellations are the customer's to request from Apple; Dodo's are ours to make.
   */
  appStoreBilling(a: {
    kind: "unmatched" | "no_clinic" | "cross_channel" | "apple_duplicate" | "refund" | "refund_reversed" | "transfer" | "sandbox" | "ignored" | "migration_missing" | "web_active" | "takeover_unchecked";
    event: string;
    subscription: string;
    clinic?: ClinicRef;
    /** The other subscription in a conflict (a Dodo id, or another Apple original transaction id). */
    other?: string | null;
    detail?: string | null;
  }): OwnerAlert {
    const who = a.clinic ? a.clinic.name?.trim() || "The clinic" : "Nobody";
    const T: Record<typeof a.kind, { sev: Severity; tr: string; en: string; what: string; done: string; todo: string[] }> = {
      unmatched: {
        sev: "urgent",
        tr: "App Store ödemesi hiçbir hesapla eşleşmedi",
        en: "An App Store purchase matched no DentVideo account",
        what: `RevenueCat sent ${a.event} for Apple subscription ${a.subscription}, but its app_user_id is not a DentVideo login${a.detail ? ` (${a.detail})` : ""}.`,
        done: "Nothing was changed: the webhook never guesses whose purchase it is. The event was acknowledged (200).",
        todo: ["Find the customer in RevenueCat (Customers → search the id). If it is a real clinic, ask it to sign in to the app and tap Restore purchases.", "If nobody should be paying, the customer can ask Apple for a refund (reportaproblem.apple.com)."],
      },
      no_clinic: {
        sev: "warning",
        tr: "App Store ödemesi var ama klinik bilgisi yok",
        en: "An App Store purchase arrived before the clinic was set up",
        what: `${a.event} for Apple subscription ${a.subscription}: the login exists but has no clinic yet.`,
        done: "Answered 503 so RevenueCat retries (it backs off over a few hours); the plan switches on as soon as the clinic exists.",
        todo: ["If it is still not active tomorrow, ask the customer to finish the clinic form in the app and tap Restore purchases."],
      },
      cross_channel: {
        sev: "urgent",
        tr: "Klinik hem web'den hem App Store'dan ödüyor",
        en: "A clinic is paying on the web AND in the App Store",
        what: `${who} has a live web (Dodo) subscription ${a.other ?? "?"} and Apple subscription ${a.subscription} (${a.event}). It may be charged twice.`,
        done: "The clinic has ONE plan: it is on the App Store subscription (an Apple subscription can only be cancelled or refunded by the customer; a Dodo one by us). No second week, no second welcome.",
        todo: [
          `First confirm with ${a.clinic?.email ?? "the clinic"} that they bought in the iPhone app (the App Store purchase names our login id, which the app itself sends; a purchase they did not make must not cost them their web plan).`,
          `Then, in Dodo, cancel subscription ${a.other ?? "?"} and refund its latest charge${a.clinic?.email ? `, and tell ${a.clinic.email}` : ""}.`,
        ],
      },
      apple_duplicate: {
        sev: "urgent",
        tr: "Klinik iki ayrı Apple aboneliğiyle ödüyor",
        en: "A clinic has two App Store subscriptions",
        what: `${who} already has Apple subscription ${a.other ?? "?"}; ${a.subscription} arrived as well (${a.event}) — most likely a second Apple ID on another iPhone.`,
        done: "Recorded; the clinic stays on its current subscription. Nothing was cancelled (only the customer can).",
        todo: [`Tell ${a.clinic?.email ?? "the clinic"} to cancel one of them in Settings → [name] → Subscriptions and ask Apple for a refund of that charge (reportaproblem.apple.com).`],
      },
      refund: {
        sev: "warning",
        tr: "Apple bir DentVideo ödemesini iade etti",
        en: "Apple refunded a DentVideo purchase",
        what: `${a.event}${a.detail ? ` (${a.detail})` : ""} for Apple subscription ${a.subscription}.`,
        done: a.detail === "not current" ? "It was not the clinic's current subscription: the plan was left as it was." : "The plan ended at once (no new weeks). Videos already made stay in the library.",
        todo: ["Nothing to do unless the clinic writes to you."],
      },
      refund_reversed: {
        sev: "warning",
        tr: "Apple iadeyi geri aldı",
        en: "Apple reversed a refund",
        what: `${a.event} for Apple subscription ${a.subscription}.`,
        done: "Recorded only: the plan was not switched back on automatically.",
        todo: ["Check the customer in RevenueCat. If the subscription is active again, the next renewal switches the clinic on; or set the plan by hand in /dentvideo/admin."],
      },
      transfer: {
        sev: "warning",
        tr: "Apple aboneliği başka bir hesaba taşındı",
        en: "An App Store subscription moved to another account",
        what: `RevenueCat moved Apple subscription ${a.subscription} between DentVideo logins${a.detail ? ` (${a.detail})` : ""} — usually "Restore purchases" on another account.`,
        done: "The account it left no longer gets weeks from it; the account it went to is switched on only when the event says the subscription is paid and current.",
        todo: ["If this looks like one subscription being shared between clinics, check RevenueCat's transfer setting (docs/DENTVIDEO_IAP_PLAN.md: keep with the original account)."],
      },
      sandbox: {
        sev: "warning",
        tr: "Sandbox (test) satın alımı bir kliniği açtı",
        en: "A sandbox (test) purchase switched a clinic on",
        what: `${who} was activated by a SANDBOX ${a.event} (TestFlight, App Review or an Xcode build). No money was paid; its first week will be made.`,
        done: "Allowed by DENTVID_IAP_SANDBOX (default internal: a verified internal address or one in DENTVID_IAP_SANDBOX_ALLOW_EMAILS; allow only if set explicitly). Sandbox subscriptions expire on their own within hours.",
        todo: ["If this was not you, a tester or App Review, remove the address from DENTVID_IAP_SANDBOX_ALLOW_EMAILS / the internal patterns, or set DENTVID_IAP_SANDBOX=off."],
      },
      ignored: {
        sev: "warning",
        tr: "App Store olayı yok sayıldı",
        en: "An App Store event was ignored",
        what: `${a.event} for Apple subscription ${a.subscription} was ignored: ${a.detail ?? "not a DentVideo plan"}.`,
        done: "Nothing was changed.",
        todo: ["Check RevenueCat: products and entitlements must be the ones in docs/DENTVIDEO_IAP_PLAN.md; family sharing off; no promotional grants."],
      },
      web_active: {
        sev: "urgent",
        tr: "Web'den ödeyen klinik için App Store satın alımı geldi",
        en: "An App Store purchase arrived for a clinic that pays on the web",
        what: `${who} has a live web (Dodo) plan${a.other ? ` (subscription ${a.other})` : ""}, and Apple subscription ${a.subscription} arrived for its login (${a.event}). The app never offers a purchase to a clinic paying on the web, and app_user_id is whatever the app sends, so this may not be the clinic's own purchase.`,
        done: a.detail
          ? `${a.detail[0].toUpperCase()}${a.detail.slice(1)} (${a.subscription}), which had been held back while the web plan was live. No new week, no second welcome.`
          : "Nothing changed: the clinic stays on its web plan; the Apple subscription is recorded as ignored_web_active. It switches the clinic on only once the web plan has ended (the next App Store event, or at once when Dodo ends it). An Apple refund or expiry of it never touches the web plan.",
        todo: a.detail
          ? ["Nothing to do unless the clinic did not buy in the app: then it can ask Apple for a refund (reportaproblem.apple.com), and the plan ends with it."]
          : [
          `Contact ${a.clinic?.email ?? "the clinic"}: did they buy in the iPhone app?`,
          "If yes and they want to stay in the app: cancel the Dodo subscription (refund its latest charge if you agree). If they did not mean to: they ask Apple for a refund (reportaproblem.apple.com). If they did not buy at all: nothing to do; the web plan is safe.",
        ],
      },
      takeover_unchecked: {
        sev: "urgent",
        tr: "Web planı bitti, bekleyen App Store aboneliği kontrol edilemedi",
        en: "A web plan ended and a waiting App Store subscription could not be checked",
        what: `${who === "Nobody" ? "A clinic" : who}'s web plan ended (${a.event}), but the App Store ledger (dentvid_apple_subscriptions, migration 0026) could not be read${a.detail ? ` (${a.detail})` : ""}. If the clinic bought in the iPhone app while its web plan was live, it is now paying Apple without service.`,
        done: "Nothing was switched: the plan ended as usual.",
        todo: ["Apply supabase/liman/0026_dentvid_apple_billing.sql (Liman SQL editor) and run its checks.", "Check RevenueCat for this clinic's login: if it has an active App Store subscription, ask the clinic to open the app (the next App Store event switches it on) or set the plan by hand."],
      },
      migration_missing: {
        sev: "urgent",
        tr: "Apple ödemeleri için veritabanı göçü eksik (0026)",
        en: "Apple billing migration 0026 is not applied",
        what: `${a.event} for ${who} was applied without dentvid_clinics.billing_source / the Apple ledger.`,
        done: "The plan moved anyway (the customer paid), but the web cannot tell it is an App Store plan and ordering checks are off.",
        todo: ["Apply supabase/liman/0026_dentvid_apple_billing.sql (Liman SQL editor) and run its checks."],
      },
    };
    const t = T[a.kind];
    return {
      key: `appstore:${a.kind}:${a.subscription}:${a.event}`,
      severity: t.sev,
      titleTr: t.tr,
      titleEn: t.en,
      ...(a.clinic ? { clinic: a.clinic } : {}),
      what: [t.what],
      done: [t.done],
      todo: t.todo,
      facts: [["Apple subscription", a.subscription], ...(a.other ? ([["Other", a.other]] as [string, string][]) : [])],
    };
  },

  accessLapsed(a: { clinic: ClinicRef; renewsAt: string; dodoStatus?: string | null }): OwnerAlert {
    return {
      key: `lapsed:${a.clinic.id}:${a.renewsAt.slice(0, 10)}`,
      severity: "warning",
      titleTr: "Yenileme gelmedi, erişim durduruldu",
      titleEn: "No renewal arrived — access paused",
      clinic: a.clinic,
      what: [`The paid period ended ${a.renewsAt.slice(0, 16).replace("T", " ")} UTC and no renewal event arrived within the 3-day grace.`],
      facts: a.dodoStatus ? [["Dodo status", a.dodoStatus]] : [],
      done: ["The clinic was set to paused (videos kept; new weeks stop). A renewal event that arrives later switches it back on."],
      todo: ["Check the subscription in Dodo (and the webhook log). If it did renew, replay the renewal event or set the plan by hand."],
    };
  },

  /**
   * The synthetic monitor (worker/src/dentvid/synthetic.ts): a live check of
   * dentvideo.com failed twice in a row (or is still failing — a reminder).
   * `incident` makes the key unique per incident; the monitor decides when to raise.
   */
  monitorDown(a: { incident: string; reminder: boolean; checks: { label: string; since: string; fails: number; error: string; hint: string }[] }): OwnerAlert {
    const labels = a.checks.map((c) => c.label).join(", ");
    const hm = (iso: string) => iso.slice(0, 16).replace("T", " ");
    return {
      key: `monitor_down:${a.incident}`,
      severity: "urgent",
      titleTr: a.reminder ? `Hâlâ çalışmıyor: ${labels}` : `Canlı kontrol başarısız: ${labels}`,
      titleEn: a.reminder ? `Still failing: ${labels}` : `Live check failing: ${labels}`,
      what: a.checks.map((c) => `${c.label} has failed since ${hm(c.since)} UTC (${c.fails} checks in a row, every 15 min): ${c.error}`),
      done: [
        "Nothing automatic can fix this — the monitor only looks, from the worker's server, like a clinic would.",
        "You get one “recovered” email when it passes again, and a reminder every 6 hours while it stays down.",
      ],
      todo: [...new Set(a.checks.map((c) => c.hint))],
    };
  },

  monitorRecovered(a: { incident: string; checks: { label: string; since: string; minutes: number }[] }): OwnerAlert {
    const labels = a.checks.map((c) => c.label).join(", ");
    return {
      key: `monitor_up:${a.incident}`,
      severity: "good",
      titleTr: `Tekrar çalışıyor: ${labels}`,
      titleEn: `Recovered: ${labels}`,
      what: a.checks.map((c) => `${c.label} passes again, after about ${c.minutes} min down (since ${c.since.slice(0, 16).replace("T", " ")} UTC).`),
      done: ["The monitor keeps checking every 15 minutes."],
      todo: ["If clinics may have hit the error meanwhile (sign-up, sign-in), look at new sign-ups in /dentvideo/admin."],
    };
  },

  signupBroken(a: { step: "create_account" | "server_sign_in" | "verification_code"; error: string }): OwnerAlert {
    const what = {
      create_account: "A new clinic could not create its account: Liman refused to create the login.",
      server_sign_in: "A new clinic's account was created, but signing it in on the server failed right after.",
      verification_code: "A new clinic's account was created, but its email verification code could not be issued or sent — it cannot pay until it gets one.",
    }[a.step];
    return {
      key: `signup_broken:${a.step}`,
      severity: "urgent",
      titleTr: "Kayıt akışında hata",
      titleEn: "Sign-up is failing for clinics",
      what: [what],
      facts: [["Step", a.step], ["Error", a.error]],
      done: [
        a.step === "server_sign_in" ? "The browser tried to sign in by itself as a fallback; if that also failed, the clinic saw “please sign in”." : "The clinic saw an error or a “send the code again” button.",
      ],
      todo: [
        "Try signing up yourself on /start in a private tab now.",
        a.step === "verification_code"
          ? "Check REDIS_URL and DENTVIDEO_VERIFY_SECRET (or DENTVID_SERVICE_ROLE_KEY) on the web app, and Resend."
          : "Check Liman (auth container) and the web app's NEXT_PUBLIC_DENTVID_SUPABASE_* settings.",
      ],
    };
  },

  enqueueFailed(a: { where: string; job: string; error: string; clinic?: ClinicRef }): OwnerAlert {
    return {
      key: `enqueue_failed:${a.where}${a.clinic ? `:${a.clinic.id}` : ""}`,
      severity: "urgent",
      titleTr: "İş kuyruğa eklenemedi",
      titleEn: "A job could not be queued",
      clinic: a.clinic,
      what: [`The web app could not put a “${a.job}” job on the worker's queue (${a.where}). Usually Redis is unreachable from the web app.`],
      facts: [["Error", a.error]],
      done: [
        a.job === "week" && a.where === "payment"
          ? "The plan is active; the first-week watchdog re-queues the week within 45 minutes once Redis is back."
          : "The clinic was told it could not start and may try again.",
      ],
      todo: ["Check Redis (REDIS_URL on the web app) and the /dentvideo/admin/system page.", ...(a.clinic ? ["When Redis is back, check this clinic got its videos; queue the week from its admin page if not."] : [])],
    };
  },

  welcomeNotSent(a: { clinic: ClinicRef; result: string }): OwnerAlert {
    return {
      key: `welcome_not_sent:${a.clinic.id}`,
      severity: "warning",
      titleTr: "Hoş geldin e-postası gönderilemedi",
      titleEn: "A new customer's welcome email was not sent",
      clinic: a.clinic,
      what: [`The welcome email to a clinic that just paid did not go out (${a.result}).`],
      done: ["The payment and plan are recorded; the first week is being made."],
      todo: [`Send a short personal welcome${a.clinic.email ? ` to ${a.clinic.email}` : ""}, and check Resend.`],
    };
  },

  recordingFailed(a: { clinic: ClinicRef; attempts: number; error: string; jobId: string }): OwnerAlert {
    return {
      key: `recording_failed:${a.jobId}`,
      severity: "urgent",
      titleTr: "Hekimin kaydı işlenemedi",
      titleEn: "A dentist's own recording could not be processed",
      clinic: a.clinic,
      what: [`The recording this clinic uploaded could not be turned into clips after ${a.attempts} attempt(s).`],
      facts: [
        ["Error", a.error],
        ["Job", a.jobId],
      ],
      done: ["Retried automatically where it made sense.", "No email went to the clinic; nothing new appears in its library."],
      todo: [
        "Look at the error and the worker logs.",
        "When fixed, retry the job from /dentvideo/admin/system (failed jobs) — or ask the clinic to upload it again.",
      ],
    };
  },

  weekLate(a: { clinic: ClinicRef; week: string; deadline: string; jobState: string; requeued: boolean }): OwnerAlert {
    return {
      key: `week_late:${a.clinic.id}:${a.week}`,
      severity: "urgent",
      titleTr: "Pazartesi teslimatı kaçtı",
      titleEn: "A paying clinic's Monday week is late",
      clinic: a.clinic,
      what: [`The week of ${a.week} was due by ${a.deadline.slice(0, 16).replace("T", " ")} UTC (Monday 07:00 in the clinic's time zone) and is not in its library.`],
      facts: [["Job state", a.jobState]],
      done: [
        a.requeued ? "The week was put back on the queue at the front (same job id scheme; the week job never makes a delivered week twice)." : "The job is queued or running; it was not re-queued.",
        "The clinic's library says its videos are taking a little longer — no error text.",
      ],
      todo: [
        "Check /dentvideo/admin/system: is the worker up, is the queue long, is a job failing or parked by the spend guard?",
        `If it will not be there today, a short personal note${a.clinic.email ? ` to ${a.clinic.email}` : ""}.`,
      ],
    };
  },

  parkedDropped(a: { clinic: ClinicRef; job: string; jobId: string; reason: string; parkedAt: string }): OwnerAlert {
    return {
      key: `parked_dropped:${a.jobId}`,
      severity: "urgent",
      titleTr: "Bekletilen iş 7 gün sonra düşürüldü",
      titleEn: "A parked job was dropped after 7 days",
      clinic: a.clinic,
      what: [`A ${a.job} the spend guard parked on ${a.parkedAt.slice(0, 10)} (${a.reason}) never got room to run and was dropped: this paying clinic did not get it.`],
      facts: [["Job", a.jobId]],
      done: ["Removed from the parked list. The clinic's library says the week is delayed."],
      todo: ["Check the spend caps (/dentvideo/admin/system) and why they stayed full for a week.", "Queue the week again from the clinic's admin page once there is room, and consider a note to the clinic."],
    };
  },

  /** A week parked because a provider refuses (R2) is still waiting a day later (park.ts PROVIDER_DOWN_OVERDUE_MS). */
  parkedOverdue(a: { clinic: ClinicRef; jobId: string; week: string | null; parkedAt: string; hours: number }): OwnerAlert {
    return {
      key: `parked_overdue:${a.jobId}`,
      severity: "urgent",
      titleTr: "Sağlayıcı reddettiği için bekleyen hafta 24 saati geçti",
      titleEn: "A week waiting on a refusing provider is over a day late",
      clinic: a.clinic,
      what: [`The week ${a.week ?? ""} was parked on ${a.parkedAt.slice(0, 16).replace("T", " ")} UTC because Anthropic or ElevenLabs refused (out of credit, bad key, outage) and it is still waiting after ${a.hours} h. Nothing was spent on it.`],
      facts: [["Job", a.jobId]],
      done: ["The clinic's library says the week is delayed.", "It stays parked and runs by itself once the providers' free check passes again (within 7 days)."],
      todo: ["Check the Anthropic and ElevenLabs accounts (credit, key, status page) and top up or fix the key.", "Consider a short note to the clinic."],
    };
  },

  readyEmailFailed(a: { clinic: ClinicRef; week: string; attempts: number; error: string }): OwnerAlert {
    return {
      key: `ready_email_failed:${a.clinic.id}:${a.week}`,
      severity: "warning",
      titleTr: "“Videolar hazır” e-postası gönderilemedi",
      titleEn: "A clinic's “videos ready” email was not sent",
      clinic: a.clinic,
      what: [`The week of ${a.week} is in this clinic's library, but the email telling the dentist could not be sent after ${a.attempts} attempt(s).`],
      facts: [["Error", a.error]],
      done: ["Retried for about two and a half hours.", "The videos are stored and visible in the clinic's library; nothing is lost."],
      todo: [
        "Check Resend (domain, API key, quota) and that the worker can reach the web app (WORKER_INTERNAL_TOKEN).",
        `If the clinic has not opened its library, a short personal note${a.clinic.email ? ` to ${a.clinic.email}` : ""} that its week is ready.`,
      ],
    };
  },

  /** The clinic's "running late" email could not be sent after its retries on the mail queue (watchdog.ts). */
  delayNoticeFailed(a: { clinic: ClinicRef; week: string; kind: string; attempts: number; error: string }): OwnerAlert {
    return {
      key: `delay_notice_failed:${a.clinic.id}:${a.week}`,
      severity: "urgent",
      titleTr: "“Biraz gecikiyor” e-postası gönderilemedi",
      titleEn: "A clinic's “running late” email was not sent",
      clinic: a.clinic,
      what: [`The week of ${a.week} is late and the email telling the dentist (${a.kind}) could not be sent after ${a.attempts} attempt(s). The clinic has heard nothing.`],
      facts: [["Error", a.error]],
      done: ["Retried on the mail queue for about two and a half hours.", "The week itself is still being made or re-queued by the watchdogs."],
      todo: ["Check Resend and that the worker reaches the web app (WORKER_INTERNAL_TOKEN).", `Write the clinic a short personal note${a.clinic.email ? ` (${a.clinic.email})` : ""} that its week is on its way.`],
    };
  },

  /**
   * The dentist was not told how their change request ended (change-notice.ts): the web app refused
   * the notice (a 4xx: an older web app without kind "change", or no WORKER_INTERNAL_TOKEN), or every
   * retry on the mail queue failed. The change itself is done (or refused) either way.
   */
  changeNoticeFailed(a: { clinic: ClinicRef; requestId: string; outcome: string; error: string; attempts?: number }): OwnerAlert {
    return {
      key: `change_notice_failed:${a.requestId}`,
      severity: "warning",
      titleTr: "Değişiklik talebinin sonucu kliniğe bildirilemedi",
      titleEn: "A clinic was not told how its change request ended",
      clinic: a.clinic,
      what: [
        `The change request ${a.requestId} ended as “${a.outcome}”, but the email telling the dentist could not be sent${a.attempts ? ` after ${a.attempts} attempt(s)` : ""}.`,
        "The change itself is not affected: the video was replaced (done) or the old one kept (refused / failed).",
      ],
      facts: [["Error", a.error]],
      done: a.attempts ? ["Retried on the mail queue for about two and a half hours."] : ["Not retried: the web app refused the request, so a retry would be refused too."],
      todo: [
        "If the error is an HTTP 4xx: deploy the web app with the change notice (kind “change”) first, then the worker.",
        "Otherwise check Resend and that the worker reaches the web app (WORKER_INTERNAL_TOKEN).",
        `The dentist sees the result in the panel; write a short note${a.clinic.email ? ` (${a.clinic.email})` : ""} if they are waiting on it.`,
      ],
    };
  },

  /** The nightly reconcile could not ask Dodo about some subscriptions (reconcile.ts): those clinics were left as they are. */
  dodoLookupFailed(a: { failed: number; asked: number; heldBack: string[]; sample: string[] }): OwnerAlert {
    const all = a.asked > 0 && a.failed === a.asked;
    return {
      key: all ? "dodo_lookup_failed:all" : "dodo_lookup_failed",
      severity: all || a.heldBack.length ? "urgent" : "warning",
      titleTr: all ? "Dodo'ya hiç ulaşılamadı (gece mutabakatı)" : "Bazı Dodo sorguları başarısız oldu",
      titleEn: all ? "Every Dodo lookup failed in the nightly reconcile" : "Some Dodo lookups failed in the nightly reconcile",
      what: [
        `${a.failed} of ${a.asked} subscription lookups at Dodo failed (network, an error status or an unreadable answer).`,
        ...(all ? ["When every lookup fails the cause is on our side or Dodo's (API key, DODO_ENVIRONMENT, an outage), not the clinics'."] : []),
      ],
      facts: [
        ["Failed", `${a.failed} of ${a.asked}`],
        ...(a.heldBack.length ? ([["Not paused", a.heldBack.slice(0, 10).join(", ")]] as [string, string][]) : []),
        ...a.sample.slice(0, 3).map((s, i) => [`Error ${i + 1}`, s] as [string, string]),
      ],
      done: [
        "No clinic was paused on our own clock because of a failed lookup: a paying clinic is never cut off for an error.",
        ...(a.heldBack.length ? [`${a.heldBack.length} clinic(s) past their renewal date + 3 days were left active until Dodo answers.`] : []),
        "The next nightly run asks again.",
      ],
      todo: ["Check DODO_API_KEY and DODO_ENVIRONMENT on the worker, and Dodo's status page.", ...(a.heldBack.length ? ["Look the held-back clinics up in the Dodo dashboard."] : [])],
    };
  },

  /** H6: the worker has a Dodo key but is not pointed at the live API (reconcile.ts dodoLookup). */
  dodoNotLive(a: { environment: string | null }): OwnerAlert {
    return {
      key: "dodo_not_live",
      severity: "urgent",
      titleTr: "Worker Dodo test ortamına bakıyor",
      titleEn: "The worker's Dodo lookups go to the test environment",
      what: [`DODO_API_KEY is set on the worker but DODO_ENVIRONMENT is ${a.environment ? `“${a.environment}”` : "not set"}, so the nightly reconcile asks test.dodopayments.com about live subscriptions.`],
      done: ["Every lookup will fail; since this round a failed lookup never pauses a clinic, so nobody is cut off."],
      todo: ["Set DODO_ENVIRONMENT=live on the worker in Coolify (or remove DODO_API_KEY there) and redeploy it."],
    };
  },

  /**
   * A clinic past its renewal that reconcile has held active for several nights because its billing
   * lookup keeps failing (reconcile.ts, review #5): it may have stopped paying, or the lookup is
   * broken for good (a deleted subscription, a wrong key). Never paused automatically.
   */
  billingLookupHeld(a: { clinic: ClinicRef; nights: number; source: "Dodo" | "RevenueCat"; error: string }): OwnerAlert {
    return {
      key: `billing_lookup_held:${a.clinic.id}`,
      severity: "urgent",
      titleTr: "Fatura sorgusu günlerdir başarısız: klinik aktif tutuluyor",
      titleEn: `Billing lookup failing for ${a.nights} nights: clinic kept active`,
      clinic: a.clinic,
      what: [`The clinic is past its renewal date plus the grace period, and for ${a.nights} nights in a row ${a.source} could not be asked whether it is still paying (last error: ${a.error}).`],
      done: ["The clinic stays active and keeps getting its weeks (each costs Claude and ElevenLabs credit). Nothing is paused automatically, because the clinic may well be paying."],
      todo: [`Check the clinic's subscription in ${a.source === "Dodo" ? "the Dodo dashboard" : "RevenueCat"}. If it ended, set the plan to paused in /dentvideo/admin; if the lookup itself is wrong (deleted subscription, wrong key or environment), fix that.`],
    };
  },

  /**
   * Reconcile paused clinics but their "videos paused, fix billing" email did not go out
   * (reconcile.ts): the web app or the email provider failed, or the web app is older than the
   * "paused" notice. One alert per run; the pause itself stands.
   */
  pauseNoticeFailed(a: { clinics: { id: string; reason: string; error: string }[] }): OwnerAlert {
    const n = a.clinics.length;
    return {
      key: "pause_notice_failed",
      severity: "warning",
      titleTr: "Duraklatılan kliniğe e-posta gitmedi",
      titleEn: `${n} paused clinic${n === 1 ? "" : "s"} not emailed`,
      what: [
        `Billing reconcile paused ${n} clinic${n === 1 ? "" : "s"}, but the "your videos are paused" email could not be sent.`,
        ...a.clinics.slice(0, 10).map((c) => `${c.id} (${c.reason}): ${c.error}`),
      ],
      done: ["The pause stands. The email is not retried automatically: the clinic is no longer active, so the next reconcile does not see it."],
      todo: ["Tell these clinics yourself that their videos are paused and how to fix billing, and check that the web app is up and current (the \"paused\" notice needs the web deploy from PR #332)."],
    };
  },

  /**
   * The weekly coverage note (delivery.ts), after the last time zone's Monday deadline: how many
   * paying clinics have their week, which got a short one, and which have none.
   */
  weeklyCoverage(a: { week: string; owed: number; delivered: number; short: string[]; behind: string[] }): OwnerAlert {
    return {
      key: `weekly_coverage:${a.week}`,
      severity: a.behind.length ? "urgent" : a.short.length ? "warning" : "good",
      titleTr: `Haftalık teslim: ${a.delivered}/${a.owed} klinik`,
      titleEn: `Weekly delivery: ${a.delivered}/${a.owed} clinics delivered`,
      what: [
        `${a.delivered}/${a.owed} clinics delivered for the week of ${a.week}.`,
        `Short: ${a.short.length ? a.short.join(", ") : "none"}.`,
        `Behind: ${a.behind.length ? a.behind.join(", ") : "none"}.`,
      ],
      done: ["Sent once a week after the last time zone's Monday deadline. Late weeks were re-queued by the hourly delivery watchdog."],
      todo: a.behind.length || a.short.length ? ["Open /dentvideo/admin/system → Delivery check for the clinics named above."] : [],
    };
  },

  /** Clinics with no week at all after the last Monday deadline (delivery.ts): the urgent half of the coverage note. */
  coverageBehind(a: { week: string; behind: string[] }): OwnerAlert {
    return {
      key: `coverage_behind:${a.week}`,
      severity: "urgent",
      titleTr: `${a.behind.length} ödeyen klinik haftasını almadı`,
      titleEn: `${a.behind.length} paying clinic(s) have no week after every Monday deadline`,
      what: [`After the last time zone's Monday deadline, these paying clinics have nothing for the week of ${a.week}: ${a.behind.join(", ")}.`],
      done: ["The hourly delivery watchdog re-queued each late week once and emailed the clinic."],
      todo: ["Open /dentvideo/admin/system → Delivery check now: is the worker up, is a job failing or parked?", "Write the clinics a short personal note if it will not be there today."],
    };
  },

  /** R7: urgent one-time alerts muted by the hourly cap or not delivered, gathered into the next summary (worker ops.ts). */
  missedAlerts(a: { hour: string; items: { at: string; title: string; clinic: string | null; what: string }[] }): OwnerAlert {
    return {
      key: `missed_alerts:${a.hour}`,
      severity: "urgent",
      titleTr: `${a.items.length} uyarı gönderilemedi (özet)`,
      titleEn: `${a.items.length} alert(s) that did not reach you`,
      what: ["These alerts were muted by the hourly cap or their email failed, and will not be raised again by themselves:"],
      facts: a.items.slice(0, 15).map((i) => [`${i.at.slice(11, 16)} UTC`, `${i.title}${i.clinic ? ` — ${i.clinic}` : ""}: ${i.what}`] as [string, string]),
      done: ["Gathered from the last hour(s) into this one summary."],
      todo: ["Read each one in /dentvideo/admin/system and the worker logs."],
      budget: "summary",
    };
  },

  cronFailed(a: { job: string; error: string; attempts?: number }): OwnerAlert {
    const what: Record<string, string> = {
      "watchdog-monday": "The Saturday check that every paying clinic has its week did not run, so a missed weekly batch would go unnoticed.",
      "watchdog-first-week": "The check that newly paid clinics get their first week did not run.",
      "billing-reconcile": "The nightly billing reconciliation with Dodo did not run: lapsed subscriptions are not being caught.",
      digest: "The daily digest could not be built or sent.",
      lifecycle: "The hourly lifecycle emails (reminders to unpaid clinics) did not run.",
      dispatch: "The Saturday weekly dispatch failed: paying clinics' weeks may not be queued.",
      "watchdog-delivery": "The hourly check that every paying clinic got its Monday week did not run, so a late week would go unnoticed.",
      retention: "The daily library retention run did not run: ended plans are not being marked, reminded or cleaned up after their 90 days.",
    };
    return {
      key: `cron_failed:${a.job}`,
      severity: a.job === "dispatch" || a.job === "watchdog-monday" || a.job === "watchdog-delivery" || a.job === "billing-reconcile" ? "urgent" : "warning",
      titleTr: "Zamanlanmış bir iş başarısız oldu",
      titleEn: `Scheduled job failed: ${a.job}`,
      what: [what[a.job] ?? `The scheduled job “${a.job}” failed.`],
      facts: [["Error", a.error], ...(a.attempts ? ([["Attempts", String(a.attempts)]] as [string, string][]) : [])],
      done: ["Logged. It runs again at its next scheduled time."],
      todo: [
        "Check the worker logs and /dentvideo/admin/system (failed jobs on the dentvid-mail queue).",
        "Usual causes: Liman (database) or the web app unreachable from the worker, or WORKER_INTERNAL_TOKEN differs between them.",
      ],
    };
  },

  /**
   * A prospect engaged with a personalised demo link (web/src/lib/dentvid/hot-leads.ts
   * decides when: one alert per demo and step, ever, under a daily cap).
   */
  hotLead(a: {
    token: string;
    step: "viewed" | "played" | "cta_start" | "cta_question" | "signup";
    clinicName: string;
    city?: string | null;
    country?: string | null;
    campaign: string;
    views: number;
    at: string;
    url: string;
    clinicId?: string | null;
  }): OwnerAlert {
    const step = {
      viewed: { tr: "demoyu açtı", en: "opened the demo", what: "opened their personalised demo for the first time" },
      played: { tr: "önizlemeyi oynattı", en: "played the preview", what: "played the preview video on their demo" },
      cta_start: { tr: "“Bu ayarlarla başla”ya tıkladı", en: "clicked “Start”", what: "clicked “Start with these settings” — they are on the sign-up page now" },
      cta_question: { tr: "“Soru sor”a tıkladı", en: "clicked “Ask a question”", what: "clicked “Ask a question” on their demo — an email to you may be on its way" },
      signup: { tr: "demodan kaydoldu", en: "signed up from the demo", what: "created an account and saved their clinic from the demo" },
    }[a.step];
    const next = {
      viewed: ["Bugün arayın ya da WhatsApp'tan yazın: “Demonuzu gördünüz mü? 2 dakikada anlatayım.”", "Call today or write on WhatsApp while the demo is fresh in their mind."],
      played: ["Bugün arayın / WhatsApp'tan yazın — önizlemeyi izlediler, en sıcak an bu.", "Call or WhatsApp today: they watched the preview, this is the warmest moment."],
      cta_start: ["Bir saat içinde WhatsApp'tan yazın: kayıtta takıldıkları bir yer var mı?", "WhatsApp them within the hour in case they got stuck signing up."],
      cta_question: ["Gelen kutunuza bakın ve hemen yanıtlayın; e-posta gelmezse bugün arayın.", "Check your inbox and answer right away; if no email arrives, call them today."],
      signup: ["Bugün arayın: hoş geldiniz deyin, planı ve ilk haftayı birlikte seçin.", "Call today: welcome them and help pick the plan for their first week."],
    }[a.step];
    const where = [a.city, a.country].filter((x) => x && String(x).trim()).join(", ");
    let local = a.at;
    try {
      local = `${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(a.at))} (Istanbul)`;
    } catch {
      // keep the ISO time
    }
    return {
      key: `hot_lead:${a.token}:${a.step}`,
      severity: "good",
      titleTr: `Sıcak aday: ${a.clinicName} ${step.tr}`,
      titleEn: `Hot lead: ${a.clinicName} ${step.en}`,
      what: [`${a.clinicName}${where ? ` (${where})` : ""} ${step.what}.`],
      facts: [
        ["Klinik / Clinic", a.clinicName],
        ["Şehir / City", where || "—"],
        ["Kampanya / Campaign", a.campaign],
        ["Adım / Step", `${step.tr} / ${step.en}`],
        ["Görüntülenme / Views", String(a.views)],
        ["Zaman / Time", local],
        ["Demo", a.url],
        ...(a.clinicId ? ([["Clinic ID", a.clinicId]] as [string, string][]) : []),
      ],
      done: ["Nothing automatic — this is the moment for a personal follow-up. You get this alert once per demo and step."],
      todo: next,
    };
  },

  /**
   * A dentist declined one of their videos in the app (web
   * lib/dentvid/handlers/item-patch.ts). The app tells them "your note goes
   * to our team", so a person must actually read it: one alert per video per
   * day, urgent when they say something in it is wrong or unclear (a possible
   * clinical or factual mistake in a video we made).
   */
  videoDeclined(a: { clinic: ClinicRef; itemId: string; title?: string | null; reason?: DeclineReasonTag | null; note?: string | null }): OwnerAlert {
    const reason = a.reason ?? null;
    const title = a.title?.trim() ? short(oneLine(a.title), 120) : "(untitled video)";
    const words = a.note?.trim() ? short(oneLine(a.note), 400) : null;
    const admin = adminClinicUrl(a.clinic.id);
    const wrong = reason === "wrong";
    return {
      key: `declined:${a.itemId}`,
      severity: wrong ? "urgent" : "warning",
      budget: "declines",
      titleTr: wrong ? "Diş hekimi bir videoda hata olduğunu söylüyor" : "Diş hekimi bir videoyu reddetti",
      titleEn: wrong ? "A dentist says a video is wrong or unclear" : "A dentist declined a video",
      clinic: a.clinic,
      what: [
        `The dentist declined “${title}” in the app${reason ? `, with the reason “${DECLINE_REASON_LABEL[reason]}”` : ", without choosing a reason"}.`,
        words ? `Their words: “${words}”` : "They wrote no note.",
      ],
      facts: [
        ["Video", title],
        ["Video ID", a.itemId],
        ["Reason", reason ? `[${reason}] ${DECLINE_REASON_LABEL[reason]}` : "none chosen"],
        ["Admin", admin],
      ],
      done: [
        "The decline and the note are saved on the video; the clinic's library shows it as declined. The video was not changed or replaced.",
        "Next Monday's planning reads it: the topic counts as declined, so the repeat filter keeps it out, it no longer counts as covering its service, and the dentist's words go to the planner as a quoted note.",
        ...(reason === "notUs" ? ["Two “not a topic for our clinic” declines on one service within four weeks rest that service for a while, as long as the clinic's other services can still fill the week."] : []),
        "No email went to the clinic.",
      ],
      todo: [
        `Reply to the dentist in their language${a.clinic.email ? ` (${a.clinic.email})` : ""}: thank them for the note and say what changes for their next videos.`,
        ...(wrong
          ? ["Watch the video and check its script against the note. If it is a real mistake, triage it into docs/KNOWN_MISTAKES.md (a row and the check that will catch it) before the next release."]
          : []),
        `Open the clinic's admin page to see the video and its script: ${admin}`,
      ],
    };
  },

  raw(a: { key: string; severity?: Severity; subject: string; text: string }): OwnerAlert {
    // Older alert sites (spend guard) that already wrote their own text.
    const lines = a.text.split("\n").filter((l) => l.trim() !== "");
    return {
      key: a.key,
      severity: a.severity ?? "urgent",
      titleTr: "Harcama koruması",
      titleEn: a.subject.replace(/^\[DentVideo\]\s*/, ""),
      what: lines.slice(0, 1),
      done: lines.slice(1),
      todo: [],
    };
  },
};

/* ------------------------------------------------------------------ digest */

export type DigestData = {
  /** The day being summarised, e.g. "Sat 7 Nov → Sun 8 Nov". */
  period: string;
  signups: number;
  newPaying: { name: string; tier: string; country: string }[];
  /** MRR now and 24 h ago (null = unknown, first digest). */
  mrrUsd: number;
  mrrPrevUsd: number | null;
  paying: number;
  churned: { name: string; to: string }[];
  weeksDelivered: number;
  weeksFailed: number;
  videosReady: number;
  emailsSent: number;
  emailsFailed: number;
  alerts: { at: string; severity: string; title: string; clinic: string | null }[];
};

export function digestHasNews(d: DigestData): boolean {
  return (
    d.signups > 0 ||
    d.newPaying.length > 0 ||
    d.churned.length > 0 ||
    (d.mrrPrevUsd !== null && d.mrrPrevUsd !== d.mrrUsd) ||
    d.weeksDelivered > 0 ||
    d.weeksFailed > 0 ||
    d.emailsSent > 0 ||
    d.emailsFailed > 0 ||
    d.alerts.length > 0
  );
}

const usd = (n: number) => `$${n.toFixed(n % 1 === 0 ? 0 : 2)}`;

export function mrrDelta(d: DigestData): string {
  if (d.mrrPrevUsd === null) return "—";
  const diff = Math.round((d.mrrUsd - d.mrrPrevUsd) * 100) / 100;
  return diff === 0 ? "±$0" : `${diff > 0 ? "+" : "−"}${usd(Math.abs(diff))}`;
}

export function renderDigest(d: DigestData): Mail {
  const delta = mrrDelta(d);
  const subject = `[DentVideo] Günlük özet / Daily digest — ${d.newPaying.length} yeni müşteri / new paying, MRR ${usd(d.mrrUsd)} (${delta})`;
  const rows: [string, string, string][] = [
    ["Yeni kayıt", "New sign-ups", String(d.signups)],
    ["Yeni ödeyen", "New paying", String(d.newPaying.length)],
    ["MRR", "MRR", `${usd(d.mrrUsd)} (${delta})`],
    ["Ödeyen klinik", "Paying clinics", String(d.paying)],
    ["Teslim edilen hafta", "Weeks delivered", `${d.weeksDelivered} (${d.videosReady} videos)`],
    ["Başarısız hafta", "Weeks failed", String(d.weeksFailed)],
    ["Gönderilen e-posta", "Emails sent", `${d.emailsSent}${d.emailsFailed ? ` (${d.emailsFailed} failed)` : ""}`],
    ["Uyarı", "Alerts raised", String(d.alerts.length)],
  ];
  const lists: [string, string[]][] = [
    ["Yeni ödeyenler · New paying", d.newPaying.map((c) => `${c.name} — ${c.tier}, ${c.country}`)],
    ["Kaybedilen / riskli · Lost or at risk", d.churned.map((c) => `${c.name} → ${c.to}`)],
    ["Uyarılar · Alerts", d.alerts.slice(0, 10).map((a) => `${a.at.slice(11, 16)} UTC ${a.title}${a.clinic ? ` — ${a.clinic}` : ""}`)],
  ];
  const text = [
    `DentVideo — ${d.period}`,
    "",
    ...rows.map(([tr, en, v]) => `${tr} / ${en}: ${v}`),
    ...lists.flatMap(([h, l]) => (l.length ? ["", `${h}:`, ...l.map((x) => `- ${x}`)] : [])),
    ...(d.alerts.length > 10 ? [`- … and ${d.alerts.length - 10} more`] : []),
    "",
    "—",
    "Sent at 08:30 Istanbul when anything happened in the last 24 h. Kill switch: DENTVID_OWNER_ALERTS=off.",
  ].join("\n");
  const statRows = rows
    .map(
      ([tr, en, v]) =>
        `<tr><td style="padding:7px 0;border-bottom:1px solid #f0ebe2"><div style="font-size:14px;color:#14211f">${esc(tr)}</div><div style="font-size:12px;color:#5b6a67">${esc(en)}</div></td><td align="right" style="padding:7px 0;border-bottom:1px solid #f0ebe2;font-size:16px;font-weight:700;color:#14211f;white-space:nowrap">${esc(v)}</td></tr>`,
    )
    .join("");
  const listHtml = lists
    .filter(([, l]) => l.length)
    .map(([h, l]) => section(h.split(" · ")[0], h.split(" · ")[1], l))
    .join("");
  const inner = [
    `<p style="margin:0;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#0f5c5c">Günlük özet · Daily digest</p>`,
    `<h1 style="margin:6px 0 10px;font-size:20px;line-height:26px">${esc(d.period)}</h1>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${statRows}</table>`,
    listHtml,
  ].join("");
  return { subject: short(subject, 180), text, html: shell(subject, `${d.newPaying.length} new paying, MRR ${usd(d.mrrUsd)} (${delta}), ${d.alerts.length} alerts`, inner, "Sent at 08:30 Istanbul when anything happened in the last 24 h. Kill switch: DENTVID_OWNER_ALERTS=off.") };
}
