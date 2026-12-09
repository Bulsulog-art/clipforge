import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sharePagesText, type SharePagesText } from "@/content/dentvideo-share-pages";
import { isMissing, type DvActor } from "./clinic-requests";

/**
 * Share links (migration 0045, table dentvid_share_links): a second use for a
 * clinic's approved videos, beyond social.
 *
 *   playlist  one link per clinic to a page that loops its approved videos,
 *             for a TV or tablet in the waiting room   (/tv/<token>)
 *   video     one link per approved video, to send to a patient after a
 *             visit (aftercare)                         (/watch/<token>)
 *
 * The token is "<link uuid>.<hmac>": the link's id is random (122 bits) and
 * the HMAC (SHA-256, cut to 32 chars = 192 bits, keyed with the server-only
 * secret the other signed links use) covers a version tag, the kind and the
 * id, so a token cannot be guessed, made for another link, or used as the
 * other kind. It is checked against its row on every request: a link the
 * clinic turned off (revoked_at) stops at once, and a new link gets a new id.
 *
 * What a page can show is decided here, from the link's own row, never from
 * the request: the clinic the link belongs to, and only that clinic's
 * APPROVED, finished videos whose file lies in its owner's folder. A patient
 * link shows its one video only while that video is still approved.
 *
 * Privacy: the pages set no cookie, load nothing from a third party, have no
 * analytics, no pixel and no form, and the server stores nothing about a
 * visit (no view count, no IP: 0045 has no such column). The only data on
 * them is the clinic's logo and name and the videos with their titles.
 */

export type ShareKind = "playlist" | "video";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIG_LEN = 32;
const BUCKET = "dentvid";
const TABLE = "dentvid_share_links";
/** Videos a waiting-room page loops (the newest approved ones). */
export const PLAYLIST_MAX = 40;
/** How long a page's video addresses work; the waiting-room page asks for fresh ones well before (TV_REFRESH_MS). */
export const SHARE_URL_TTL_SEC = 3 * 3600;
export const TV_REFRESH_MS = 45 * 60_000;

const sign = (kind: ShareKind, id: string, secret: string) => createHmac("sha256", secret).update(`dv-share:v1:${kind}:${id}`).digest("base64url").slice(0, SIG_LEN);

export function shareToken(kind: ShareKind, linkId: string, secret: string): string {
  const id = linkId.toLowerCase();
  if (!UUID.test(id)) throw new Error("share token: link id must be a uuid");
  return `${id}.${sign(kind, id, secret)}`;
}

/** The link id a token was made for, or null when it is malformed, not ours, or of the other kind. */
export function verifyShareToken(kind: ShareKind, token: string | null | undefined, secret: string | null): string | null {
  if (!token || !secret) return null;
  const [id, sig, ...rest] = token.trim().split(".");
  if (rest.length || !id || !sig || !UUID.test(id) || sig.length !== SIG_LEN) return null;
  const want = Buffer.from(sign(kind, id, secret));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want) ? id : null;
}

/* ------------------------------------------------------------------ the owner's side */

export interface ShareStore {
  clinic(ownerId: string): Promise<{ id: string; language?: string } | null>;
  /** The owner's own video, if it may be shared: approved and finished. Null for anyone else's id. */
  shareableItem(ownerId: string, itemId: string): Promise<{ id: string; clinic_id: string } | null>;
  /** The owner's live link of this kind (and video); "missing" when 0045 is not applied. */
  live(ownerId: string, kind: ShareKind, itemId: string | null): Promise<{ id: string } | null | "missing">;
  create(row: { clinic_id: string; owner_id: string; kind: ShareKind; item_id: string | null }): Promise<{ id: string } | "missing">;
  revoke(ownerId: string, kind: ShareKind, itemId: string | null): Promise<"ok" | "missing">;
}

export type ShareDeps = { store: ShareStore; secret: string | null; url: (kind: ShareKind, token: string) => string; locale?: string };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

type Asked = { kind: ShareKind; itemId: string | null };
function parse(body: unknown): Asked | null {
  const b = (body ?? {}) as { kind?: unknown; itemId?: unknown };
  if (b.kind === "playlist") return { kind: "playlist", itemId: null };
  if (b.kind === "video" && typeof b.itemId === "string" && UUID.test(b.itemId.toLowerCase())) return { kind: "video", itemId: b.itemId.toLowerCase() };
  return null;
}

async function context(actor: DvActor, deps: ShareDeps, body: unknown) {
  const clinic = await deps.store.clinic(actor.user.id);
  const t = sharePagesText(deps.locale ?? clinic?.language);
  if (!clinic) return { stop: json({ error: t.unavailable, code: "not_found" }, 404) };
  const asked = parse(body);
  if (!asked) return { stop: json({ error: t.failed, code: "invalid" }, 400) };
  if (!deps.secret) return { stop: json({ error: t.unavailable, code: "unavailable" }, 503) };
  return { clinic, t, asked, secret: deps.secret };
}

/** GET: the live link's address, or null when there is none. */
export async function getShareLink(actor: DvActor, deps: ShareDeps, query: unknown): Promise<NextResponse> {
  const c = await context(actor, deps, query);
  if ("stop" in c) return c.stop!;
  const live = await deps.store.live(actor.user.id, c.asked.kind, c.asked.itemId);
  if (live === "missing") return json({ url: null, available: false });
  return json({ url: live ? deps.url(c.asked.kind, shareToken(c.asked.kind, live.id, c.secret)) : null, available: true });
}

/** POST: the link's address; made now if there is none (pressing twice gives the same link). */
export async function createShareLink(actor: DvActor, deps: ShareDeps, body: unknown): Promise<NextResponse> {
  const c = await context(actor, deps, body);
  if ("stop" in c) return c.stop!;
  const { asked, clinic, t } = c;
  if (asked.kind === "video") {
    // Owner-scoped: another clinic's video, or one that is not approved, is simply not found.
    const item = await deps.store.shareableItem(actor.user.id, asked.itemId!);
    if (!item || item.clinic_id !== clinic.id) return json({ error: t.failed, code: "not_found" }, 404);
  }
  let link = await deps.store.live(actor.user.id, asked.kind, asked.itemId);
  if (link === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  if (!link) {
    // The clinic and the owner come from the session, never from the body.
    const made = await deps.store.create({ clinic_id: clinic.id, owner_id: actor.user.id, kind: asked.kind, item_id: asked.itemId });
    if (made === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
    link = made;
  }
  return json({ ok: true, url: deps.url(asked.kind, shareToken(asked.kind, link.id, c.secret)) });
}

/** DELETE: turn the link off. The address stops working at once; a later link is a new address. */
export async function revokeShareLink(actor: DvActor, deps: ShareDeps, body: unknown): Promise<NextResponse> {
  const c = await context(actor, deps, body);
  if ("stop" in c) return c.stop!;
  if ((await deps.store.revoke(actor.user.id, c.asked.kind, c.asked.itemId)) === "missing") return json({ error: c.t.unavailable, code: "unavailable" }, 503);
  return json({ ok: true, url: null });
}

const DECIDED = ["ready", "flagged"];

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`), always filtered by the session's owner. */
export function supabaseShareStore(db: SupabaseClient, admin: () => SupabaseClient | null): ShareStore {
  const w = () => {
    const a = admin();
    if (!a) throw new Error("DentVideo backend is not configured");
    return a;
  };
  const scoped = (q: any, kind: ShareKind, itemId: string | null) => (kind === "video" ? q.eq("item_id", itemId) : q.is("item_id", null)); // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("id, profile").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      return { id: data.id as string, language: (data.profile as { language?: string } | null)?.language };
    },
    async shareableItem(ownerId, itemId) {
      const { data } = await db.from("dentvid_items").select("id, clinic_id, video_path").eq("id", itemId).eq("owner_id", ownerId).eq("approval", "approved").in("status", DECIDED).maybeSingle();
      const r = data as { id: string; clinic_id: string; video_path?: string | null } | null;
      return r?.video_path ? { id: r.id, clinic_id: r.clinic_id } : null;
    },
    async live(ownerId, kind, itemId) {
      const { data, error } = await scoped(db.from(TABLE).select("id").eq("owner_id", ownerId).eq("kind", kind).is("revoked_at", null), kind, itemId).limit(1);
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`share links: ${error.message}`);
      }
      const row = (data ?? [])[0] as { id: string } | undefined;
      return row ? { id: row.id } : null;
    },
    async create(row) {
      const { data, error } = await w().from(TABLE).insert(row).select("id").single();
      if (error) {
        if (isMissing(error)) return "missing";
        // Two presses at once: the unique index let one through; the other reads the link that exists.
        if (error.code === "23505" || /duplicate key/i.test(error.message ?? "")) {
          const { data: have } = await scoped(w().from(TABLE).select("id").eq("owner_id", row.owner_id).eq("kind", row.kind).is("revoked_at", null), row.kind, row.item_id).limit(1);
          const one = (have ?? [])[0] as { id: string } | undefined;
          if (one) return { id: one.id };
        }
        throw new Error(`share links: ${error.message}`);
      }
      return { id: (data as { id: string }).id };
    },
    async revoke(ownerId, kind, itemId) {
      const { error } = await scoped(w().from(TABLE).update({ revoked_at: new Date().toISOString() }).eq("owner_id", ownerId).eq("kind", kind).is("revoked_at", null), kind, itemId);
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`share links: ${error.message}`);
      }
      return "ok";
    },
  };
}

/** The waiting-room link for the Settings page: its address when there is one; null when 0045 is not applied or no secret is set. */
export async function loadPlaylistLink(db: SupabaseClient, ownerId: string, secret: string | null, url: ShareDeps["url"]): Promise<{ url: string | null } | null> {
  if (!secret) return null;
  try {
    const live = await supabaseShareStore(db, () => null).live(ownerId, "playlist", null);
    if (live === "missing") return null;
    return { url: live ? url("playlist", shareToken("playlist", live.id, secret)) : null };
  } catch {
    return null;
  }
}

/** Which of these videos have a live patient link (for the cards). Empty when 0045 is not applied. */
export async function loadVideoLinks(db: SupabaseClient, ownerId: string, secret: string | null, url: ShareDeps["url"]): Promise<Map<string, string> | null> {
  if (!secret) return null;
  const out = new Map<string, string>();
  try {
    const { data, error } = await db.from(TABLE).select("id, item_id").eq("owner_id", ownerId).eq("kind", "video").is("revoked_at", null).limit(500);
    if (error) return isMissing(error) ? null : out;
    for (const r of (data ?? []) as { id: string; item_id: string | null }[]) if (r.item_id) out.set(r.item_id, url("video", shareToken("video", r.id, secret)));
  } catch {
    // The library never breaks over share links.
  }
  return out;
}

/* ------------------------------------------------------------------ the public pages */

export type SharedVideo = { title: string; url: string; poster?: string };
export type SharedPage = { clinic: { name: string; language?: string; logoUrl?: string }; videos: SharedVideo[] };

/**
 * What a token may show, or null when the link is not ours, was turned off, or
 * its clinic is gone. `admin` is the service role: every read below is pinned
 * to the clinic and owner the LINK's row names, so nothing a visitor sends can
 * widen it.
 */
export async function resolveShare(admin: SupabaseClient, kind: ShareKind, token: string | null | undefined, secret: string | null): Promise<SharedPage | null | "missing"> {
  const id = verifyShareToken(kind, token, secret);
  if (!id) return null;
  const { data: link, error } = await admin.from(TABLE).select("id, clinic_id, owner_id, kind, item_id, revoked_at").eq("id", id).maybeSingle();
  if (error) return isMissing(error) ? "missing" : null;
  const row = link as { clinic_id: string; owner_id: string; kind: string; item_id: string | null; revoked_at: string | null } | null;
  if (!row || row.revoked_at || row.kind !== kind || (kind === "video" && !row.item_id)) return null;
  const { data: clinic } = await admin.from("dentvid_clinics").select("id, owner_id, profile, logo_path").eq("id", row.clinic_id).maybeSingle();
  const c = clinic as { id: string; owner_id: string; profile?: { name?: string; language?: string } | null; logo_path?: string | null } | null;
  if (!c || c.owner_id !== row.owner_id) return null;
  let q = admin.from("dentvid_items").select("id, title, video_path, thumb_path, week_of, created_at").eq("clinic_id", c.id).eq("owner_id", c.owner_id).eq("approval", "approved").in("status", DECIDED);
  if (kind === "video") q = q.eq("id", row.item_id as string);
  const { data: items } = await q.order("week_of", { ascending: false }).order("created_at", { ascending: false }).limit(kind === "video" ? 1 : PLAYLIST_MAX);
  // Only files in the owner's own folder are ever signed.
  const own = (p: unknown): p is string => typeof p === "string" && p.startsWith(`${c.owner_id}/`) && !p.includes("..");
  const rows = ((items ?? []) as { id: string; title?: string | null; video_path?: string | null; thumb_path?: string | null }[]).filter((r) => own(r.video_path));
  const logo = own(c.logo_path) ? c.logo_path : null;
  const paths = [...new Set([...rows.flatMap((r) => [r.video_path as string, ...(own(r.thumb_path) ? [r.thumb_path] : [])]), ...(logo ? [logo] : [])])];
  const urls = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 100) {
    const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths.slice(i, i + 100), SHARE_URL_TTL_SEC);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const videos: SharedVideo[] = [];
  for (const r of rows) {
    const url = urls.get(r.video_path as string);
    const poster = own(r.thumb_path) ? urls.get(r.thumb_path) : undefined;
    if (url) videos.push({ title: (r.title ?? "").trim(), url, ...(poster ? { poster } : {}) });
  }
  return { clinic: { name: (c.profile?.name ?? "").trim(), language: c.profile?.language, logoUrl: logo ? urls.get(logo) : undefined }, videos };
}

/* ------------------------------------------------------------------------- HTML */

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
/** JSON for an inline <script>: no "</script>" and no HTML comment can come out of it. */
const inlineJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Arabic','Noto Sans JP',sans-serif";

export const SHARE_PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "referrer-policy": "no-referrer",
} as const;

const head = (lang: string, title: string, css: string) =>
  `<!doctype html>\n<html lang="${esc(lang)}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${css}</style></head>`;

const pageLang = (language: string | undefined) => (language && /^[a-z]{2}$/.test(language) ? language : "en");
const titled = (text: string, clinic: string) => (clinic ? text.replace("{clinic}", clinic) : text.replace(/\s*[:：]?\s*\{clinic\}\s*/, " ").trim());

/** A link that is off, unknown or over its limit: a plain message, nothing about any clinic. */
export function shareMessagePage(language: string | undefined, which: "gone" | "busy"): string {
  const lang = pageLang(language);
  const t = sharePagesText(lang).page;
  return `${head(lang, t[which], `body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1216;color:#e8eef0;font-family:${FONT}}p{margin:0;padding:24px;font-size:18px;line-height:1.5;text-align:center}`)}<body><p>${esc(t[which])}</p></body></html>`;
}

/**
 * The waiting-room page: the clinic's approved videos, one after another, forever.
 * Muted until someone taps (browsers allow only muted autoplay); a video that
 * fails to load is skipped; the list is fetched again every TV_REFRESH_MS
 * (new approvals appear, the signed addresses never run out, and a link that
 * was turned off stops showing videos). No cookie, no storage, no request to
 * anyone but this page and the video files.
 */
export function tvPage(page: SharedPage, text: SharePagesText["page"] = sharePagesText(page.clinic.language).page): string {
  const lang = pageLang(page.clinic.language);
  const title = titled(text.tvTitle, page.clinic.name);
  const css = `html,body{margin:0;height:100%;background:#000;color:#fff;font-family:${FONT};overflow:hidden}video{position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000}#logo{position:fixed;top:max(16px,env(safe-area-inset-top));inset-inline-start:16px;max-height:9vh;max-width:28vw;object-fit:contain;background:rgba(255,255,255,.92);border-radius:10px;padding:6px}#sound{position:fixed;bottom:max(20px,env(safe-area-inset-bottom));inset-inline-end:20px;min-height:48px;padding:0 20px;border:0;border-radius:999px;background:rgba(255,255,255,.92);color:#0b1216;font:600 16px ${FONT};cursor:pointer}#sound[hidden]{display:none}#empty{position:fixed;inset:0;display:grid;place-items:center;padding:24px;font-size:22px;line-height:1.5;text-align:center}#empty[hidden]{display:none}`;
  const script = `(function(){var list=${inlineJson(page.videos.map((v) => ({ u: v.url, p: v.poster ?? null })))};var v=document.getElementById("v"),b=document.getElementById("sound"),e=document.getElementById("empty"),i=-1,fails=0;function show(){e.hidden=list.length>0;v.hidden=list.length===0;b.hidden=list.length===0||!v.muted}function next(){if(!list.length){show();return}i=(i+1)%list.length;v.poster=list[i].p||"";v.src=list[i].u;var p=v.play();if(p&&p.catch)p.catch(function(){})}v.addEventListener("ended",function(){fails=0;next()});v.addEventListener("error",function(){fails++;if(fails>=Math.max(3,list.length)){setTimeout(refresh,60000);fails=0}else setTimeout(next,1500)});function sound(){v.muted=false;b.hidden=true;var p=v.play();if(p&&p.catch)p.catch(function(){});var d=document.documentElement;if(d.requestFullscreen&&!document.fullscreenElement){var f=d.requestFullscreen();if(f&&f.catch)f.catch(function(){})}}b.addEventListener("click",sound);v.addEventListener("click",sound);function refresh(){fetch(location.pathname+"?json=1",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"}).then(function(r){if(r.status===404||r.status===410){list=[];v.removeAttribute("src");v.load();show();e.textContent=${inlineJson(text.gone)};return null}return r.ok?r.json():null}).then(function(j){if(!j||!j.videos)return;var was=list.length;list=j.videos;show();if(!was&&list.length){i=-1;next()}}).catch(function(){})}setInterval(refresh,${TV_REFRESH_MS});try{if(navigator.wakeLock){var lock=function(){navigator.wakeLock.request("screen").catch(function(){})};lock();document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")lock()})}}catch(x){}show();next()})();`;
  const logo = page.clinic.logoUrl ? `<img id="logo" src="${esc(page.clinic.logoUrl)}" alt="${esc(page.clinic.name)}">` : "";
  return `${head(lang, title, css)}<body><video id="v" muted autoplay playsinline preload="auto"></video>${logo}<button id="sound" type="button" hidden>${esc(text.sound)}</button><p id="empty" hidden>${esc(text.empty)}</p><script>${script}</script></body></html>`;
}

/** The page a patient opens: the clinic's logo and name, the one video, and one line saying what it is. */
export function watchPage(page: SharedPage, text: SharePagesText["page"] = sharePagesText(page.clinic.language).page): string {
  const lang = pageLang(page.clinic.language);
  const video = page.videos[0];
  const title = video?.title || titled(text.tvTitle, page.clinic.name);
  const css = `body{margin:0;background:#f6f4ef;color:#12242b;font-family:${FONT}}main{max-width:480px;margin:0 auto;padding:24px 16px 40px}header{display:flex;align-items:center;gap:12px;margin:0 0 16px;min-height:48px}header img{max-height:48px;max-width:160px;object-fit:contain}header span{font-size:17px;font-weight:600;overflow-wrap:anywhere}video{display:block;width:100%;max-height:78vh;border-radius:14px;background:#000}h1{margin:16px 0 8px;font-size:20px;line-height:1.3;overflow-wrap:anywhere}p{margin:0;font-size:15px;line-height:1.5;color:#4a5a60}`;
  const logo = page.clinic.logoUrl ? `<img src="${esc(page.clinic.logoUrl)}" alt="">` : "";
  const name = page.clinic.name ? `<span dir="auto">${esc(page.clinic.name)}</span>` : "";
  const body = video
    ? `<video controls playsinline preload="metadata"${video.poster ? ` poster="${esc(video.poster)}"` : ""} src="${esc(video.url)}" aria-label="${esc(text.play)}"></video>${video.title ? `<h1 dir="auto">${esc(video.title)}</h1>` : ""}<p>${esc(titled(text.info, page.clinic.name))}</p>`
    : `<p>${esc(text.gone)}</p>`;
  return `${head(lang, title, css)}<body><main><header>${logo}${name}</header>${body}</main></body></html>`;
}
