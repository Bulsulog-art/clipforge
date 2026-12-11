import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fillText } from "@/content/dentvideo-retention";
import { recipientText } from "@/content/dentvideo-recipient";
import { lifecycleText } from "@/content/dentvideo-lifecycle";
import { isMissing, type DvActor } from "./clinic-requests";
import { CONTACT_EMAIL, COLORS, FONT, esc, renderEmail, type Brand, type Rendered } from "./email-layout";
import type { SendOptions } from "./email";
import { asLocale } from "./locale";

/**
 * A second recipient for the Monday "your videos are ready" email (migration
 * 0044, table dentvid_extra_recipients): usually the team member who posts.
 * The Monday email went only to the account's owner, and in many clinics the
 * owner is not the person who posts.
 *
 * Rules, each one enforced here and tested:
 *
 *   - One address per clinic, entered by the signed-in owner of a paying clinic in Settings.
 *   - The address gets NO Monday email until its holder confirmed it. Adding
 *     it sends one confirmation email with a signed link; the link opens a
 *     page with one button (GET changes nothing, so a mail scanner cannot
 *     confirm for anyone), and only the POST confirms.
 *   - Every email to that address carries a link that stops them. Stopping
 *     deletes the row: the address is not kept.
 *   - The token is an HMAC over the clinic id AND the address. Changing or
 *     removing the address makes every older link useless, and a token made
 *     for one clinic says nothing about another.
 *   - A confirmation link works for CONFIRM_TTL_DAYS days from the request.
 *   - Written only with the service role; the owner may read its own row (RLS).
 *
 * What the owner is told (content/dentvideo-recipient.ts): the Monday email
 * has links that approve and post the week's videos without a sign-in, so
 * the second person can do both. That is the owner's choice to make, and it
 * is made in words on the card, not hidden.
 */

export type RecipientStatus = "pending" | "confirmed";
export type RecipientRow = { clinic_id: string; owner_id: string; email: string; status: RecipientStatus; requested_at: string; confirmed_at: string | null };
/** What the Settings card shows: never more than the address and its state. */
export type RecipientView = { email: string; status: RecipientStatus };

export const CONFIRM_TTL_DAYS = 14;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIG_LEN = 32;
/** One address, no display name, no list: what an inbox accepts and nothing a header could be built from. */
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** The address as stored: trimmed, lower case; null when it is not one plain address. */
export function cleanRecipient(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

function sign(clinicId: string, email: string, secret: string): string {
  return createHmac("sha256", secret).update(`dv-recipient:v1:${clinicId}:${email}`).digest("base64url").slice(0, SIG_LEN);
}

/** "<clinic uuid>.<hmac>": for the confirm and the stop link of one clinic's one address. */
export function recipientToken(clinicId: string, email: string, secret: string): string {
  const id = clinicId.toLowerCase();
  if (!UUID.test(id)) throw new Error("recipient token: clinic id must be a uuid");
  return `${id}.${sign(id, email.toLowerCase(), secret)}`;
}

/** The clinic a token names, before its signature is checked; null when it is not shaped like one of ours. */
export function tokenClinic(token: string | null | undefined): string | null {
  const [id, sig, ...rest] = (token ?? "").trim().split(".");
  return !rest.length && id && sig && UUID.test(id) && sig.length === SIG_LEN ? id : null;
}

/** Was this token made for this clinic's CURRENT address? */
export function tokenMatches(token: string | null | undefined, row: Pick<RecipientRow, "clinic_id" | "email"> | null, secret: string | null): boolean {
  if (!token || !row || !secret || tokenClinic(token) !== row.clinic_id.toLowerCase()) return false;
  const want = Buffer.from(sign(row.clinic_id.toLowerCase(), row.email.toLowerCase(), secret));
  const got = Buffer.from(token.trim().split(".")[1]);
  return got.length === want.length && timingSafeEqual(got, want);
}

export type RecipientAction = "confirm" | "stop";
export function recipientLink(base: string, clinicId: string, email: string, secret: string, action: RecipientAction): string {
  return `${base}/api/dentvideo/recipient/link?t=${encodeURIComponent(recipientToken(clinicId, email, secret))}&a=${action}`;
}

/* ----------------------------------------------------------------- the emails */

const clinicLabel = (name: string | null | undefined) => (name ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || "DentVideo";

/** The one email a new address gets: who added it, what it would receive, one button, and how to be removed. */
export function recipientConfirmEmail(args: { language: string; clinicName: string; confirmUrl: string; stopUrl: string; brand?: Brand }): Rendered {
  const lang = asLocale(args.language) ?? "en";
  const t = recipientText(lang).confirm;
  const clinic = clinicLabel(args.clinicName);
  const v = { clinic, days: CONFIRM_TTL_DAYS };
  return renderEmail({
    lang,
    subject: fillText(t.subject, v),
    preheader: fillText(t.preheader, v),
    title: fillText(t.title, v),
    blocks: [
      { kind: "p", text: fillText(t.who, v) },
      { kind: "p", text: fillText(t.what, v) },
      { kind: "p", text: fillText(t.ifNot, v), muted: true },
    ],
    button: { label: t.button, url: args.confirmUrl },
    buttonAfter: 2,
    help: false,
    signoff: lifecycleText(lang).copy.signoff,
    footer: fillText(t.footer, v),
    unsubscribe: { ask: t.stopAsk, label: t.stopLabel, url: args.stopUrl },
    brand: { ...args.brand, name: clinic },
  });
}

/** What the Monday email's copy adds under the owner's version: why this person gets it, and the link that stops it. */
export function recipientCopyFooter(language: string, clinicName: string, stopUrl: string): { footer: string; unsubscribe: { ask: string; label: string; url: string } } {
  const t = recipientText(asLocale(language) ?? "en").copy;
  return { footer: fillText(t.footer, { clinic: clinicLabel(clinicName) }), unsubscribe: { ask: t.stopAsk, label: t.stopLabel, url: stopUrl } };
}

/** RFC 8058 one-click headers for the copy: a mail client's "unsubscribe" POSTs to the stop link. */
export const recipientStopHeaders = (stopUrl: string): Record<string, string> => ({ "List-Unsubscribe": `<${stopUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

/* ------------------------------------------------------------------ the pages */

export type RecipientPageState = "confirmAsk" | "confirmed" | "stopAsk" | "stopped" | "invalid" | "expired" | "error";

/** The page a link in those emails opens. An "ask" state has one button that POSTs back to `action`. */
export function recipientPage(args: { language: string; state: RecipientPageState; clinicName?: string | null; homeUrl: string; action?: string }): string {
  const lang = asLocale(args.language) ?? "en";
  const p = recipientText(lang).page;
  const v = { clinic: clinicLabel(args.clinicName), email: CONTACT_EMAIL, days: CONFIRM_TTL_DAYS };
  const [title, body, button] = (
    {
      confirmAsk: [p.confirmAskTitle, p.confirmAskBody, p.confirmButton],
      confirmed: [p.confirmedTitle, p.confirmedBody, null],
      stopAsk: [p.stopAskTitle, p.stopAskBody, p.stopButton],
      stopped: [p.stoppedTitle, p.stoppedBody, null],
      invalid: [p.invalidTitle, p.invalidBody, null],
      expired: [p.expiredTitle, p.expiredBody, null],
      error: [p.errorTitle, p.errorBody, null],
    } as const
  )[args.state];
  const rtl = lang === "ar";
  const TEAL = COLORS.teal;
  const btn = `display:inline-block;padding:12px 24px;border-radius:10px;font-family:${FONT};font-size:16px;font-weight:600;text-decoration:none`;
  const addr = esc(CONTACT_EMAIL);
  const rich = esc(fillText(body, v)).split(addr).join(`<a href="mailto:${addr}" dir="ltr" style="color:${TEAL};text-decoration:underline">${addr}</a>`);
  const action =
    button && args.action
      ? `<form method="post" action="${esc(args.action)}" style="margin:0 0 12px"><button type="submit" style="${btn};border:0;cursor:pointer;background:${TEAL};color:#fff">${esc(button)}</button></form>
<a href="${esc(args.homeUrl)}" style="color:${COLORS.muted};font-size:14px">${esc(p.back)}</a>`
      : `<a href="${esc(args.homeUrl)}" style="${btn};background:${TEAL};color:#fff">${esc(p.back)}</a>`;
  return `<!doctype html>
<html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(fillText(title, v))} · DentVideo</title></head>
<body style="margin:0;background:${COLORS.paper};font-family:${FONT};color:${COLORS.ink}">
<main style="max-width:520px;margin:0 auto;padding:48px 16px">
<p style="margin:0 0 16px;font-size:20px;font-weight:700"><span dir="ltr">Dent<span style="color:${TEAL}">Video</span></span></p>
<div style="background:#fff;border:1px solid ${COLORS.line};border-radius:16px;padding:28px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:30px;overflow-wrap:anywhere">${esc(fillText(title, v))}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:24px;overflow-wrap:anywhere">${rich}</p>
${action}
</div></main></body></html>`;
}

/* ------------------------------------------------------------------- the store */

/** plan: the clinic's plan column ("active" while it pays); only read for the owner's own clinic. */
export type RecipientClinic = { id: string; name?: string; language?: string; plan?: string };

export interface RecipientStore {
  /** The signed-in owner's clinic; null when it has none. */
  ownClinic(ownerId: string): Promise<RecipientClinic | null>;
  /** A clinic by id, for a link (no session): its name and language only. */
  clinic(clinicId: string): Promise<RecipientClinic | null>;
  /** The clinic's row; null when there is none; "missing" before 0044. */
  get(clinicId: string): Promise<RecipientRow | null | "missing">;
  /** Replaces the clinic's address with a new, unconfirmed one. */
  request(row: { clinic_id: string; owner_id: string; email: string; requested_at: string }): Promise<"ok" | "missing">;
  /** Marks the row confirmed, only while it still holds `email`; false when it does not. */
  confirm(clinicId: string, email: string, at: string): Promise<boolean>;
  /** Deletes the row, only while it still holds `email` (or whatever it holds, with no email); false when nothing was deleted. */
  remove(clinicId: string, email?: string): Promise<boolean>;
}

type Send = (to: string, msg: Rendered, opts?: SendOptions) => Promise<boolean>;
export type RecipientDeps = { send: Send; secret: string | null; base: string; now?: () => Date };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const view = (row: RecipientRow | null): RecipientView | null => (row ? { email: row.email, status: row.status } : null);

/** GET: the clinic's second recipient for the Settings card. `available` is false before 0044. */
export async function getRecipient(actor: DvActor, store: RecipientStore): Promise<NextResponse> {
  const clinic = await store.ownClinic(actor.user.id);
  if (!clinic) return json({ recipient: null, available: false }, 404);
  const row = await store.get(clinic.id);
  return row === "missing" ? json({ recipient: null, available: false }) : json({ recipient: view(row), available: true });
}

/**
 * PUT { email }: sets the clinic's second recipient and emails it the confirmation link. The same
 * address again, while it is still unconfirmed, sends the link again (the owner's "resend"); an
 * address that already confirmed is left as it is and gets nothing.
 */
export async function putRecipient(actor: DvActor, store: RecipientStore, body: unknown, deps: RecipientDeps): Promise<NextResponse> {
  const clinic = await store.ownClinic(actor.user.id);
  const t = recipientText(clinic?.language).card;
  if (!clinic) return json({ error: t.errors.failed, code: "not_found" }, 404);
  // Only a paying clinic has a Monday email to share. It also keeps this from being a way to make
  // DentVideo send mail, with a clinic name of one's choosing in it, to any address for free.
  if (clinic.plan !== "active") return json({ error: t.errors.unavailable, code: "no_plan" }, 403);
  const email = cleanRecipient((body as { email?: unknown } | null)?.email);
  if (!email) return json({ error: t.errors.invalid, code: "invalid" }, 400);
  // The owner already gets the email: a second copy to the same inbox is nothing anyone asked for.
  if (email === (actor.user.email ?? "").trim().toLowerCase()) return json({ error: t.errors.same, code: "same" }, 400);
  // No secret, no link that proves the mailbox: nothing is stored and nothing is sent.
  if (!deps.secret) return json({ error: t.errors.unavailable, code: "unavailable" }, 503);
  const stored = await store.get(clinic.id);
  if (stored === "missing") return json({ error: t.errors.unavailable, code: "unavailable" }, 503);
  if (stored && stored.email === email && stored.status === "confirmed") return json({ ok: true, recipient: view(stored), message: fillText(t.confirmed, { email }) });

  const now = (deps.now?.() ?? new Date()).toISOString();
  const saved = await store.request({ clinic_id: clinic.id, owner_id: actor.user.id, email, requested_at: now });
  if (saved === "missing") return json({ error: t.errors.unavailable, code: "unavailable" }, 503);
  const recipient: RecipientView = { email, status: "pending" };
  const msg = recipientConfirmEmail({
    language: clinic.language ?? "en",
    clinicName: clinic.name ?? "",
    confirmUrl: recipientLink(deps.base, clinic.id, email, deps.secret, "confirm"),
    stopUrl: recipientLink(deps.base, clinic.id, email, deps.secret, "stop"),
  });
  const sent = await deps.send(email, msg, { log: { clinicId: clinic.id, kind: "recipient_confirm", language: asLocale(clinic.language) ?? null } }).catch(() => false);
  // The address stays, unconfirmed: it gets nothing, and saving it again sends the link again.
  if (!sent) return json({ error: t.errors.notSent, code: "not_sent", recipient }, 502);
  return json({ ok: true, recipient, message: fillText(t.sent, { email }) });
}

/** DELETE: the owner removes the address. Its links stop working at once. */
export async function deleteRecipient(actor: DvActor, store: RecipientStore): Promise<NextResponse> {
  const clinic = await store.ownClinic(actor.user.id);
  const t = recipientText(clinic?.language).card;
  if (!clinic) return json({ error: t.errors.failed, code: "not_found" }, 404);
  const stored = await store.get(clinic.id);
  if (stored === "missing") return json({ error: t.errors.unavailable, code: "unavailable" }, 503);
  if (stored) await store.remove(clinic.id);
  return json({ ok: true, recipient: null, message: t.removed });
}

/* ------------------------------------------------------- the links in the emails */

export type LinkRequest = { method: "GET" | "POST"; url: string; accept?: string | null; language?: string | null };
export type LinkResponse = { status: number; contentType: string; body: string };
export type LinkDeps = { store: () => RecipientStore; secret: string | null; homeUrl: string; now?: () => Date };

/**
 * The confirm and stop links (no login; the signed token is the proof of the mailbox).
 *
 *   GET   shows a page with one button and changes nothing.
 *   POST  the button, or a mail client's one-click unsubscribe: confirms, or stops and deletes.
 *
 * A token that does not match the clinic's current address (forged, for another clinic, or for an
 * address since changed or removed) is "invalid" and changes nothing.
 */
export async function handleRecipientLink(req: LinkRequest, deps: LinkDeps): Promise<LinkResponse> {
  const url = new URL(req.url);
  const token = url.searchParams.get("t");
  const action: RecipientAction | null = url.searchParams.get("a") === "confirm" ? "confirm" : url.searchParams.get("a") === "stop" ? "stop" : null;
  const wantsHtml = req.method === "GET" || /text\/html/i.test(req.accept ?? "");
  const visitor = asLocale(req.language) ?? "en";
  const out = (status: number, state: RecipientPageState, clinic?: RecipientClinic | null): LinkResponse =>
    wantsHtml
      ? {
          status,
          contentType: "text/html; charset=utf-8",
          body: recipientPage({ language: asLocale(clinic?.language) ?? visitor, state, clinicName: clinic?.name, homeUrl: deps.homeUrl, action: `${url.pathname}${url.search}` }),
        }
      : { status, contentType: "text/plain", body: state };

  const clinicId = tokenClinic(token);
  if (!clinicId || !action || !deps.secret) return out(400, "invalid");
  try {
    const store = deps.store();
    const row = await store.get(clinicId);
    if (row === "missing" || !tokenMatches(token, row, deps.secret)) return out(400, "invalid");
    const clinic = await store.clinic(clinicId);
    const now = deps.now?.() ?? new Date();
    if (action === "stop") {
      if (req.method === "GET") return out(200, "stopAsk", clinic);
      await store.remove(clinicId, row!.email);
      return out(200, "stopped", clinic);
    }
    // Already confirmed: say so again, change nothing.
    if (row!.status === "confirmed") return out(200, "confirmed", clinic);
    if (now.getTime() - Date.parse(row!.requested_at) > CONFIRM_TTL_DAYS * 86_400_000) return out(410, "expired", clinic);
    if (req.method === "GET") return out(200, "confirmAsk", clinic);
    // The address may have been changed between the page and the button: then nothing is confirmed.
    return (await store.confirm(clinicId, row!.email, now.toISOString())) ? out(200, "confirmed", clinic) : out(400, "invalid", clinic);
  } catch (e) {
    console.error("[dentvideo] recipient link failed", (e as Error).message);
    return out(503, "error");
  }
}

/* -------------------------------------------------------------- Liman (Supabase) */

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const COLS = "clinic_id, owner_id, email, status, requested_at, confirmed_at";

function asRow(data: unknown): RecipientRow | null {
  const r = data as Partial<RecipientRow> | null;
  if (!r || typeof r.clinic_id !== "string" || typeof r.email !== "string") return null;
  return { clinic_id: r.clinic_id, owner_id: String(r.owner_id ?? ""), email: r.email, status: r.status === "confirmed" ? "confirmed" : "pending", requested_at: String(r.requested_at ?? ""), confirmed_at: r.confirmed_at ?? null };
}

/**
 * `db` reads the owner's own clinic (the session's client, RLS); `admin` (service role) reads and
 * writes the recipient rows and, for a link, a clinic's name and language by id. For the links and
 * the Monday send there is no session: pass the service client as both.
 */
export function supabaseRecipientStore(db: SupabaseClient, admin: () => SupabaseClient | null): RecipientStore {
  const service = () => {
    const a = admin();
    if (!a) throw new Error("DentVideo backend is not configured");
    return a;
  };
  const clinicOf = (data: { id?: unknown; profile?: unknown; plan?: unknown } | null): RecipientClinic | null => {
    if (!data || typeof data.id !== "string") return null;
    const p = (data.profile ?? {}) as Record<string, unknown>;
    return { id: data.id, name: str(p.name, 120), language: str(p.language, 8), plan: str(data.plan, 20) };
  };
  return {
    async ownClinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("id, profile, plan").eq("owner_id", ownerId).maybeSingle();
      return clinicOf(data);
    },
    async clinic(clinicId) {
      const { data } = await service().from("dentvid_clinics").select("id, profile").eq("id", clinicId).maybeSingle();
      return clinicOf(data);
    },
    async get(clinicId) {
      const { data, error } = await service().from("dentvid_extra_recipients").select(COLS).eq("clinic_id", clinicId).maybeSingle();
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`extra recipient: ${error.message}`);
      }
      return asRow(data);
    },
    async request(row) {
      const { error } = await service()
        .from("dentvid_extra_recipients")
        .upsert({ ...row, status: "pending", confirmed_at: null, updated_at: row.requested_at }, { onConflict: "clinic_id" });
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`extra recipient: ${error.message}`);
      }
      return "ok";
    },
    async confirm(clinicId, email, at) {
      const { data, error } = await service()
        .from("dentvid_extra_recipients")
        .update({ status: "confirmed", confirmed_at: at, updated_at: at })
        .eq("clinic_id", clinicId)
        .eq("email", email)
        .select("clinic_id");
      if (error) throw new Error(`extra recipient: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },
    async remove(clinicId, email) {
      let q = service().from("dentvid_extra_recipients").delete().eq("clinic_id", clinicId);
      if (email) q = q.eq("email", email);
      const { data, error } = await q.select("clinic_id");
      if (error) throw new Error(`extra recipient: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },
  };
}

/** The Settings card's view; undefined when 0044 is not applied or the read failed (the card is then not shown). */
export async function loadRecipientView(admin: SupabaseClient | null, clinicId: string): Promise<RecipientView | null | undefined> {
  if (!admin) return undefined;
  try {
    const row = await supabaseRecipientStore(admin, () => admin).get(clinicId);
    return row === "missing" ? undefined : view(row);
  } catch {
    return undefined;
  }
}

/**
 * The confirmed second recipient of a clinic's Monday email and the link that stops it; null when
 * there is none, it has not confirmed, there is no secret to sign the stop link with, or the row
 * cannot be read. Never throws: the owner's email does not depend on it.
 */
export async function confirmedRecipient(admin: SupabaseClient, clinicId: string, opts: { secret: string | null; base: string }): Promise<{ email: string; stopUrl: string } | null> {
  if (!opts.secret) return null;
  try {
    const row = await supabaseRecipientStore(admin, () => admin).get(clinicId);
    if (!row || row === "missing" || row.status !== "confirmed" || !cleanRecipient(row.email)) return null;
    return { email: row.email, stopUrl: recipientLink(opts.base, clinicId, row.email, opts.secret, "stop") };
  } catch {
    return null;
  }
}
