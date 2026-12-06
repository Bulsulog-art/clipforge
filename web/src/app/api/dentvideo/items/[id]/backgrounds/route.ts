import { NextResponse } from "next/server";
import { z } from "zod";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { dentvidQueue } from "@/lib/queue";
import { noteEnqueueFailure } from "@/lib/dentvid/ops-server";
import { RESTYLE_JOB_OPTS } from "@/lib/dentvid/job-options";
import { browsePhotoIds, chosenPhotoIds, cleanPhotoIds, MAX_PHOTOS, withBackgrounds, type SuggestInput } from "@/lib/dentvid/backgrounds";
import { excludedPhotos } from "@/lib/dentvid/backgrounds/suggest";
import { photosFor } from "@/lib/dentvid/items";
import { restyleStatus } from "@/lib/dentvid/restyle";

// The clinic picks 1–4 library photos for one of its generated videos. They
// go into the stored plan, and the worker re-renders the video with them
// (dentvid job "restyle"); the card shows "updating…" until it is done.
// Owner-only: every read and write is scoped to the signed-in owner's row.
const Body = z.object({ backgrounds: z.array(z.string().max(40)).min(1).max(MAX_PHOTOS) });

// "Show all photos" for one of the clinic's generated videos: the library photos beyond the
// suggestions on its card, without the ones the known-mistake rules keep away from its topic
// (lib/dentvid/backgrounds browsePhotoIds). Read-only and owner-scoped: another clinic's video
// is not found. Nothing is made or spent here; applying a pick is the POST below.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return NextResponse.json({ error: err.signIn }, { status: 401 });
  const limited = await rateLimited([{ key: `rl:photos:user:${user.id}`, rule: LIMITS.photosListUser }], () => err.tooMany);
  if (limited) return limited;
  const { data: item } = await db
    .from("dentvid_items")
    .select("id, kind, plan, topic, suggested_backgrounds, restyle_status, restyle_requested_at")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  const shown = item ? photosFor(item as Parameters<typeof photosFor>[0]) : undefined;
  if (!item || !shown) return NextResponse.json({ error: err.invalidPhotos }, { status: 404 });
  return NextResponse.json({ photos: browsePhotoIds(photoInput(item), shown.suggested) });
}

/** A video as the photo rules read it: its plan, its topic's words and its service (as lib/dentvid/items photosFor). */
function photoInput(item: { plan: unknown; topic?: unknown }): SuggestInput {
  const topic = (item.topic ?? {}) as { title?: string; question?: string; hook?: string; service?: string };
  return { plan: item.plan as SuggestInput["plan"], topic: [topic.title, topic.question, topic.hook].filter(Boolean).join(" . "), service: topic.service };
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return NextResponse.json({ error: err.signIn }, { status: 401 });
  const limited = await rateLimited(
    [
      { key: `rl:restyle:user:${user.id}`, rule: LIMITS.restyleUser },
      { key: `rl:restyle:userday:${user.id}`, rule: LIMITS.restyleUserDay },
    ],
    () => err.tooMany,
  );
  if (limited) return limited;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  const ids = parsed.success ? cleanPhotoIds(parsed.data.backgrounds) : [];
  // Every id must be a library photo: an unknown one is a bad request, not silently dropped.
  if (!parsed.success || ids.length !== new Set(parsed.data.backgrounds).size) {
    return NextResponse.json({ error: err.invalidPhotos }, { status: 400 });
  }

  const { data: item } = await db
    .from("dentvid_items")
    .select("*")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!item || item.kind !== "generated" || !item.plan) return NextResponse.json({ error: err.invalidPhotos }, { status: 404 });
  // The same rule as the browse list above: a photo the known-mistake rules keep away from this video's topic
  // (KM-67/96/99) cannot be put behind it by hand either. A photo already in use stays allowed.
  const banned = excludedPhotos(photoInput(item as { plan: unknown; topic?: unknown }));
  const inUse = chosenPhotoIds(item.plan as { backgrounds?: unknown });
  if (ids.some((p) => banned.has(p) && !inUse.includes(p))) return NextResponse.json({ error: err.invalidPhotos }, { status: 400 });
  // A re-render still queued after RESTYLE_STALE_MS is treated as failed: the clinic may try again.
  if (restyleStatus(item.restyle_status, item.restyle_requested_at) === "queued") return NextResponse.json({ error: err.photosBusy }, { status: 409 });

  const { error } = await db
    .from("dentvid_items")
    .update({
      plan: withBackgrounds(item.plan as { backgrounds?: string[] }, ids),
      restyle_status: "queued",
      restyle_requested_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("owner_id", user.id);
  if (error) {
    console.error("dentvideo backgrounds save failed", error.message);
    return NextResponse.json({ error: err.saveFailed }, { status: 500 });
  }

  try {
    await dentvidQueue.add(
      "restyle",
      { itemId: id },
      // Ahead of the weekend batch: the clinic is looking at "updating…" (job-options.ts).
      { jobId: `restyle:${id}:${Date.now()}`, ...RESTYLE_JOB_OPTS },
    );
  } catch (e) {
    await noteEnqueueFailure("restyle", "restyle", e, typeof item.clinic_id === "string" ? item.clinic_id : null);
    // Not queued: say so on the card instead of "updating…" forever.
    await db.from("dentvid_items").update({ restyle_status: "failed" }).eq("id", id).eq("owner_id", user.id);
    return NextResponse.json({ error: err.couldNotStart }, { status: 503 });
  }
  return NextResponse.json({ ok: true, backgrounds: ids });
}
