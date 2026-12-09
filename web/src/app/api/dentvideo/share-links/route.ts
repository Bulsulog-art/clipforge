import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { rateLimited } from "@/lib/rate-limit-server";
import { adminClient } from "@/lib/dentvid/clinic-requests";
import { createShareLink, getShareLink, revokeShareLink, supabaseShareStore, type ShareDeps } from "@/lib/dentvid/share-links";
import { shareSecret, shareUrl } from "@/lib/dentvid/share-links-server";

// The clinic's own share links (lib/dentvid/share-links.ts): the waiting-room page and a patient
// link per approved video. The clinic and the owner come from the session, never from the request,
// so one clinic can neither read, make nor turn off another's link, nor link another's video.
const RULE = { limit: 60, windowSec: 3600 };

async function actorAndDeps(write: boolean) {
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return { stop: NextResponse.json({ error: err.signIn }, { status: 401 }) };
  if (write) {
    const limited = await rateLimited([{ key: `rl:sharelinks:user:${user.id}`, rule: RULE }], () => err.tooMany);
    if (limited) return { stop: limited };
  }
  const admin = write ? await adminClient() : null;
  const deps: ShareDeps = { store: supabaseShareStore(db, () => admin), secret: shareSecret(), url: shareUrl };
  return { actor: { db, user }, deps };
}

export async function GET(req: Request) {
  const c = await actorAndDeps(false);
  if ("stop" in c) return c.stop!;
  const q = new URL(req.url).searchParams;
  return getShareLink(c.actor, c.deps, { kind: q.get("kind"), itemId: q.get("itemId") ?? undefined });
}

export async function POST(req: Request) {
  const c = await actorAndDeps(true);
  if ("stop" in c) return c.stop!;
  return createShareLink(c.actor, c.deps, await req.json().catch(() => null));
}

export async function DELETE(req: Request) {
  const c = await actorAndDeps(true);
  if ("stop" in c) return c.stop!;
  return revokeShareLink(c.actor, c.deps, await req.json().catch(() => null));
}
