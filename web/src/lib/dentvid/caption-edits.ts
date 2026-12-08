import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { captionEditText } from "@/content/dentvideo-caption-edit";
import { asLocale } from "./locale";
import { isMissing, type DvActor } from "./clinic-requests";
import { postTexts, type PostTexts } from "./posting";
import {
  CAPTION_FIELDS,
  captionBase,
  captionEditProblems,
  captionProblemText,
  cleanCaption,
  withCaptionEdit,
  type CaptionEdit,
  type CaptionEditRow,
  type CaptionField,
} from "./caption-edit";

/**
 * PUT /api/dentvideo/items/[id]/caption: the clinic's own Instagram and / or
 * TikTok / Shorts text for one of its videos (lib/dentvid/caption-edit.ts).
 *
 *   { instagram?: string | null, short?: string | null }
 *
 * A string is the clinic's text for that field; null (or our text, sent back
 * unchanged) puts our text back; a field left out keeps what is stored.
 *
 * Owner-scoped like every clinic request: the video is read through the
 * owner's own client (RLS, and owner_id = the session's user), so another
 * clinic's video is "not found"; owner_id and clinic_id are taken from that
 * row, never from the body. Each edited text must pass captionEditProblems
 * for the clinic's country; one that does not is refused (422) with one
 * sentence in the clinic's language naming the phrase, and nothing is saved.
 * Writes go through the service role (0041 has no write policy). Before 0041
 * is applied the answer is 503 "not available yet". No model is called.
 */

const Field = z.union([z.string().max(20_000), z.null()]).optional();
export const CaptionBody = z.object({ instagram: Field, short: Field }).strict();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CaptionItem = { id: string; clinic_id: string; copy: unknown };
export type CaptionClinic = { country?: string; language?: string; name?: string; city?: string };

export interface CaptionStore {
  /** The owner's own video; null when it is not theirs (or does not exist). */
  item(ownerId: string, itemId: string): Promise<CaptionItem | null>;
  clinic(ownerId: string): Promise<CaptionClinic | null>;
  /** The stored edit; null when there is none; "missing" before 0041. */
  edit(ownerId: string, itemId: string): Promise<CaptionEditRow | null | "missing">;
  /** Writes the row (both fields as given), or deletes it when both are null. */
  save(row: { item_id: string; clinic_id: string; owner_id: string; base: string } & CaptionEdit): Promise<"ok" | "missing">;
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function saveCaptionEdit(actor: DvActor, store: CaptionStore, itemId: string, body: unknown, opts: { locale?: string } = {}): Promise<NextResponse> {
  const clinic = await store.clinic(actor.user.id);
  const t = captionEditText(asLocale(opts.locale ?? clinic?.language) ?? "en");
  if (!UUID.test(itemId)) return json({ error: t.failed, code: "not_found" }, 404);
  const parsed = CaptionBody.safeParse(body);
  if (!parsed.success || (parsed.data.instagram === undefined && parsed.data.short === undefined)) return json({ error: t.failed, code: "bad_request" }, 400);
  const item = await store.item(actor.user.id, itemId);
  if (!item || !clinic) return json({ error: t.failed, code: "not_found" }, 404);
  const ours = postTexts(item.copy as never);
  // A video without a caption has nothing to edit.
  if (!ours) return json({ error: t.failed, code: "no_text" }, 409);

  const stored = await store.edit(actor.user.id, itemId);
  if (stored === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  const now = withCaptionEdit(ours, stored);
  const next: CaptionEdit = {
    instagram: now.edited.includes("instagram") ? now.texts.instagram : null,
    short: now.edited.includes("short") ? now.texts.short : null,
  };
  for (const f of CAPTION_FIELDS) {
    const sent = parsed.data[f];
    if (sent === undefined) continue;
    const text = sent === null ? "" : cleanCaption(sent);
    // Null, or our own text sent back, is "back to ours".
    if (sent === null || text === ours[f]) {
      next[f] = null;
      continue;
    }
    const problems = captionEditProblems(sent, { field: f, country: clinic.country, original: ours[f], names: [clinic.name, clinic.city] });
    if (problems.length) {
      const p = problems[0];
      return json({ error: captionProblemText(t.problems, p), code: p.code, field: f, ...(p.phrase ? { phrase: p.phrase } : {}) }, 422);
    }
    next[f] = text;
  }

  const saved = await store.save({ item_id: item.id, clinic_id: item.clinic_id, owner_id: actor.user.id, base: captionBase(ours), ...next });
  if (saved === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  const after = withCaptionEdit(ours, { ...next, base: captionBase(ours) });
  const reset = CAPTION_FIELDS.every((f) => parsed.data[f] === undefined || next[f] === null);
  return json({ ok: true, texts: after.texts, edited: after.edited, message: reset ? t.resetDone : t.saved });
}

/* -------------------------------------------------------------- Liman (Supabase) */

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`). */
export function supabaseCaptionStore(db: SupabaseClient, admin: () => SupabaseClient | null): CaptionStore {
  return {
    async item(ownerId, itemId) {
      const { data, error } = await db.from("dentvid_items").select("id, clinic_id, copy").eq("id", itemId).eq("owner_id", ownerId).maybeSingle();
      if (error) throw new Error(`caption edit: ${error.message}`);
      return (data as CaptionItem | null) ?? null;
    },
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("profile").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const p = (data.profile ?? {}) as Record<string, unknown>;
      return { country: str(p.country, 8), language: str(p.language, 8), name: str(p.name, 120), city: str(p.city, 120) };
    },
    async edit(ownerId, itemId) {
      const { data, error } = await db.from("dentvid_caption_edits").select("instagram, short, base").eq("item_id", itemId).eq("owner_id", ownerId).maybeSingle();
      if (error) {
        if (isMissing(error)) return "missing";
        // Never "no edit yet": a save after a failed read could drop the other field's edit.
        throw new Error(`caption edit: ${error.message}`);
      }
      return (data as CaptionEditRow | null) ?? null;
    },
    async save(row) {
      const a = admin();
      if (!a) throw new Error("DentVideo backend is not configured");
      const q =
        row.instagram === null && row.short === null
          ? a.from("dentvid_caption_edits").delete().eq("item_id", row.item_id).eq("owner_id", row.owner_id)
          : a.from("dentvid_caption_edits").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "item_id" });
      const { error } = await q;
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`caption edit: ${error.message}`);
      }
      return "ok";
    },
  };
}

/**
 * The library's view: each video's edit, by video id, for the ids given (the owner's own rows, RLS).
 * null when 0041 is not applied or the read failed: the library then shows our texts with no "Edit text".
 */
export async function loadCaptionEdits(db: SupabaseClient, ownerId: string, itemIds: string[]): Promise<Map<string, CaptionEditRow> | null> {
  const out = new Map<string, CaptionEditRow>();
  if (!itemIds.length) return out;
  try {
    for (let i = 0; i < itemIds.length; i += 100) {
      const { data, error } = await db.from("dentvid_caption_edits").select("item_id, instagram, short, base").eq("owner_id", ownerId).in("item_id", itemIds.slice(i, i + 100));
      if (error) return null;
      for (const r of (data ?? []) as (CaptionEditRow & { item_id: string })[]) out.set(r.item_id, r);
    }
    return out;
  } catch {
    return null;
  }
}

/** Our texts for a stored row's copy with the clinic's edit over them (the share page, the library). */
export function effectivePost(copy: unknown, row: CaptionEditRow | null | undefined): { texts: PostTexts; edited: CaptionField[] } | null {
  const ours = postTexts(copy as never);
  return ours ? withCaptionEdit(ours, row) : null;
}
