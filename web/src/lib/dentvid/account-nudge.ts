import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountNudgeText } from "@/content/dentvideo-account-nudge";
import { lifecycleText } from "@/content/dentvideo-lifecycle";
import type { Locale } from "@/content/dentvideo-locales";
import { renderEmail, type Rendered } from "./email-layout";
import type { SendOptions } from "./email";
import { internalPatterns, isInternalUser } from "./internal-traffic";
import { isTestEmail, listUnsubscribeHeaders, type LifecycleConfig, type RunResult } from "./lifecycle";
import { unsubscribePage } from "./lifecycle-email";
import { inSendWindow } from "./lifecycle-time";
import { asLocale } from "./locale";
import { isDentvideoUser } from "./membership";
import { isEmailVerified } from "./verify-email";

/**
 * Reminders for an account that was created but never saved a clinic.
 *
 * The activation sequence (lifecycle.ts) starts at the clinic step, so a
 * person who signed up, confirmed the address and stopped there heard nothing
 * from us again. These are the only emails such an account gets:
 *
 *   nudge_clinic_first   [24 h, 72 h) after sign-up     "one step left"
 *   nudge_clinic_last   [96 h, 8 d)  after sign-up     "still not set up; last reminder"
 *
 * At most two, ever; each only inside its window (an account first seen late
 * never gets a burst), the second at least GAP_H after the first. Never to:
 *
 *   - an internal or test account: the funnel's own rule (internal-traffic.ts:
 *     the built-in patterns, DENTVID_INTERNAL_EMAIL_PATTERNS and
 *     app_metadata.internal), and the e2e- test addresses;
 *   - an address that was not confirmed;
 *   - an account that has a clinic (re-checked right before the send), that
 *     unsubscribed, or that is not a DentVideo account (Liman holds other
 *     apps' users);
 *   - an account whose language we do not know (app_metadata.dv_lang, written
 *     at sign-up): we do not guess a language for a stranger.
 *
 * Dedupe is the email log's own pattern, claim before sending and release on
 * failure. dentvid_email_log is keyed by clinic (clinic_id NOT NULL) and these
 * accounts have none, so the claims live in its account-keyed twin,
 * dentvid_account_email_log (0045); the attempt itself is recorded in
 * dentvid_email_sends like every other email (clinic_id null).
 *
 * Unsubscribing writes the row "opt_out" there. It also holds later: the
 * lifecycle run skips a clinic whose owner opted out here (lifecycle.ts owner()).
 */

export type AccountNudgeKind = "nudge_clinic_first" | "nudge_clinic_last";
export const ACCOUNT_OPT_OUT = "opt_out";
const H = 3600_000;
export const ACCOUNT_STEPS: readonly { kind: AccountNudgeKind; afterH: number; untilH: number }[] = [
  { kind: "nudge_clinic_first", afterH: 24, untilH: 72 },
  { kind: "nudge_clinic_last", afterH: 96, untilH: 192 },
];
/** The second reminder never comes sooner than this after the first. */
export const ACCOUNT_GAP_H = 48;
/** app_metadata key: the interface language the account was created in (handlers/signup.ts). */
export const ACCOUNT_LANG_KEY = "dv_lang";

export type AccountForMail = { id: string; email?: string | null; created_at?: string | null; app_metadata?: Record<string, unknown> | null };
export type AccountLogRow = { user_id: string; kind: string; sent_at: string };
export type AccountJob = { account: AccountForMail; kind: AccountNudgeKind; language: Locale };

/**
 * No country is known for an account without a clinic, so the send window (08:00 to 20:00) is
 * taken in a zone the language is mostly read in; English, read everywhere, uses UTC.
 */
const LANGUAGE_ZONE: Record<Locale, string> = { en: "UTC", de: "Europe/Berlin", es: "Europe/Madrid", tr: "Europe/Istanbul", fr: "Europe/Paris", ja: "Asia/Tokyo", ar: "Asia/Riyadh", pl: "Europe/Warsaw" };

export const accountLanguage = (a: AccountForMail): Locale | null => asLocale(typeof a.app_metadata?.[ACCOUNT_LANG_KEY] === "string" ? (a.app_metadata[ACCOUNT_LANG_KEY] as string) : null);

/** Why this account gets no reminder at all, or null when it may get one. */
export function accountExcluded(a: AccountForMail, patterns: readonly string[] = internalPatterns()): string | null {
  if (!isDentvideoUser(a)) return "not dentvideo";
  if (!a.email) return "no email";
  if (isInternalUser(a, patterns) || isTestEmail(a.email)) return "internal";
  if (!isEmailVerified(a)) return "unverified";
  if (!accountLanguage(a)) return "no language";
  return null;
}

/**
 * Which reminder is due now for each account. Pure: the whole decision.
 * `withClinic` are the ids that have a clinic; `logs` the account log's rows for these accounts.
 */
export function dueAccountNudges(accounts: AccountForMail[], withClinic: ReadonlySet<string>, logs: AccountLogRow[], now: Date, patterns: readonly string[] = internalPatterns()): { jobs: AccountJob[]; skipped: Record<string, number> } {
  const skipped: Record<string, number> = {};
  const skip = (why: string) => (skipped[why] = (skipped[why] ?? 0) + 1);
  const byUser = new Map<string, AccountLogRow[]>();
  for (const l of logs) byUser.set(l.user_id, [...(byUser.get(l.user_id) ?? []), l]);
  const jobs: AccountJob[] = [];
  for (const a of accounts) {
    const why = accountExcluded(a, patterns);
    if (why) {
      skip(why);
      continue;
    }
    if (withClinic.has(a.id)) {
      skip("has clinic");
      continue;
    }
    const mine = byUser.get(a.id) ?? [];
    if (mine.some((l) => l.kind === ACCOUNT_OPT_OUT)) {
      skip("opted out");
      continue;
    }
    const created = Date.parse(a.created_at ?? "");
    if (Number.isNaN(created)) {
      skip("no sign-up date");
      continue;
    }
    const ageH = (now.getTime() - created) / H;
    const step = ACCOUNT_STEPS.find((s) => ageH >= s.afterH && ageH < s.untilH);
    if (!step) continue;
    if (mine.some((l) => l.kind === step.kind)) {
      skip("already sent");
      continue;
    }
    const last = Math.max(0, ...mine.map((l) => Date.parse(l.sent_at)).filter((t) => !Number.isNaN(t)));
    if (last && now.getTime() - last < ACCOUNT_GAP_H * H) {
      skip("too soon");
      continue;
    }
    const language = accountLanguage(a)!;
    if (!inSendWindow(now, LANGUAGE_ZONE[language])) {
      skip("outside hours");
      continue;
    }
    jobs.push({ account: a, kind: step.kind, language });
  }
  return { jobs, skipped };
}

/* ------------------------------------------------------------- unsubscribe */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIG_LEN = 32;
const sign = (userId: string, secret: string) => createHmac("sha256", secret).update(`dv-account-unsub:v1:${userId}`).digest("base64url").slice(0, SIG_LEN);

/** "<user uuid>.<hmac>". A different message than the clinic token's, so neither opens the other's link. */
export function accountUnsubToken(userId: string, secret: string): string {
  const id = userId.toLowerCase();
  if (!UUID.test(id)) throw new Error("account unsubscribe token: user id must be a uuid");
  return `${id}.${sign(id, secret)}`;
}

/** The user id the token was made for, or null when it is malformed or not ours. */
export function verifyAccountUnsubToken(token: string | null | undefined, secret: string | null): string | null {
  if (!token || !secret) return null;
  const [id, sig, ...rest] = token.trim().split(".");
  if (rest.length || !id || !sig || !UUID.test(id) || sig.length !== SIG_LEN) return null;
  const want = Buffer.from(sign(id, secret));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want) ? id : null;
}

export function accountUnsubUrl(cfg: Pick<LifecycleConfig, "apiOrigin" | "secret">, userId: string): string | null {
  return cfg.secret ? `${cfg.apiOrigin}/api/dentvideo/unsubscribe/account?t=${encodeURIComponent(accountUnsubToken(userId, cfg.secret))}` : null;
}

/* ----------------------------------------------------------------- the email */

export function accountNudgeEmail(args: { kind: AccountNudgeKind; language: Locale; startUrl: string; unsubscribeUrl: string }): Rendered {
  const t = accountNudgeText(args.language);
  const c = lifecycleText(args.language).copy;
  const e = args.kind === "nudge_clinic_first" ? t.first : t.last;
  return renderEmail({
    lang: args.language,
    subject: e.subject,
    preheader: e.preheader,
    title: e.title,
    blocks: e.body.map((text) => ({ kind: "p" as const, text })),
    button: { label: e.button, url: args.startUrl },
    help: false,
    signoff: c.signoff,
    footer: t.footer,
    unsubscribe: { ask: c.unsubscribeAsk, label: c.unsubscribe, url: args.unsubscribeUrl },
  });
}

/* ------------------------------------------------------------------- the run */

export interface AccountNudgeStore {
  /** DentVideo accounts created in [after, before]; other apps' users may be left in (accountExcluded drops them). */
  accounts(after: Date, before: Date): Promise<AccountForMail[]>;
  /** One account, re-read right before a send; null when it is gone. */
  account(id: string): Promise<AccountForMail | null>;
  /** Which of these users have a clinic. */
  withClinic(ids: string[]): Promise<Set<string>>;
  logs(ids: string[]): Promise<AccountLogRow[]>;
  /** Inserts the claim; false when it is already there. */
  claim(userId: string, kind: string): Promise<boolean>;
  release(userId: string, kind: string): Promise<void>;
}

type Sender = (to: string, msg: Rendered, opts?: SendOptions) => Promise<boolean>;
export type AccountRunDeps = { store: AccountNudgeStore; send: Sender; allow: () => Promise<boolean>; now?: Date; config: LifecycleConfig; patterns?: readonly string[] };

/** A table that is not there yet (0045 not applied). */
export class AccountLogMissingError extends Error {
  constructor() {
    super("dentvideo account nudge: dentvid_account_email_log missing; apply supabase/liman/0045_dentvid_account_email_log.sql");
  }
}

let warned = false;

/** The hourly run: select, then for each due account re-check, claim, send, release on failure. */
export async function runAccountNudges(deps: AccountRunDeps): Promise<RunResult> {
  const { store, config: cfg } = deps;
  const now = deps.now ?? new Date();
  const res: RunResult = { due: 0, sent: 0, failed: 0, skipped: {} };
  const skip = (why: string) => (res.skipped[why] = (res.skipped[why] ?? 0) + 1);
  if (!cfg.enabled) return { ...res, stopped: "disabled" };
  // No secret, no unsubscribe link: a reminder without one is never sent.
  if (!cfg.secret) return { ...res, stopped: "no unsubscribe secret" };
  const patterns = deps.patterns ?? internalPatterns();
  let jobs: AccountJob[];
  try {
    const last = ACCOUNT_STEPS[ACCOUNT_STEPS.length - 1];
    const accounts = (await store.accounts(new Date(now.getTime() - last.untilH * H), new Date(now.getTime() - ACCOUNT_STEPS[0].afterH * H))).filter((a) => UUID.test(a.id));
    if (!accounts.length) return res;
    const ids = accounts.map((a) => a.id);
    const due = dueAccountNudges(accounts, await store.withClinic(ids), await store.logs(ids), now, patterns);
    jobs = due.jobs;
    res.skipped = due.skipped;
  } catch (e) {
    if (e instanceof AccountLogMissingError) {
      if (!warned) console.warn(e.message);
      warned = true;
      return { ...res, stopped: "migration missing" };
    }
    throw e;
  }
  res.due = jobs.length;
  for (const job of jobs) {
    if (res.sent + res.failed >= cfg.maxPerRun) {
      res.stopped = "run cap";
      break;
    }
    const id = job.account.id;
    try {
      // Re-read: the account may have been deleted, saved a clinic or unsubscribed since the list was made.
      const account = await store.account(id);
      if (!account) {
        skip("deleted");
        continue;
      }
      const why = accountExcluded(account, patterns);
      if (why) {
        skip(why);
        continue;
      }
      if ((await store.withClinic([id])).has(id)) {
        skip("has clinic");
        continue;
      }
      if ((await store.logs([id])).some((l) => l.kind === ACCOUNT_OPT_OUT)) {
        skip("opted out");
        continue;
      }
      if (!(await deps.allow())) {
        res.stopped = "hourly cap";
        break;
      }
      if (!(await store.claim(id, job.kind))) {
        skip("already sent");
        continue;
      }
      const language = accountLanguage(account)!;
      const unsub = accountUnsubUrl(cfg, id)!;
      const msg = accountNudgeEmail({ kind: job.kind, language, startUrl: `${cfg.base}/start?step=clinic&lang=${language}`, unsubscribeUrl: unsub });
      const ok = await deps
        .send(account.email!, msg, { headers: listUnsubscribeHeaders(unsub), idempotencyKey: `dentvideo-${job.kind}-user-${id}`, log: { clinicId: null, kind: job.kind, language } })
        .catch(() => false);
      if (ok) {
        res.sent += 1;
      } else {
        // Not sent: the claim goes, so the next hour may try again while the window lasts.
        await store.release(id, job.kind).catch(() => {});
        res.failed += 1;
      }
    } catch (e) {
      console.error("[dentvideo] account nudge failed", (e as Error).message);
      res.failed += 1;
    }
  }
  return res;
}

/* --------------------------------------------------- the unsubscribe link */

export type AccountUnsubRequest = { method: "GET" | "POST"; url: string; accept?: string | null; language?: string | null };
export type AccountUnsubResponse = { status: number; contentType: string; body: string };
export type AccountUnsubDeps = { store: () => Pick<AccountNudgeStore, "account" | "claim">; secret: string | null; homeUrl: string };

/**
 * The link in the reminders (no login; signed token). GET shows the confirmation page and changes
 * nothing; POST (its button, or a mail client's one-click request) writes the opt-out.
 */
export async function handleAccountUnsubscribe(req: AccountUnsubRequest, deps: AccountUnsubDeps): Promise<AccountUnsubResponse> {
  const url = new URL(req.url);
  const userId = verifyAccountUnsubToken(url.searchParams.get("t"), deps.secret);
  const wantsHtml = req.method === "GET" || /text\/html/i.test(req.accept ?? "");
  const visitor = asLocale(req.language) ?? "en";
  const out = (status: number, state: "confirm" | "done" | "invalid" | "error", plain: string, language: string = visitor): AccountUnsubResponse =>
    wantsHtml
      ? { status, contentType: "text/html; charset=utf-8", body: unsubscribePage({ language, state, homeUrl: deps.homeUrl, action: `${url.pathname}${url.search}` }) }
      : { status, contentType: "text/plain", body: plain };
  if (!userId) return out(400, "invalid", "invalid");
  let language: string = visitor;
  try {
    const store = deps.store();
    const account = await store.account(userId);
    language = (account && accountLanguage(account)) ?? visitor;
    if (req.method === "GET") return out(200, "confirm", "confirm", language);
    // A deleted account gets no more email anyway: confirm rather than alarm. Already opted out: the same answer.
    if (account) await store.claim(userId, ACCOUNT_OPT_OUT);
  } catch (e) {
    console.error("[dentvideo] account unsubscribe failed", (e as Error).message);
    if (req.method === "GET") return out(200, "confirm", "confirm", language);
    return out(503, "error", "error", language);
  }
  return out(200, "done", "unsubscribed", language);
}

/* -------------------------------------------------------------- Liman (Supabase) */

type PgError = { code?: string; message?: string } | null;
const missingTable = (e: PgError) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /relation .* does not exist|Could not find the table/i.test(e.message ?? ""));
/** Liman holds other apps' users too: read at most this many pages of 1000 (internal-server.ts). */
const MAX_PAGES = 10;

export function supabaseAccountNudgeStore(db: SupabaseClient): AccountNudgeStore {
  const fail = (e: PgError): never => {
    if (missingTable(e)) throw new AccountLogMissingError();
    throw new Error(`dentvideo account nudge: ${e?.message ?? "unknown error"}`);
  };
  const pick = (u: { id: string; email?: string | null; created_at?: string | null; app_metadata?: Record<string, unknown> | null }): AccountForMail => ({ id: u.id, email: u.email ?? null, created_at: u.created_at ?? null, app_metadata: u.app_metadata ?? null });
  return {
    async accounts(after, before) {
      const out: AccountForMail[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw new Error(`dentvideo account nudge: listUsers: ${error.message}`);
        const users = data?.users ?? [];
        for (const u of users) {
          const t = Date.parse(u.created_at ?? "");
          if (!Number.isNaN(t) && t >= after.getTime() && t <= before.getTime() && isDentvideoUser(u)) out.push(pick(u));
        }
        if (users.length < 1000) break;
      }
      return out;
    },
    async account(id) {
      const { data, error } = await db.auth.admin.getUserById(id);
      if (error || !data?.user) return null;
      return pick(data.user);
    },
    async withClinic(ids) {
      const out = new Set<string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await db.from("dentvid_clinics").select("owner_id").in("owner_id", ids.slice(i, i + 200));
        if (error) throw new Error(`dentvideo account nudge: dentvid_clinics: ${error.message}`);
        for (const r of (data ?? []) as { owner_id: string }[]) out.add(r.owner_id);
      }
      return out;
    },
    async logs(ids) {
      const out: AccountLogRow[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await db.from("dentvid_account_email_log").select("user_id, kind, sent_at").in("user_id", ids.slice(i, i + 200));
        if (error) fail(error);
        out.push(...((data ?? []) as AccountLogRow[]));
      }
      return out;
    },
    async claim(userId, kind) {
      const { error } = await db.from("dentvid_account_email_log").insert({ user_id: userId, kind });
      if (!error) return true;
      if (error.code === "23505") return false;
      return fail(error);
    },
    async release(userId, kind) {
      await db.from("dentvid_account_email_log").delete().eq("user_id", userId).eq("kind", kind);
    },
  };
}
