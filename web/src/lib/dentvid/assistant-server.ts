import { headers } from "next/headers";
import { dvSession } from "./auth";
import { dvLocale } from "./locale-server";
import { loadClinicPlan } from "./plan";
import type { AssistantCtx } from "./assistant-tools";

/**
 * Who is asking: the signed-in user and THEIR clinic, from the session cookie. Nothing in the
 * request body or in the model's output can name another clinic: the clinic row is looked up by
 * owner_id = the session's user, with the owner's own (RLS) client.
 */
export type AssistantWho = { state: "signedOut" } | { state: "noClinic" } | { state: "ok"; ctx: AssistantCtx };

export async function assistantWho(): Promise<AssistantWho> {
  const { db, user } = await dvSession();
  if (!user) return { state: "signedOut" };
  const { data: clinic } = await db.from("dentvid_clinics").select("id, profile, logo_path").eq("owner_id", user.id).maybeSingle();
  if (!clinic) return { state: "noClinic" };
  const profile = (clinic.profile ?? {}) as Record<string, unknown>;
  const [plan, locale, h] = await Promise.all([loadClinicPlan(db, clinic.id as string), dvLocale(typeof profile.language === "string" ? profile.language : null), headers()]);
  return { state: "ok", ctx: { db, user, clinic: { id: clinic.id as string, profile, logoPath: (clinic.logo_path as string | null) ?? null }, plan, locale, headers: h } };
}
