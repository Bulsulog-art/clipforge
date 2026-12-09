import { dvAdmin } from "@/lib/dentvid/supabase";
import { lifecycleConfig } from "@/lib/dentvid/lifecycle";
import { unsubscribePage } from "@/lib/dentvid/lifecycle-email";
import { handleAccountUnsubscribe, supabaseAccountNudgeStore } from "@/lib/dentvid/account-nudge";
import { unsubscribeSecret } from "@/lib/dentvid/unsubscribe-token";
import { clientIp, LIMITS } from "@/lib/rate-limit";
import { limitChecks } from "@/lib/rate-limit-server";
import { requestLocale } from "@/lib/dentvid/request-locale";

/**
 * Unsubscribe for an account that has no clinic yet (the link in its two reminders,
 * lib/dentvid/account-nudge.ts). No login: a signed token. GET shows the confirmation page and
 * changes nothing; POST (the page's button, or a mail client's RFC 8058 one-click request) opts out.
 */
export const dynamic = "force-dynamic";

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex" };

async function respond(req: Request, method: "GET" | "POST") {
  const home = lifecycleConfig().base;
  const language = requestLocale(req.headers.get("cookie"), req.headers.get("accept-language"));
  const limit = await limitChecks([{ key: `rl:unsub:ip:${clientIp(req.headers)}`, rule: LIMITS.unsubscribeIp }]);
  if (!limit.ok) {
    return new Response(unsubscribePage({ language, state: "error", homeUrl: home }), {
      status: 429,
      headers: { ...HEADERS, "content-type": "text/html; charset=utf-8", "retry-after": String(limit.retryAfterSec) },
    });
  }
  const r = await handleAccountUnsubscribe({ method, url: req.url, accept: req.headers.get("accept"), language }, { store: () => supabaseAccountNudgeStore(dvAdmin()), secret: unsubscribeSecret(), homeUrl: home });
  return new Response(r.body, { status: r.status, headers: { ...HEADERS, "content-type": r.contentType } });
}

export const GET = (req: Request) => respond(req, "GET");
export const POST = (req: Request) => respond(req, "POST");
