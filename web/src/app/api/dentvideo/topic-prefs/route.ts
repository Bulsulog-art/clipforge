import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { topicPrefsGet, topicPrefsPut } from "@/lib/dentvid/handlers/requests";

// "Who chooses the topics?": the clinic's choice (GET) and a change to it (PUT { mode?, avoid? }).
// "auto" (default) lets DentVideo plan the week; "own" fills it with the clinic's own topics first;
// `avoid` is the short list of topics to leave out. The rules live in lib/dentvid/topic-prefs.ts.
export const dynamic = "force-dynamic";

export async function GET() {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return topicPrefsGet({ db, user });
}

export async function PUT(req: Request) {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return topicPrefsPut({ db, user }, req);
}
