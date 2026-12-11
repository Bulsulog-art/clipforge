import { dvAdmin } from "@/lib/dentvid/supabase";
import { lifecycleConfig } from "@/lib/dentvid/lifecycle";
import { handleRecipientLink, recipientPage, supabaseRecipientStore } from "@/lib/dentvid/extra-recipient";
import { unsubscribeSecret } from "@/lib/dentvid/unsubscribe-token";
import { clientIp, LIMITS } from "@/lib/rate-limit";
import { limitChecks } from "@/lib/rate-limit-server";
import { requestLocale } from "@/lib/dentvid/request-locale";

/**
 * The links in the emails to a clinic's second recipient (no login; signed token):
 * ?a=confirm and ?a=stop. GET shows a page with one button and changes nothing; POST (the button,
 * or a mail client's RFC 8058 one-click request on the stop link) confirms, or stops and deletes
 * the address. See lib/dentvid/extra-recipient.ts.
 */
export const dynamic = "force-dynamic";

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

async function respond(req: Request, method: "GET" | "POST") {
  const home = lifecycleConfig().base;
  const language = requestLocale(req.headers.get("cookie"), req.headers.get("accept-language"));
  const limit = await limitChecks([{ key: `rl:recipient-link:ip:${clientIp(req.headers)}`, rule: LIMITS.recipientLinkIp }]);
  if (!limit.ok) {
    return new Response(recipientPage({ language, state: "error", homeUrl: home }), {
      status: 429,
      headers: { ...HEADERS, "content-type": "text/html; charset=utf-8", "retry-after": String(limit.retryAfterSec) },
    });
  }
  const r = await handleRecipientLink(
    { method, url: req.url, accept: req.headers.get("accept"), language },
    {
      store: () => {
        const admin = dvAdmin();
        return supabaseRecipientStore(admin, () => admin);
      },
      secret: unsubscribeSecret(),
      homeUrl: home,
    },
  );
  return new Response(r.body, { status: r.status, headers: { ...HEADERS, "content-type": r.contentType } });
}

export const GET = (req: Request) => respond(req, "GET");
export const POST = (req: Request) => respond(req, "POST");
