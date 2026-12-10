import { createHmac, timingSafeEqual } from "node:crypto";
import { lifecycleText } from "@/content/dentvideo-lifecycle";
import { COLORS, FONT, esc } from "./email-layout";
import { postingText } from "@/content/dentvideo-posting";
import { byPostingTime, isMissingColumn, weekSchedule } from "./posting";
import { asLocale } from "./locale";

/**
 * "Approve all in one tap" from the "your week is ready" email, no login.
 *
 *   Token   "<clinic uuid>.<week YYYY-MM-DD>.<expiry, unix s>.<hmac>": HMAC-
 *           SHA256 under the unsubscribe secret with its own purpose tag
 *           ("dv-approve:v1"), so an unsubscribe token can never approve and
 *           vice versa. Valid for APPROVE_TTL_DAYS — a forwarded or old email
 *           stops working after that.
 *   GET     shows the week's ready videos and one "Approve" button. It
 *           changes nothing, so a mail scanner that opens every link cannot
 *           approve anything (same rule as RFC 8058 unsubscribe).
 *   POST    the button: approves this clinic's videos of that week that are
 *           "ready" and still "pending". Never a flagged video (those need
 *           the dentist's look in the app), never another week, never another
 *           clinic, never a paused or cancelled clinic.
 *
 * Approving only marks videos publishable; nothing is posted anywhere.
 *
 * After the tap ("done"), and when the link is opened again with nothing
 * left to approve ("nothing"), the page lists the week's approved videos
 * that are not ticked as posted, each with a link to its own no-login post
 * page (post-link.ts: /post?t=<this same token>&v=<video>). Before, the only
 * way on was "Open my library": a sign-in on a phone that came from an
 * email. The token in the link is the one the page was opened with, so the
 * list grants nothing the email did not already.
 */
export const APPROVE_TTL_DAYS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const WEEK = /^\d{4}-\d{2}-\d{2}$/;
const SIG_LEN = 32;

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(`dv-approve:v1:${payload}`).digest("base64url").slice(0, SIG_LEN);

export function approveToken(clinicId: string, week: string, secret: string, now = new Date()): string {
  const id = clinicId.toLowerCase();
  if (!UUID.test(id) || !WEEK.test(week)) throw new Error("approve token: bad clinic id or week");
  const exp = Math.floor(now.getTime() / 1000) + APPROVE_TTL_DAYS * 86_400;
  const payload = `${id}.${week}.${exp}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyApproveToken(token: string | null | undefined, secret: string | null, now = new Date()): { clinicId: string; week: string } | null {
  if (!token || !secret) return null;
  const parts = token.trim().split(".");
  if (parts.length !== 4) return null;
  const [id, week, exp, sig] = parts;
  if (!UUID.test(id) || !WEEK.test(week) || !/^\d{9,11}$/.test(exp) || sig.length !== SIG_LEN) return null;
  const want = Buffer.from(sign(`${id}.${week}.${exp}`, secret));
  const got = Buffer.from(sig);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  if (Number(exp) * 1000 < now.getTime()) return null;
  return { clinicId: id, week };
}

export function approveUrl(apiOrigin: string, clinicId: string, week: string, secret: string, now = new Date()): string {
  return `${apiOrigin}/api/dentvideo/approve?t=${encodeURIComponent(approveToken(clinicId, week, secret, now))}`;
}

/* ------------------------------------------------------------------ handler */

export type ApproveItem = { id: string; title: string };
/** A video of the week as the "what to post next" list needs it. */
export type WeekVideo = { id: string; title: string; status: string; approval: string; week_of: string; posted_at?: string | null };

export interface ApproveStore {
  clinic(id: string): Promise<{ plan: string; language: string | null; country?: string | null } | null>;
  /** This clinic's finished generated videos of `week` (ready or flagged), for the list of videos still to post. Optional. */
  week?(clinicId: string, week: string): Promise<WeekVideo[]>;
  /** This clinic's videos of `week` with status "ready" and approval "pending". */
  pending(clinicId: string, week: string): Promise<ApproveItem[]>;
  /** Approves exactly those ids (re-checking clinic, week, status and approval); returns how many changed. */
  approve(clinicId: string, week: string, ids: string[]): Promise<number>;
}

/**
 * The week's videos the dentist can post now, in posting order: finished and
 * unflagged, approved, not ticked as posted. The order is the week's schedule
 * (posting.ts), the same as the app and the Monday email.
 */
export function videosToPost(items: WeekVideo[], week: string, place: { country?: string | null; language?: string | null }): ApproveItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const order = byPostingTime(weekSchedule(items, week, { country: place.country ?? null, locale: asLocale(place.language ?? undefined) ?? "en" }));
  return order
    .map(([id]) => byId.get(id))
    .filter((i): i is WeekVideo => !!i && i.status === "ready" && i.approval === "approved" && !i.posted_at)
    .map((i) => ({ id: i.id, title: i.title }));
}

export type ApproveState = "confirm" | "done" | "nothing" | "invalid" | "error";
export type ApproveResponse = { status: number; body: string };

export async function handleApprove(
  req: { method: "GET" | "POST"; url: string; language?: string | null },
  deps: {
    store: () => ApproveStore;
    secret: string | null;
    appUrl: string;
    /** Where the one-video post page lives ("https://dentvideo.com/post"); without it the page lists no videos to post. */
    postUrl?: string;
    now?: () => Date;
    onApproved?: (clinicId: string, n: number) => void;
  },
): Promise<ApproveResponse> {
  const url = new URL(req.url);
  const token = url.searchParams.get("t");
  const v = verifyApproveToken(token, deps.secret, deps.now?.() ?? new Date());
  const page = (status: number, state: ApproveState, language: string | null | undefined, items: ApproveItem[] = [], n = 0, post: PostLink[] = []) => ({
    status,
    body: approvePage({ language: language ?? "en", state, items, count: n, appUrl: deps.appUrl, action: `${url.pathname}${url.search}`, post }),
  });
  // The approved videos still to post, each with its post page under this same token. An extra: any failure lists none.
  const toPost = async (store: ApproveStore, country: string | null | undefined, lang: string | null | undefined): Promise<PostLink[]> => {
    if (!v || !token || !deps.postUrl || !store.week) return [];
    try {
      const list = videosToPost(await store.week(v.clinicId, v.week), v.week, { country, language: lang });
      return list.map((i) => ({ title: i.title, href: `${deps.postUrl}?t=${encodeURIComponent(token.trim())}&v=${encodeURIComponent(i.id)}` }));
    } catch (e) {
      console.warn("[dentvideo] approve page: videos to post unavailable", (e as Error).message);
      return [];
    }
  };
  if (!v) return page(400, "invalid", req.language);
  let language = req.language;
  try {
    const store = deps.store();
    const clinic = await store.clinic(v.clinicId);
    language = clinic?.language ?? language;
    if (!clinic || clinic.plan !== "active") return page(200, "nothing", language);
    const items = await store.pending(v.clinicId, v.week);
    if (!items.length) return page(200, "nothing", language, [], 0, await toPost(store, clinic.country, language));
    if (req.method === "GET") return page(200, "confirm", language, items, items.length);
    const n = await store.approve(v.clinicId, v.week, items.map((i) => i.id));
    if (n > 0) deps.onApproved?.(v.clinicId, n);
    return page(200, n > 0 ? "done" : "nothing", language, [], n, await toPost(store, clinic.country, language));
  } catch (e) {
    console.error("[dentvideo] approve link failed", (e as Error).message);
    return page(503, "error", language);
  }
}

/** A video still to post and the address of its own post page. */
export type PostLink = { title: string; href: string };

/**
 * The page the approve link opens, in the clinic's language. `post`: after
 * approving (or with nothing left to approve), the approved videos still to
 * post; each row is the video's title and one "Save & share" link, the words
 * the Monday email uses for the same page.
 */
export function approvePage(args: { language: string; state: ApproveState; items: ApproveItem[]; count: number; appUrl: string; action: string; post?: PostLink[] }): string {
  const { lang, copy } = lifecycleText(args.language);
  const p = copy.approvePage;
  const [title, body] =
    args.state === "confirm"
      ? [p.confirmTitle, p.confirmBody]
      : args.state === "done"
        ? [p.doneTitle, p.doneBody]
        : args.state === "nothing"
          ? [p.nothingTitle, p.nothingBody]
          : args.state === "invalid"
            ? [p.invalidTitle, p.invalidBody.replace("{days}", String(APPROVE_TTL_DAYS))]
            : [p.errorTitle, p.errorBody];
  const rtl = lang === "ar";
  const btn = `display:inline-block;padding:14px 26px;border-radius:10px;font-family:${FONT};font-size:16px;font-weight:600;text-decoration:none`;
  const list = args.state === "confirm" ? `<ul style="margin:0 0 20px;padding-${rtl ? "right" : "left"}:20px;font-size:15px;line-height:24px">${args.items.map((i) => `<li>${esc(i.title)}</li>`).join("")}</ul>` : "";
  const post = args.state === "done" || args.state === "nothing" ? (args.post ?? []).filter((v) => /^https?:\/\//.test(v.href)).slice(0, 7) : [];
  const share = postingText(lang).email.share;
  // One row per video: its title, and an outlined button a thumb can hit (44 px tall) that opens its post page.
  const chip = `display:inline-block;padding:11px 18px;border:1.5px solid ${COLORS.teal};border-radius:999px;color:${COLORS.teal};font-family:${FONT};font-size:14px;line-height:19px;font-weight:600;text-decoration:none;white-space:nowrap`;
  const postList = post.length
    ? `<ul data-to-post style="list-style:none;margin:0 0 20px;padding:0">${post
        .map(
          (v, i) =>
            `<li style="${i ? `border-top:1px solid ${COLORS.line};` : ""}padding:12px 0"><p dir="auto" style="margin:0 0 8px;font-size:16px;line-height:22px;font-weight:600;color:${COLORS.ink};overflow-wrap:anywhere">${esc(v.title)}</p><a href="${esc(v.href)}" style="${chip}">${esc(share)}</a></li>`,
        )
        .join("")}</ul>`
    : "";
  // With videos to post listed, the library is the quieter way on; without them it stays the one button.
  const openApp = post.length
    ? `<a href="${esc(args.appUrl)}" style="color:${COLORS.teal};font-size:15px">${esc(p.open)}</a>`
    : `<a href="${esc(args.appUrl)}" style="${btn};background:${COLORS.teal};color:#fff">${esc(p.open)}</a>`;
  const actions =
    args.state === "confirm"
      ? `<form method="post" action="${esc(args.action)}" style="margin:0 0 14px"><button type="submit" style="${btn};border:0;cursor:pointer;background:${COLORS.teal};color:#fff">${esc(p.confirmButton)}</button></form><a href="${esc(args.appUrl)}" style="color:${COLORS.teal};font-size:15px">${esc(p.watchFirst)}</a>`
      : `${postList}${openApp}`;
  return `<!doctype html>
<html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><title>${esc(title)} · DentVideo</title></head>
<body style="margin:0;background:${COLORS.paper};font-family:${FONT};color:${COLORS.ink}">
<main style="max-width:560px;margin:0 auto;padding:40px 16px">
<p style="margin:0 0 16px;font-size:20px;font-weight:700"><span dir="ltr">Dent<span style="color:${COLORS.teal}">Video</span></span></p>
<div style="background:#fff;border:1px solid ${COLORS.line};border-top:4px solid ${COLORS.teal};border-radius:16px;padding:28px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:30px">${esc(title)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:24px;color:${COLORS.body}">${esc(body)}</p>
${list}${actions}
</div></main></body></html>`;
}

/* ------------------------------------------------------------------ store */

type Db = import("@supabase/supabase-js").SupabaseClient;

export function supabaseApproveStore(db: Db): ApproveStore {
  return {
    async clinic(id) {
      const { data } = await db.from("dentvid_clinics").select("plan, profile").eq("id", id).maybeSingle();
      if (!data) return null;
      const profile = (data.profile ?? {}) as { language?: string; country?: string };
      return { plan: String(data.plan), language: profile.language ?? null, country: profile.country ?? null };
    },
    async week(clinicId, week) {
      const read = (cols: string) =>
        db.from("dentvid_items").select(cols).eq("clinic_id", clinicId).eq("week_of", week).eq("kind", "generated").in("status", ["ready", "flagged"]).order("created_at", { ascending: true }).limit(30);
      const COLS = "id, title, status, approval, week_of";
      let res = await read(`${COLS}, posted_at`);
      // Before 0012 nothing can be ticked as posted: every approved video is still to post.
      if (res.error && isMissingColumn(res.error, "posted_at")) res = await read(COLS);
      if (res.error) throw new Error(res.error.message);
      return ((res.data ?? []) as unknown as (Omit<WeekVideo, "title"> & { title: string | null })[]).map((r) => ({ ...r, title: r.title ?? "" }));
    },
    async pending(clinicId, week) {
      const { data, error } = await db
        .from("dentvid_items")
        .select("id, title")
        .eq("clinic_id", clinicId)
        .eq("week_of", week)
        .eq("kind", "generated")
        .eq("status", "ready")
        .eq("approval", "pending")
        .order("created_at", { ascending: true })
        .limit(30);
      if (error) throw new Error(error.message);
      return ((data ?? []) as { id: string; title: string | null }[]).map((r) => ({ id: r.id, title: r.title ?? "" }));
    },
    async approve(clinicId, week, ids) {
      if (!ids.length) return 0;
      const { data, error } = await db
        .from("dentvid_items")
        .update({ approval: "approved", updated_at: new Date().toISOString() })
        .in("id", ids)
        .eq("clinic_id", clinicId)
        .eq("week_of", week)
        .eq("status", "ready")
        .eq("approval", "pending")
        .select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length;
    },
  };
}
