import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { adminClient } from "@/lib/dentvid/clinic-requests";
import { saveCaptionEdit, supabaseCaptionStore } from "@/lib/dentvid/caption-edits";

// The clinic's own Instagram / TikTok text for one of its videos (PUT { instagram?, short? }; null puts ours
// back). Owner-only; every edited text passes the same fixed ad-rule checks as ours before it is saved
// (lib/dentvid/caption-edit.ts). No model is called.
export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return NextResponse.json({ error: err.signIn }, { status: 401 });
  const limited = await rateLimited([{ key: `rl:caption:user:${user.id}`, rule: LIMITS.captionEditUser }], () => err.tooMany);
  if (limited) return limited;
  const admin = await adminClient();
  return saveCaptionEdit({ db, user }, supabaseCaptionStore(db, () => admin), id, await req.json().catch(() => null));
}
