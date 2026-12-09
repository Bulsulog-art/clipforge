import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { rateLimited } from "@/lib/rate-limit-server";
import { adminClient } from "@/lib/dentvid/clinic-requests";
import { getSkipWeeks, setSkipWeek, supabaseSkipStore } from "@/lib/dentvid/skip-weeks";

// "Skip a week" (lib/dentvid/skip-weeks.ts): the signed-in clinic's own weeks only. The clinic is
// read from the session, never from the request, so one clinic cannot see or change another's.
const RULE = { limit: 40, windowSec: 3600 };

export async function GET() {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return getSkipWeeks({ db, user }, supabaseSkipStore(db, () => null));
}

export async function PUT(req: Request) {
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return NextResponse.json({ error: err.signIn }, { status: 401 });
  const limited = await rateLimited([{ key: `rl:skipweeks:user:${user.id}`, rule: RULE }], () => err.tooMany);
  if (limited) return limited;
  const admin = await adminClient();
  return setSkipWeek({ db, user }, supabaseSkipStore(db, () => admin), await req.json().catch(() => null));
}
