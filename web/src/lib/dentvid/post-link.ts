import { approveToken, verifyApproveToken, APPROVE_TTL_DAYS } from "./approve-link";
import { storedCues, toSrt } from "./subtitles";
import { byPostingTime, isMissingColumn, postTexts, slotLabel, weekSchedule, type PostTexts } from "./posting";
import { asLocale } from "./locale";
import { downloadBase, filePlaces } from "./download-name";
import type { Locale } from "@/content/dentvideo";
import { withCaptionEdit, type CaptionEditRow } from "./caption-edit";

/**
 * "Approve & share" for ONE video, straight from the Monday email, no login:
 * dentvideo.com/post?t=<approve token>&v=<item id>.
 *
 * The token is the week's one-tap approve token (approve-link.ts: HMAC with
 * its own purpose tag, clinic + week, expires after APPROVE_TTL_DAYS); `v`
 * picks one video inside that clinic and week and grants nothing beyond it.
 * Compared with the "approve all" link it already sits next to, it adds:
 *
 *   GET   the page shows that video (a signed URL valid for an hour) with
 *         its caption — only while it is a finished, unflagged ("ready")
 *         video of that clinic and week that is pending or approved. It
 *         changes nothing, so a mail scanner opening it approves nothing.
 *   POST  {action:"approve"}  approves that one video, on the person's tap
 *         (the page's "Approve, save video + copy caption" button) — the
 *         same rule as approve-link's POST: ready + pending only, never a
 *         flagged video, never a paused or cancelled clinic.
 *         {action:"posted", on} ticks an approved video as posted (0012).
 *         {action:"shared", method} counts a share or download the page
 *         just made: the clinic's video_shared event, recorded here on the
 *         server with the token's clinic (the page sends no anonymous
 *         browser event), at most once per video. A share of ours (the
 *         owner's or QA's flagged browser, a monitor, a bot) is kept as an
 *         internal event without the clinic: it never counts as the
 *         clinic's share and never uses up the video's one count.
 *
 * The page also names the week's next video still to post (nextToPost): once
 * this one is ticked as posted, "Post the next one" opens that video's page
 * under the same token, so a dentist who came from the email can post the
 * whole week without going back to the email or signing in.
 *
 * Nothing here publishes anything; the clinic posts the video itself.
 */

export function postLinkUrl(base: string, clinicId: string, week: string, itemId: string, secret: string, now = new Date()): string {
  return `${base.replace(/\/+$/, "")}/post?t=${encodeURIComponent(approveToken(clinicId, week, secret, now))}&v=${encodeURIComponent(itemId)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Signed video and poster URLs on the page: long enough to watch and share, short enough not to matter if forwarded. */
export const POST_PAGE_URL_TTL_S = 60 * 60;

export type PostItem = {
  /** 0025: the narration's timed cues; absent before it, or on a video made before subtitles existed. */
  subtitles?: unknown;
  id: string;
  title: string | null;
  kind: string;
  status: string;
  approval: string;
  week_of: string;
  video_path: string | null;
  thumb_path: string | null;
  copy: unknown;
  /** Absent on a database without 0012. */
  posted_at?: string | null;
  /** For the download name's number in the week (download-name.ts). */
  created_at?: string | null;
};

export interface PostLinkStore {
  clinic(id: string): Promise<{ plan: string; language: string | null; country?: string | null; /** For the download name. */ name?: string | null } | null>;
  /** The clinic's generated videos of that week, oldest first (for the posting schedule). */
  week(clinicId: string, week: string): Promise<PostItem[]>;
  /** Approves exactly this video if it is still ready + pending in that clinic and week; true when it changed. */
  approve(clinicId: string, week: string, id: string): Promise<boolean>;
  /** Ticks an approved video as posted (or not); "missing" before 0012. */
  posted(clinicId: string, week: string, id: string, on: boolean): Promise<"ok" | "none" | "missing">;
  signed(paths: string[], ttlS: number): Promise<Map<string, string>>;
  /** The clinic's own text for this video (0042), so the page copies what the clinic saved; null when none or not readable. */
  captionEdit?(clinicId: string, id: string): Promise<CaptionEditRow | null>;
}

export type PostView =
  | { state: "invalid"; locale: Locale }
  | { state: "nothing"; locale: Locale }
  | {
      state: "ready";
      locale: Locale;
      item: {
        id: string;
        title: string;
        videoUrl: string;
        thumbUrl?: string;
        approval: "pending" | "approved";
        posted: boolean;
        texts: PostTexts | null;
        slot?: string;
        /** The narration as an SRT file (stored cues, 0025), for the share kit. */
        srt?: string;
        /** The download name without its extension, as the app's library gives it (download-name.ts). */
        file?: string;
      };
      /** The week's next video still to post (nextToPost), for "Post the next one" once this one is ticked. */
      next?: { id: string; title: string };
    };

/**
 * The week's next video to post after `current`: a video the page would show
 * (shareable) that is not ticked as posted, in posting order (the week's
 * schedule, posting.ts), starting after `current` and wrapping round to the
 * week's first. null when this was the last one.
 */
export function nextToPost(items: PostItem[], current: string, week: string, place: { country?: string | null; locale: Locale }): { id: string; title: string } | null {
  const order = byPostingTime(weekSchedule(items, week, place)).map(([id]) => id);
  const at = order.indexOf(current);
  const after = at < 0 ? order : [...order.slice(at + 1), ...order.slice(0, at)];
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const id of after) {
    const i = byId.get(id);
    if (id !== current && shareable(i) && !i.posted_at) return { id: i.id, title: i.title ?? "" };
  }
  return null;
}

/** The share kit's subtitle file for a video, when it has stored cues. */
function subtitlesOf(item: PostItem): { srt?: string } {
  const cues = storedCues(item.subtitles);
  return cues.length ? { srt: toSrt(cues) } : {};
}

/** A video the page may show: finished without findings, generated, still pending or approved. */
function shareable(i: PostItem | undefined): i is PostItem & { video_path: string } {
  return !!i && i.kind === "generated" && i.status === "ready" && (i.approval === "pending" || i.approval === "approved") && !!i.video_path;
}

export async function loadPostView(t: string | null | undefined, v: string | null | undefined, deps: { store: PostLinkStore; secret: string | null; now?: Date; fallbackLocale?: Locale }): Promise<PostView> {
  const fallback = deps.fallbackLocale ?? "en";
  const tok = verifyApproveToken(t, deps.secret, deps.now ?? new Date());
  const id = (v ?? "").toLowerCase();
  if (!tok || !UUID.test(id)) return { state: "invalid", locale: fallback };
  const clinic = await deps.store.clinic(tok.clinicId);
  const locale = asLocale(clinic?.language ?? undefined) ?? fallback;
  if (!clinic || clinic.plan !== "active") return { state: "nothing", locale };
  const items = await deps.store.week(tok.clinicId, tok.week);
  const item = items.find((i) => i.id.toLowerCase() === id);
  if (!shareable(item)) return { state: "nothing", locale };
  const urls = await deps.store.signed([item.video_path, ...(item.thumb_path ? [item.thumb_path] : [])], POST_PAGE_URL_TTL_S);
  const videoUrl = urls.get(item.video_path);
  if (!videoUrl) return { state: "nothing", locale };
  const slot = weekSchedule(items, tok.week, { country: clinic.country, locale }).get(item.id);
  const next = nextToPost(items, item.id, tok.week, { country: clinic.country, locale });
  const ours = postTexts(item.copy as never);
  const edit = ours && deps.store.captionEdit ? await deps.store.captionEdit(tok.clinicId, item.id).catch(() => null) : null;
  return {
    state: "ready",
    locale,
    item: {
      id: item.id,
      title: item.title ?? "",
      videoUrl,
      thumbUrl: item.thumb_path ? urls.get(item.thumb_path) : undefined,
      approval: item.approval as "pending" | "approved",
      posted: !!item.posted_at,
      texts: ours ? withCaptionEdit(ours, edit).texts : null,
      ...subtitlesOf(item),
      // The week's generated videos, numbered as the library numbers them: the same file name from the email as from the app.
      file: downloadBase({ clinic: clinic.name, place: filePlaces(items).get(item.id), title: item.title, language: clinic.language, id: item.id }),
      // "Mon 7:00 PM" for an English clinic in the US, Canada, Australia or New Zealand; the slot's time already is the country's.
      slot: slot ? slotLabel(slot, locale, clinic.country) : undefined,
    },
    ...(next ? { next } : {}),
  };
}

export type PostAction = { t?: unknown; v?: unknown; action?: unknown; on?: unknown; method?: unknown; device?: unknown; internal?: unknown };

/** How the page handed the video over: the phone's share sheet, or a download (events.ts video_shared). */
export type ShareMethodProp = "share" | "download";
const SHARE_METHODS: readonly string[] = ["share", "download"] satisfies ShareMethodProp[];
const DEVICES: readonly string[] = ["mobile", "tablet", "desktop"];

/**
 * How long a video's "already counted" key lives. Each email with a week's
 * link mints a token valid APPROVE_TTL_DAYS from that send, and the ready
 * email can go out again for the same week (the admin's resend) while it is
 * still the newest. So the key outlives the token by four weeks, not a day:
 * a later link for the same video finds it counted.
 */
const SHARE_ONCE_EXTRA_DAYS = 28;
export const SHARE_ONCE_TTL_S = (APPROVE_TTL_DAYS + SHARE_ONCE_EXTRA_DAYS) * 86_400;
export const shareOnceKey = (itemId: string) => `dv:shared:${itemId.toLowerCase()}`;

/**
 * Counting a share: `claim` takes the video's once-only key (Redis SET NX,
 * shareOnceKey), `record` stores the video_shared event and says whether it
 * was stored, `release` frees the key again when it was not, so a later tap
 * can still count. An internal share is recorded with no clinic and
 * `internal: true`, and takes no key.
 */
export type ShareCounter = {
  claim(itemId: string): Promise<boolean>;
  release(itemId: string): Promise<void>;
  record(e: { clinicId: string | null; method: ShareMethodProp; locale: Locale; device?: string; internal: boolean }): Promise<boolean>;
};

export type PostActionResult = { status: number; body: { ok: boolean; stored?: boolean; error?: string } };

export async function handlePostAction(
  body: PostAction,
  deps: {
    store: PostLinkStore;
    secret: string | null;
    now?: Date;
    onApproved?: (clinicId: string) => void;
    shares?: ShareCounter;
    /** The request is ours or a machine's (internal-request.ts: a bot, or our scripts' marker). */
    internal?: boolean;
  },
): Promise<PostActionResult> {
  const tok = verifyApproveToken(typeof body.t === "string" ? body.t : null, deps.secret, deps.now ?? new Date());
  const id = typeof body.v === "string" ? body.v.toLowerCase() : "";
  if (!tok || !UUID.test(id)) return { status: 400, body: { ok: false, error: "invalid" } };
  if (body.action !== "approve" && body.action !== "posted" && body.action !== "shared") return { status: 400, body: { ok: false, error: "action" } };
  if (body.action === "shared" && !(typeof body.method === "string" && SHARE_METHODS.includes(body.method))) return { status: 400, body: { ok: false, error: "method" } };
  const clinic = await deps.store.clinic(tok.clinicId);
  if (!clinic || clinic.plan !== "active") return { status: 409, body: { ok: false, error: "inactive" } };
  if (body.action === "shared") {
    const items = await deps.store.week(tok.clinicId, tok.week);
    const item = items.find((i) => i.id.toLowerCase() === id);
    // The same rule as the page itself: only a video it would show could have been shared from it.
    if (!shareable(item)) return { status: 409, body: { ok: false, error: "not shareable" } };
    const device = typeof body.device === "string" && DEVICES.includes(body.device) ? body.device : undefined;
    const locale = asLocale(clinic.language ?? undefined) ?? "en";
    // Ours: the request says so (a bot, our scripts), or the page does (a browser flagged dv-internal=1).
    // A measurement label only: all anyone gets by sending it is that their own share is not counted.
    const internal = deps.internal === true || body.internal === true;
    const stored = await countShare(deps.shares, item.id, { clinicId: tok.clinicId, method: body.method as ShareMethodProp, locale, device, internal });
    return { status: 200, body: { ok: true, stored } };
  }
  if (body.action === "approve") {
    const items = await deps.store.week(tok.clinicId, tok.week);
    const item = items.find((i) => i.id.toLowerCase() === id);
    if (!shareable(item)) return { status: 409, body: { ok: false, error: "not shareable" } };
    if (item.approval === "approved") return { status: 200, body: { ok: true } };
    const changed = await deps.store.approve(tok.clinicId, tok.week, item.id);
    if (changed) deps.onApproved?.(tok.clinicId);
    return changed ? { status: 200, body: { ok: true } } : { status: 409, body: { ok: false, error: "not pending" } };
  }
  const r = await deps.store.posted(tok.clinicId, tok.week, id, body.on !== false);
  if (r === "none") return { status: 409, body: { ok: false, error: "not approved" } };
  return { status: 200, body: { ok: true, stored: r === "ok" } };
}

/**
 * The clinic's video_shared event for this video, unless it was counted
 * already. True when this call stored it as the clinic's share.
 *
 * An internal share (the owner checking a clinic's link from a flagged
 * browser, a monitor, a bot) is kept as a measurement, tagged internal and
 * without the clinic, so it neither stops that clinic's Thursday reminder
 * nor takes the video's one count from the dentist's own share later.
 */
async function countShare(shares: ShareCounter | undefined, itemId: string, e: Parameters<ShareCounter["record"]>[0]): Promise<boolean> {
  if (!shares) return false;
  if (e.internal) {
    await shares.record({ ...e, clinicId: null }).catch(() => false);
    return false;
  }
  if (!(await shares.claim(itemId).catch(() => true))) return false;
  const stored = await shares.record(e).catch(() => false);
  if (!stored) await shares.release(itemId).catch(() => {});
  return stored;
}

export { APPROVE_TTL_DAYS };

/* ------------------------------------------------------------------ store */

type Db = import("@supabase/supabase-js").SupabaseClient;

export function supabasePostLinkStore(db: Db, bucket: string): PostLinkStore {
  return {
    async clinic(id) {
      const { data } = await db.from("dentvid_clinics").select("plan, profile").eq("id", id).maybeSingle();
      if (!data) return null;
      const profile = (data.profile ?? {}) as { language?: string; country?: string; name?: string };
      return { plan: String(data.plan), language: profile.language ?? null, country: profile.country ?? null, name: typeof profile.name === "string" ? profile.name : null };
    },
    async week(clinicId, week) {
      // "*": posted_at (0012) may not exist yet.
      const { data, error } = await db
        .from("dentvid_items")
        .select("*")
        .eq("clinic_id", clinicId)
        .eq("week_of", week)
        .eq("kind", "generated")
        .order("created_at", { ascending: true })
        .limit(30);
      if (error) throw new Error(error.message);
      return (data ?? []) as PostItem[];
    },
    async approve(clinicId, week, id) {
      const { data, error } = await db
        .from("dentvid_items")
        .update({ approval: "approved", updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("clinic_id", clinicId)
        .eq("week_of", week)
        .eq("kind", "generated")
        .eq("status", "ready")
        .eq("approval", "pending")
        .select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length > 0;
    },
    async posted(clinicId, week, id, on) {
      const { data, error } = await db
        .from("dentvid_items")
        .update({ posted_at: on ? new Date().toISOString() : null })
        .eq("id", id)
        .eq("clinic_id", clinicId)
        .eq("week_of", week)
        .eq("approval", "approved")
        .select("id");
      if (error) {
        if (isMissingColumn(error, "posted_at")) return "missing";
        throw new Error(error.message);
      }
      return (data ?? []).length > 0 ? "ok" : "none";
    },
    async captionEdit(clinicId, id) {
      const { data, error } = await db.from("dentvid_caption_edits").select("instagram, short, base").eq("item_id", id).eq("clinic_id", clinicId).maybeSingle();
      return error ? null : ((data as CaptionEditRow | null) ?? null);
    },
    async signed(paths, ttlS) {
      const out = new Map<string, string>();
      if (!paths.length) return out;
      const { data } = await db.storage.from(bucket).createSignedUrls(paths, ttlS);
      for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
      return out;
    },
  };
}
