import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { retentionText } from "@/content/dentvideo-retention";
import { isMissing, type DvActor } from "./clinic-requests";
import { isMissingColumn } from "./posting";

/**
 * The numbers a clinic types in for a posted video (migration 0043, table
 * dentvid_post_results): views, and optionally how many patients mentioned
 * it. The only sign DentVideo had that a video did anything was a tick
 * ("posted"); a clinic that wants to see more can now keep its own numbers
 * next to the video and get them added up in its monthly summary.
 *
 * What this is not: DentVideo does not read any social account, does not
 * estimate, and does not compare a clinic with others. A number is exactly
 * what the clinic typed.
 *
 *   PUT    /api/dentvideo/items/[id]/results  { views, mentions? }
 *   DELETE /api/dentvideo/items/[id]/results
 *
 * Owner-scoped like every clinic request: the video is read through the
 * owner's own client (RLS, and owner_id = the session's user), so another
 * clinic's video is "not found"; owner_id and clinic_id are taken from that
 * row, never from the body. Only a video ticked as posted takes results.
 * Writes go through the service role (0043 has no write policy). Before 0043
 * is applied the answer is 503 "not available yet".
 */

export type PostResults = { views: number; mentions: number | null };

export const VIEWS_MAX = 1_000_000_000;
export const MENTIONS_MAX = 100_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A whole number from 0 to `max`, as a number or as digits typed into a field; null when it is anything else. */
export function wholeNumber(raw: unknown, max: number): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\d{1,10}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : null;
}

/** The body of a save: views is required; mentions may be left out, null or empty (none). */
export function checkResults(body: unknown): PostResults | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => k !== "views" && k !== "mentions")) return null;
  const views = wholeNumber(b.views, VIEWS_MAX);
  if (views === null) return null;
  const none = b.mentions === undefined || b.mentions === null || (typeof b.mentions === "string" && b.mentions.trim() === "");
  const mentions = none ? null : wholeNumber(b.mentions, MENTIONS_MAX);
  if (!none && mentions === null) return null;
  return { views, mentions };
}

/** A stored row as the app reads it; null for anything that is not a result. */
export function readResults(row: { views?: unknown; mentions?: unknown } | null | undefined): PostResults | null {
  const views = wholeNumber(row?.views, VIEWS_MAX);
  if (views === null) return null;
  return { views, mentions: row?.mentions === null || row?.mentions === undefined ? null : wholeNumber(row.mentions, MENTIONS_MAX) };
}

export type ResultsItem = { id: string; clinic_id: string; /** undefined: this database stores no ticks (before 0012). */ posted_at?: string | null };

export interface ResultsStore {
  /** The owner's own video; null when it is not theirs (or does not exist). */
  item(ownerId: string, itemId: string): Promise<ResultsItem | null>;
  /** The owner's clinic's language, for the answer's words. */
  language(ownerId: string): Promise<string | undefined>;
  save(row: { item_id: string; clinic_id: string; owner_id: string } & PostResults): Promise<"ok" | "missing">;
  remove(ownerId: string, itemId: string): Promise<"ok" | "missing">;
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function saveResults(actor: DvActor, store: ResultsStore, itemId: string, body: unknown, opts: { locale?: string } = {}): Promise<NextResponse> {
  const t = retentionText(opts.locale ?? (await store.language(actor.user.id))).results;
  if (!UUID.test(itemId)) return json({ error: t.failed, code: "not_found" }, 404);
  const results = checkResults(body);
  if (!results) return json({ error: t.invalid, code: "invalid" }, 400);
  const item = await store.item(actor.user.id, itemId);
  if (!item) return json({ error: t.failed, code: "not_found" }, 404);
  // A number for a video that never went out would be a number about nothing.
  if (item.posted_at === null) return json({ error: t.notPosted, code: "not_posted" }, 409);
  const saved = await store.save({ item_id: item.id, clinic_id: item.clinic_id, owner_id: actor.user.id, ...results });
  if (saved === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  return json({ ok: true, results, message: t.saved });
}

export async function removeResults(actor: DvActor, store: ResultsStore, itemId: string, opts: { locale?: string } = {}): Promise<NextResponse> {
  const t = retentionText(opts.locale ?? (await store.language(actor.user.id))).results;
  if (!UUID.test(itemId)) return json({ error: t.failed, code: "not_found" }, 404);
  const item = await store.item(actor.user.id, itemId);
  if (!item) return json({ error: t.failed, code: "not_found" }, 404);
  const removed = await store.remove(actor.user.id, item.id);
  if (removed === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  return json({ ok: true, results: null, message: t.removed });
}

/* -------------------------------------------------------------- Liman (Supabase) */

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`). */
export function supabaseResultsStore(db: SupabaseClient, admin: () => SupabaseClient | null): ResultsStore {
  return {
    async item(ownerId, itemId) {
      const read = (cols: string) => db.from("dentvid_items").select(cols).eq("id", itemId).eq("owner_id", ownerId).maybeSingle();
      let res = await read("id, clinic_id, posted_at");
      if (res.error && isMissingColumn(res.error, "posted_at")) res = await read("id, clinic_id");
      if (res.error) throw new Error(`post results: ${res.error.message}`);
      return (res.data as unknown as ResultsItem | null) ?? null;
    },
    async language(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("profile").eq("owner_id", ownerId).maybeSingle();
      const l = ((data?.profile ?? {}) as { language?: unknown }).language;
      return typeof l === "string" ? l : undefined;
    },
    async save(row) {
      const a = admin();
      if (!a) throw new Error("DentVideo backend is not configured");
      const { error } = await a.from("dentvid_post_results").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "item_id" });
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`post results: ${error.message}`);
      }
      return "ok";
    },
    async remove(ownerId, itemId) {
      const a = admin();
      if (!a) throw new Error("DentVideo backend is not configured");
      const { error } = await a.from("dentvid_post_results").delete().eq("item_id", itemId).eq("owner_id", ownerId);
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`post results: ${error.message}`);
      }
      return "ok";
    },
  };
}

/**
 * The library's view: each video's results by video id, for the ids given (the owner's own rows, RLS).
 * null when 0043 is not applied or the read failed: the library then offers no "Add results".
 */
export async function loadPostResults(db: SupabaseClient, ownerId: string, itemIds: string[]): Promise<Map<string, PostResults> | null> {
  const out = new Map<string, PostResults>();
  try {
    // One small read even with no ids: it says whether the table is there.
    const ids = itemIds.length ? itemIds : ["00000000-0000-0000-0000-000000000000"];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await db.from("dentvid_post_results").select("item_id, views, mentions").eq("owner_id", ownerId).in("item_id", ids.slice(i, i + 100));
      if (error) return null;
      for (const r of (data ?? []) as { item_id: string; views?: unknown; mentions?: unknown }[]) {
        const res = readResults(r);
        if (res) out.set(r.item_id, res);
      }
    }
    return out;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------- the monthly summary */

/** A month's typed-in results, added up. `top` only when at least two videos have views to compare. */
export type MonthResults = { videos: number; views: number; mentions: number | null; top: { title: string; views: number } | null };

/** Adds up the results of the month's videos. Pure. */
export function sumResults(rows: { title: string; results: PostResults }[]): MonthResults {
  const views = rows.reduce((n, r) => n + r.results.views, 0);
  const withMentions = rows.filter((r) => r.results.mentions !== null);
  const best = [...rows].sort((a, b) => b.results.views - a.results.views)[0];
  // "Most viewed" needs something to be most of: two videos, and a real lead over the second.
  const second = [...rows].sort((a, b) => b.results.views - a.results.views)[1];
  const top = rows.length >= 2 && best && second && best.results.views > second.results.views ? { title: best.title, views: best.results.views } : null;
  return { videos: rows.length, views, mentions: withMentions.length ? withMentions.reduce((n, r) => n + (r.results.mentions ?? 0), 0) : null, top };
}

/**
 * The results the clinic typed in for videos of the weeks in [from, to). null when they cannot be
 * read or 0043 is not applied: the summary then says nothing about results (never "none").
 */
export async function monthResults(db: SupabaseClient, clinicId: string, from: Date, to: Date): Promise<MonthResults | null> {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  try {
    const { data: items, error } = await db.from("dentvid_items").select("id, title").eq("clinic_id", clinicId).gte("week_of", day(from)).lt("week_of", day(to)).limit(200);
    if (error) return null;
    const titles = new Map(((items ?? []) as { id: string; title: string | null }[]).map((i) => [i.id, i.title ?? ""]));
    if (!titles.size) return sumResults([]);
    const { data, error: rErr } = await db.from("dentvid_post_results").select("item_id, views, mentions").eq("clinic_id", clinicId).in("item_id", [...titles.keys()]);
    if (rErr) return null;
    const rows: { title: string; results: PostResults }[] = [];
    for (const r of (data ?? []) as { item_id: string; views?: unknown; mentions?: unknown }[]) {
      const results = readResults(r);
      if (results && titles.has(r.item_id)) rows.push({ title: titles.get(r.item_id)!, results });
    }
    return sumResults(rows);
  } catch {
    return null;
  }
}
