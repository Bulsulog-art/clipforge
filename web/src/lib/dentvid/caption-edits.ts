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
  textHash,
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
 *   { instagram?: string | null, short?: string | null, was?: { instagram?: string, short?: string } }
 *
 * A string is the clinic's text for that field; null (or our text, sent back
 * unchanged) puts our text back; a field left out keeps what is stored.
 * `was` is textHash of the text the editor opened for that field: when the
 * text shown now differs (the video was remade, or another tab saved), the
 * save is refused (409 "stale") rather than written over a text the clinic
 * never saw.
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
const Hash = z.string().regex(/^[0-9a-f]{16}$/).optional();
export const CaptionBody = z.object({ instagram: Field, short: Field, was: z.object({ instagram: Hash, short: Hash }).strict().optional() }).strict();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CaptionItem = { id: string; clinic_id: string; copy: unknown };
export type CaptionClinic = { country?: string; language?: string; name?: string; city?: string };

export interface CaptionStore {
  /** The owner's own video; null when it is not theirs (or does not exist). */
  item(ownerId: string, itemId: string): Promise<CaptionItem | null>;
  clinic(ownerId: string): Promise<CaptionClinic | null>;
  /** The stored edit; null when there is none; "missing" before 0041. */
  edit(ownerId: string, itemId: string): Promise<CaptionEditRow | null | "missing">;
  /**
   * Writes ONLY the fields given (two tabs saving different fields never drop each other's edit), then
   * deletes the row if both of its fields are now null.
   */
  save(row: { item_id: string; clinic_id: string; owner_id: string; base: string } & Partial<CaptionEdit>): Promise<"ok" | "missing">;
}

/** Bigger than two full texts in any script (2 × 20,000 characters, up to 3 bytes each in UTF-8). */
export const CAPTION_BODY_MAX = 128 * 1024;

/**
 * The request body as JSON, or "tooLarge"; null when it is not JSON. The cap holds while the body
 * streams in (a client can lie about, or leave out, Content-Length): reading stops at the first chunk
 * past it, so a huge body is never held whole.
 */
export async function readCaptionBody(req: Request): Promise<unknown | "tooLarge"> {
  if (Number(req.headers.get("content-length") ?? "0") > CAPTION_BODY_MAX) return "tooLarge";
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > CAPTION_BODY_MAX) {
        await reader.cancel().catch(() => {});
        return "tooLarge";
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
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
  const base = captionBase(ours);
  const now = withCaptionEdit(ours, stored);
  // Typed against a text that is no longer the one shown: nothing is saved.
  for (const f of CAPTION_FIELDS) {
    const was = parsed.data.was?.[f];
    if (parsed.data[f] !== undefined && was && was !== textHash(now.texts[f])) return json({ error: t.stale, code: "stale", field: f }, 409);
  }
  const next: CaptionEdit = {
    instagram: now.edited.includes("instagram") ? now.texts.instagram : null,
    short: now.edited.includes("short") ? now.texts.short : null,
  };
  // What is written: the fields sent, and, when the stored row was written against an older version of our
  // text (the video was remade), the other field cleared too, so the old edit never comes back.
  const write: Partial<CaptionEdit> = {};
  if (stored && stored.base !== base) for (const f of CAPTION_FIELDS) write[f] = null;
  for (const f of CAPTION_FIELDS) {
    const sent = parsed.data[f];
    if (sent === undefined) continue;
    const text = sent === null ? "" : cleanCaption(sent);
    // Null, or our own text sent back, is "back to ours".
    if (sent === null || text === ours[f]) {
      next[f] = write[f] = null;
      continue;
    }
    const problems = captionEditProblems(sent, { field: f, country: clinic.country, language: clinic.language, original: ours[f], names: [clinic.name, clinic.city] });
    if (problems.length) {
      const p = problems[0];
      return json({ error: captionProblemText(t.problems, p), code: p.code, field: f, ...(p.phrase ? { phrase: p.phrase } : {}) }, 422);
    }
    next[f] = write[f] = text;
  }

  const saved = await store.save({ item_id: item.id, clinic_id: item.clinic_id, owner_id: actor.user.id, base, ...write });
  if (saved === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  const after = withCaptionEdit(ours, { ...next, base });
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
      // An upsert sets only the columns it is given, so the other field's edit is left as it is.
      const up = await a.from("dentvid_caption_edits").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "item_id" });
      if (up.error) {
        if (isMissing(up.error)) return "missing";
        throw new Error(`caption edit: ${up.error.message}`);
      }
      // Nothing edited any more: no row.
      const del = await a.from("dentvid_caption_edits").delete().eq("item_id", row.item_id).eq("owner_id", row.owner_id).is("instagram", null).is("short", null);
      if (del.error) throw new Error(`caption edit: ${del.error.message}`);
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
