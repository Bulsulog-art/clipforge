import { NextResponse } from "next/server";
import { z } from "zod";
import type { DvActor } from "@/lib/dentvid/handlers/item-patch";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { dvAdmin } from "@/lib/dentvid/supabase";
import { allowedSecondLanguage } from "@/lib/dentvid/entitlements";

/**
 * POST { language: "es" | null }: the clinic's second language (Practice: every weekly video is
 * also made in it, worker/src/dentvid/entitlements.ts). Only ever the caller's own clinic: the row
 * is found by the session's user id (owner_id), never by an id from the request, and written
 * through the owner's RLS client. null removes it.
 *
 * Kept as a preference whatever the plan (a clinic picks it on the Practice card before paying,
 * and keeps it through a downgrade): the worker makes the versions only for a Practice week.
 * The pair must be on the allow-list (an offered language with a native voice, not the videos'
 * own language), or 400.
 *
 * Before migration 0031 the profile guard refuses the key (23514): the value was checked here, so
 * it is written with the service role, filtered by the same owner_id, as clinic-save.ts does.
 */
const Body = z.object({ language: z.string().max(8).nullable() }).strict();

export async function saveSecondLanguage({ db, user }: DvActor, req: Request): Promise<NextResponse> {
  const raw = await req.json().catch(() => null);
  const { data: clinic, error: readError } = await db.from("dentvid_clinics").select("id, profile").eq("owner_id", user.id).maybeSingle();
  const profile = (clinic?.profile ?? null) as ({ language?: string; secondLanguage?: string } & Record<string, unknown>) | null;
  const err = await dvErrors(profile?.language);
  const limited = await rateLimited([{ key: `rl:clinic:user:${user.id}`, rule: LIMITS.clinicUser }], () => err.tooMany);
  if (limited) return limited;
  if (readError) return NextResponse.json({ error: err.saveFailed }, { status: 503 });
  if (!clinic || !profile) return NextResponse.json({ error: err.setupFirst }, { status: 400 });

  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: err.invalidProfile }, { status: 400 });
  const language = parsed.data.language;
  if (language !== null && !allowedSecondLanguage(profile.language, language)) {
    return NextResponse.json({ error: err.invalidProfile, field: "secondLanguage" }, { status: 400 });
  }

  const { secondLanguage: _old, ...rest } = profile;
  const next = language === null ? rest : { ...rest, secondLanguage: language };
  let { error } = await db.from("dentvid_clinics").update({ profile: next, updated_at: new Date().toISOString() }).eq("owner_id", user.id);
  if (error?.code === "23514" && language !== null) {
    ({ error } = await dvAdmin().from("dentvid_clinics").update({ profile: next, updated_at: new Date().toISOString() }).eq("owner_id", user.id));
  }
  if (error) {
    console.error("dentvideo second language: save failed", error.message);
    return NextResponse.json({ error: err.saveFailed }, { status: 500 });
  }
  return NextResponse.json({ ok: true, secondLanguage: language });
}
