import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { adminClient } from "@/lib/dentvid/clinic-requests";
import { removeResults, saveResults, supabaseResultsStore } from "@/lib/dentvid/post-results";

// The numbers a clinic types in for one of its posted videos (PUT { views, mentions? }; DELETE clears them).
// Owner-only; nothing is read from a social account (lib/dentvid/post-results.ts).
export const dynamic = "force-dynamic";

async function guard() {
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return { stop: NextResponse.json({ error: err.signIn }, { status: 401 }) } as const;
  const limited = await rateLimited([{ key: `rl:results:user:${user.id}`, rule: LIMITS.postResultsUser }], () => err.tooMany);
  if (limited) return { stop: limited } as const;
  const admin = await adminClient();
  return { actor: { db, user }, store: supabaseResultsStore(db, () => admin) } as const;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard();
  if ("stop" in g) return g.stop;
  // Two small numbers: a body past 1 KB is not one.
  if (Number(req.headers.get("content-length") ?? "0") > 1024) return NextResponse.json({ code: "too_large" }, { status: 413 });
  return saveResults(g.actor, g.store, id, await req.json().catch(() => null));
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard();
  if ("stop" in g) return g.stop;
  return removeResults(g.actor, g.store, id);
}
