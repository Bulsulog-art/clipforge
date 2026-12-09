import { dvAdmin } from "./supabase";
import { dvUrl } from "./host";
import { unsubscribeSecret } from "./unsubscribe-token";
import { requestLocale } from "./request-locale";
import { clientIp } from "@/lib/rate-limit";
import { limitChecks } from "@/lib/rate-limit-server";
import { resolveShare, SHARE_PAGE_HEADERS, shareMessagePage, tvPage, watchPage, type ShareKind } from "./share-links";

/** The public address of a share page: dentvideo.com/tv/<token> or /watch/<token>. */
export const shareUrl = (kind: ShareKind, token: string) => dvUrl(`/dentvideo/${kind === "playlist" ? "tv" : "watch"}/${token}`);
/** The server-only secret the signed links share (unsubscribe-token.ts). */
export const shareSecret = () => unsubscribeSecret();

/** Per address, not per person: nothing about a visitor is stored beyond the limiter's short-lived counter. */
const PAGE_RULE = { limit: 120, windowSec: 600 };

/**
 * GET of a share page (/tv/<token>, /watch/<token>): the HTML, or for the
 * waiting-room page with ?json=1 the fresh list of video addresses. An
 * unknown, malformed or turned-off link is one plain 404 that says nothing
 * about any clinic.
 */
export async function serveSharePage(req: Request, kind: ShareKind, token: string): Promise<Response> {
  const language = requestLocale(req.headers.get("cookie"), req.headers.get("accept-language"));
  const wantsJson = kind === "playlist" && new URL(req.url).searchParams.get("json") === "1";
  const jsonHeaders = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow, noarchive", "referrer-policy": "no-referrer" };
  const limit = await limitChecks([{ key: `rl:share:ip:${clientIp(req.headers)}`, rule: PAGE_RULE }]);
  if (!limit.ok) {
    const headers = { "retry-after": String(limit.retryAfterSec) };
    return wantsJson ? new Response(JSON.stringify({ error: "busy" }), { status: 429, headers: { ...jsonHeaders, ...headers } }) : new Response(shareMessagePage(language, "busy"), { status: 429, headers: { ...SHARE_PAGE_HEADERS, ...headers } });
  }
  let page: Awaited<ReturnType<typeof resolveShare>> = null;
  try {
    page = await resolveShare(dvAdmin() as never, kind, token, shareSecret());
  } catch (e) {
    console.error("dentvideo share page failed", (e as Error)?.message ?? String(e));
  }
  if (!page || page === "missing") {
    return wantsJson ? new Response(JSON.stringify({ error: "gone" }), { status: 404, headers: jsonHeaders }) : new Response(shareMessagePage(language, "gone"), { status: 404, headers: SHARE_PAGE_HEADERS });
  }
  if (wantsJson) return new Response(JSON.stringify({ videos: page.videos.map((v) => ({ u: v.url, p: v.poster ?? null })) }), { status: 200, headers: jsonHeaders });
  // A patient link whose video is no longer approved shows nothing of it.
  if (kind === "video" && !page.videos.length) return new Response(shareMessagePage(page.clinic.language ?? language, "gone"), { status: 404, headers: SHARE_PAGE_HEADERS });
  return new Response(kind === "playlist" ? tvPage(page) : watchPage(page), { status: 200, headers: SHARE_PAGE_HEADERS });
}
