import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "./supabase";
import { logoQualitySchema, type LogoQuality } from "@/remotion/logo-normalise";

/** A short-lived URL for the clinic's saved logo (the bucket is private), or null. */
export async function logoSignedUrl(db: SupabaseClient, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await db.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/**
 * The saved logo's quality (dentvid_clinics.logo_quality, migration 0032),
 * when it describes this very logo file. Read on its own, never failing the
 * page: before the migration the column does not exist (null), and a value
 * that does not pass the schema is ignored.
 */
export async function loadLogoQuality(db: SupabaseClient, ownerId: string, logoPath: string | null | undefined): Promise<LogoQuality | null> {
  if (!logoPath) return null;
  try {
    const { data, error } = await db.from("dentvid_clinics").select("logo_quality").eq("owner_id", ownerId).maybeSingle();
    if (error || !data) return null;
    const parsed = logoQualitySchema.safeParse((data as { logo_quality?: unknown }).logo_quality);
    return parsed.success && parsed.data.path === logoPath ? parsed.data : null;
  } catch {
    return null;
  }
}

let choiceReady: { at: number; ok: boolean } | undefined;

/**
 * Whether the clinic's choice of its original logo file can be stored: the
 * logo_quality column (migration 0032) exists. Until then "Use my original
 * file" is not offered, so the order of the deploy and the migration does not
 * matter. Once true it stays true for the process; false is asked again after
 * five minutes. Never throws.
 */
export async function logoChoiceReady(db: SupabaseClient): Promise<boolean> {
  if (choiceReady && (choiceReady.ok || Date.now() - choiceReady.at < 5 * 60_000)) return choiceReady.ok;
  try {
    const { error } = await db.from("dentvid_clinics").select("logo_quality").limit(1);
    choiceReady = { at: Date.now(), ok: !error };
  } catch {
    choiceReady = { at: Date.now(), ok: false };
  }
  return choiceReady.ok;
}

/** For tests: forget the cached answer. */
export function _resetLogoChoiceReady(): void {
  choiceReady = undefined;
}
