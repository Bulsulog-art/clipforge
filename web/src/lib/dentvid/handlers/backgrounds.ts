import { NextResponse } from "next/server";
import { z } from "zod";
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
import type { DvActor } from "@/lib/dentvid/clinic-requests";

/**
 * Background photos of one generated video, as the web route (cookie session) and the in-app
 * assistant's confirmed action both serve them: the clinic picks 1–4 library photos, they go into
 * the stored plan, and the worker re-renders the video with them (dentvid job "restyle"); the card
 * shows "updating…" until it is done.
 *
 * Owner-only: every read and write is scoped to the signed-in owner's row (owner_id = the
 * session's user), so another clinic's video is not found.
 */
const Body = z.object({ backgrounds: z.array(z.string().max(40)).min(1).max(MAX_PHOTOS) });

/** A video as the photo rules read it: its plan, its topic's words and its service (as lib/dentvid/items photosFor). */
function photoInput(item: { plan: unknown; topic?: unknown }): SuggestInput {
  const topic = (item.topic ?? {}) as { title?: string; question?: string; hook?: string; service?: string };
  return { plan: item.plan as SuggestInput["plan"], topic: [topic.title, topic.question, topic.hook].filter(Boolean).join(" . "), service: topic.service };
}

export type VideoPhotos = {
  /** Behind the video's text now. */
  chosen: string[];
  /** The strip on its card (the photos in use first). */
  suggested: string[];
  /** "Show all photos": the rest of the library, without the ones the known-mistake rules keep away from its topic. */
  more: string[];
  /** Photos the known-mistake rules keep away from this video's topic and that are not in use: the POST below refuses them. */
  keptAway: string[];
  /** A re-render with new photos is waiting or failed. */
  status?: string;
};

/** The photos one of the owner's own generated videos may carry; null when it is not theirs or not a video we made. */
export async function videoPhotos(actor: DvActor, id: string): Promise<VideoPhotos | null> {
  const { data: item } = await actor.db
    .from("dentvid_items")
    .select("id, kind, plan, topic, suggested_backgrounds, restyle_status, restyle_requested_at")
    .eq("id", id)
    .eq("owner_id", actor.user.id)
    .maybeSingle();
  const shown = item ? photosFor(item as Parameters<typeof photosFor>[0]) : undefined;
  if (!item || !shown) return null;
  const keptAway = [...excludedPhotos(photoInput(item))].filter((p) => !shown.chosen.includes(p));
  return { chosen: shown.chosen, suggested: shown.suggested, more: browsePhotoIds(photoInput(item), shown.suggested), keptAway, ...(shown.status ? { status: shown.status } : {}) };
}

/**
 * GET "Show all photos": the library photos beyond the suggestions on the video's card
 * (lib/dentvid/backgrounds browsePhotoIds). Read-only; nothing is made or spent here.
 */
export async function photosGet(actor: DvActor, id: string): Promise<NextResponse> {
  const err = await dvErrors();
  const limited = await rateLimited([{ key: `rl:photos:user:${actor.user.id}`, rule: LIMITS.photosListUser }], () => err.tooMany);
  if (limited) return limited;
  const photos = await videoPhotos(actor, id);
  if (!photos) return NextResponse.json({ error: err.invalidPhotos }, { status: 404 });
  return NextResponse.json({ photos: photos.more });
}

/** POST { backgrounds }: put these photos behind the video and queue its re-render. */
export async function photosPost(actor: DvActor, id: string, req: Request): Promise<NextResponse> {
  const { db, user } = actor;
  const err = await dvErrors();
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

  const { data: item } = await db.from("dentvid_items").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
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
