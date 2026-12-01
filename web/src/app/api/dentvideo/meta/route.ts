import { NextResponse } from "next/server";
import { validMetaSignal } from "@/lib/dentvid/meta-ads";
import { buildMetaEvent, metaCapiConfig, sendMetaEvents } from "@/lib/dentvid/meta-capi";
import { META_TABLE } from "@/lib/dentvid/meta-server";
import { internalRequestReason } from "@/lib/dentvid/internal-request";
import { LIMITS, clientIp } from "@/lib/rate-limit";
import { limitChecks } from "@/lib/rate-limit-server";
import { dvUrl } from "@/lib/dentvid/host";

/**
 * Meta ad measurement (docs/ADS_TRACKING.md §9).
 *
 * POST: the server copy of a browser Lead (a logo preview was made), with the
 * browser's event id so Meta keeps one of the two. Only with a consent signal
 * (lib/dentvid/meta-client metaLead sends it after Accept only), only when the
 * Conversions API is configured, never for automated or internal requests.
 * No email at this step: Meta's own ids and the user agent only.
 *
 * DELETE: the visitor withdrew consent on the privacy page; if signed in, the
 * Meta ids stored with THEIR account (and only theirs) are deleted.
 *
 * Both always answer 204: the browser never waits on or learns anything from them.
 */
export const dynamic = "force-dynamic";

const NO_CONTENT = () => new NextResponse(null, { status: 204 });
const MAX_BYTES = 2048;
const PATH = /^\/[A-Za-z0-9/_-]{0,80}$/;

export async function POST(req: Request) {
  const config = metaCapiConfig();
  if (!config) return NO_CONTENT();
  const ip = clientIp(req.headers);
  const limited = await limitChecks([
    { key: `rl:meta:ip:${ip}`, rule: LIMITS.metaLeadIp },
    { key: "rl:meta:global", rule: LIMITS.metaLeadGlobal },
  ]);
  if (!limited.ok) return NO_CONTENT();
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BYTES) return NO_CONTENT();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return NO_CONTENT();
  }
  if (!body || typeof body !== "object" || body.event !== "Lead") return NO_CONTENT();
  const signal = validMetaSignal(body);
  if (!signal) return NO_CONTENT();
  // Bots, our own scripts (x-dv-internal, utm_source=internal) and automated browsers never reach Meta.
  if (internalRequestReason(req.headers, null)) return NO_CONTENT();
  const path = typeof body.path === "string" && PATH.test(body.path) ? body.path : "/";
  await sendMetaEvents(
    [
      buildMetaEvent({
        name: "Lead",
        eventId: signal.eventId,
        time: Date.now() / 1000,
        sourceUrl: dvUrl(path.startsWith("/dentvideo") ? path : `/dentvideo${path === "/" ? "" : path}`),
        fbc: signal.fbc,
        fbp: signal.fbp,
        userAgent: req.headers.get("user-agent"),
      }),
    ],
    { config },
  );
  return NO_CONTENT();
}

export async function DELETE() {
  try {
    const { dvSession } = await import("@/lib/dentvid/auth");
    const { user } = await dvSession();
    if (!user) return NO_CONTENT();
    const { dvAdmin } = await import("@/lib/dentvid/supabase");
    const { error } = await dvAdmin().from(META_TABLE).delete().eq("owner_id", user.id);
    if (error && !/does not exist|Could not find the table/i.test(error.message)) console.warn("[dentvideo meta] withdrawal: row not deleted", error.message);
  } catch (e) {
    console.warn("[dentvideo meta] withdrawal failed", (e as Error).message);
  }
  return NO_CONTENT();
}
