import { dvSession } from "@/lib/dentvid/auth";
import { lifecycleConfig } from "@/lib/dentvid/lifecycle";
import { calendarFor, supabaseCalendarStore } from "@/lib/dentvid/posting-ics";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

// The week's suggested posting times as a calendar file (GET ?week=YYYY-MM-DD), for the signed-in owner's
// own clinic only (lib/dentvid/posting-ics.ts). Reads; changes nothing.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { db, user } = await dvSession();
  if (!user) return new Response("sign in", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  const limited = await rateLimited([{ key: `rl:calendar:user:${user.id}`, rule: LIMITS.calendarUser }], () => "too many");
  if (limited) return limited;
  const r = await calendarFor(user.id, supabaseCalendarStore(db), new URL(req.url).searchParams.get("week"), { appUrl: `${lifecycleConfig().base}/app` });
  return new Response(r.body, { status: r.status, headers: r.headers });
}
