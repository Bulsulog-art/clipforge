import { NextResponse } from "next/server";
import { validMetaSignal } from "@/lib/dentvid/meta-ads";
import { buildMetaEvent, metaCapiConfig, sendMetaEvents } from "@/lib/dentvid/meta-capi";
import { applyMetaWithdrawal } from "@/lib/dentvid/meta-server";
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
 * DELETE: a withdrawal made in this browser (on the privacy page, or earlier
 * while signed out: lib/dentvid/meta-client syncMetaWithdrawal) reaches the
 * SIGNED-IN caller's account, and only theirs: its consent row is deleted and
 * the withdrawal is recorded on it (meta-server applyMetaWithdrawal), so no
 * Meta event is sent for it again. 204 done; 401 signed out (the browser keeps
 * the withdrawal for the next sign-in); 503 not done (it tries again).
 *
 * POST always answers 204: the browser never waits on or learns anything from it.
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
    if (!user) return NextResponse.json({ error: "unauthorised" }, { status: 401, headers: { "cache-control": "no-store" } });
    const { dvAdmin } = await import("@/lib/dentvid/supabase");
    // The session's own id: nothing in the request can name another account.
    if ((await applyMetaWithdrawal(dvAdmin(), user.id)) === "applied") return NO_CONTENT();
  } catch (e) {
    console.warn("[dentvideo meta] withdrawal failed", (e as Error).message);
  }
  return NextResponse.json({ error: "failed" }, { status: 503, headers: { "cache-control": "no-store" } });
}
