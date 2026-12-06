import { unstable_rethrow } from "next/navigation";
import { assistantText } from "@/content/dentvideo-assistant";
import { dirOf } from "@/content/dentvideo-locales";
import { assistantEnabled } from "@/lib/dentvid/assistant-config";
import { AssistantButton } from "./assistant-button";

/**
 * The assistant's entry point in the signed-in app (server component, app/dentvideo/app/layout).
 * Renders nothing unless the assistant is switched on (DENTVID_ASSISTANT=1 and a provider key) and
 * the visitor is signed in with a clinic, so with the flag off the app is exactly as before.
 * Only the clinic's own language is passed down to the browser.
 */
export async function AssistantEntry() {
  if (!assistantEnabled()) return null;
  try {
    const { dvSession } = await import("@/lib/dentvid/auth");
    const { db, user } = await dvSession();
    if (!user) return null;
    const { data: clinic } = await db.from("dentvid_clinics").select("profile").eq("owner_id", user.id).maybeSingle();
    if (!clinic) return null;
    const { dvLocale } = await import("@/lib/dentvid/locale-server");
    const locale = await dvLocale((clinic.profile as { language?: string } | null)?.language);
    return <AssistantButton text={assistantText(locale)} lang={locale} dir={dirOf(locale)} />;
  } catch (e) {
    // Next's own signals (dynamic rendering, redirect, not found) must pass through; anything else: no button.
    unstable_rethrow(e);
    return null;
  }
}
