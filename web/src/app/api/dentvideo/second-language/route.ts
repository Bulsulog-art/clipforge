import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { saveSecondLanguage } from "@/lib/dentvid/handlers/second-language";

// POST { language: "es" | null }: Practice's second language, the caller's own clinic only. Rules: lib/dentvid/handlers/second-language.ts.
export async function POST(req: Request) {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return saveSecondLanguage({ db, user }, req);
}
