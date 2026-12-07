import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { photosGet, photosPost } from "@/lib/dentvid/handlers/backgrounds";

// Background photos of one of the clinic's generated videos: "Show all photos" (GET) and the
// clinic's pick of 1–4 library photos, which re-renders the video (POST). Owner-only; the rules
// live in lib/dentvid/handlers/backgrounds.ts, which the in-app assistant's confirmed action
// calls too.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return photosGet({ db, user }, id);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  return photosPost({ db, user }, id, req);
}
