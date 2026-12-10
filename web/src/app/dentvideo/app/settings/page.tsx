import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dvHref } from "@/lib/dentvid/host";
import { signInFor } from "@/lib/dentvid/app-next";
import { dvSession } from "@/lib/dentvid/auth";
import { clinicLocale, dvLocale } from "@/lib/dentvid/locale-server";
import { appText } from "@/content/dentvideo-app";
import { SettingsView } from "@/components/dentvid/app-screens";
import type { ClinicProfile } from "@/lib/dentvid/profile";
import { loadClinicPlan } from "@/lib/dentvid/plan";
import { dvAvailablePlans } from "@/lib/dentvid/billing";
import { adminOrNull, loadAppBillingPanel, loadPlanEnd } from "@/lib/dentvid/billing-state";
import { logoSignedUrl, loadLogoQuality, logoChoiceReady } from "@/lib/dentvid/logo-url";
import { dodoApiKey } from "@/lib/dentvid/dodo-account";
import { supabaseRequestStore } from "@/lib/dentvid/clinic-requests";
import { loadTopicPrefs, topicChoiceView } from "@/lib/dentvid/topic-prefs";
import { loadEmailIssue, supabaseEmailIssueStore } from "@/lib/dentvid/email-issues";
import { loadSkipWeeksView } from "@/lib/dentvid/skip-weeks";
import { loadPlaylistLink } from "@/lib/dentvid/share-links";
import { shareSecret, shareUrl } from "@/lib/dentvid/share-links-server";
import { shareLinkText } from "@/content/dentvideo-share-pages";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: appText(await clinicLocale()).settings.metaTitle, robots: { index: false } };
}

export default async function Settings() {
  const { db, user } = await dvSession();
  if (!user) redirect(dvHref(signInFor("settings")));
  const { data: clinic } = await db.from("dentvid_clinics").select("id, profile, logo_path").eq("owner_id", user.id).maybeSingle();
  if (!clinic) redirect(dvHref("/dentvideo/start?step=clinic"));
  const profile = (clinic?.profile ?? undefined) as Partial<ClinicProfile> | undefined;
  const locale = await dvLocale(profile?.language);
  const [plan, logoUrl, logoQuality, canKeepOriginal] = await Promise.all([
    clinic ? loadClinicPlan(db, clinic.id) : null,
    logoSignedUrl(db, clinic?.logo_path as string | null | undefined),
    loadLogoQuality(db, user.id, clinic?.logo_path as string | null | undefined),
    logoChoiceReady(db),
  ]);
  const admin = await adminOrNull();
  // Asked for together (they depend only on the plan): cancelled but still paid for shows "ends on {date}"
  // instead of "renews on" (docs/RELIABILITY.md F9); the topic suggestions; the billing panel when not paying.
  const [endsAt, topics, panel, emailIssue, topicPrefs, skipWeeks, playlist] = await Promise.all([
    plan?.plan === "active" ? loadPlanEnd({ id: clinic.id, plan: plan.plan, dodo_subscription_id: plan.subscriptionId }, admin) : undefined,
    plan?.canMake ? supabaseRequestStore(db, () => null).topics(user.id, 30).catch(() => null) : undefined,
    plan && !plan.canMake ? loadAppBillingPanel({ id: clinic.id, plan: plan.plan, dodo_subscription_id: plan.subscriptionId, adminPaused: plan.adminPaused }, admin) : null,
    loadEmailIssue(admin ? supabaseEmailIssueStore(admin) : null, clinic.id, user.email),
    plan?.canMake ? loadTopicPrefs(db, user.id) : null,
    // "Skip a week" (0047): for a clinic whose weeks are being made. Null before the migration.
    plan?.canMake ? loadSkipWeeksView(db, user.id, locale) : null,
    // The waiting-room link (0048): its address when there is one. Null before the migration.
    loadPlaylistLink(db, user.id, shareSecret(), shareUrl),
  ]);
  if (plan && endsAt !== undefined) plan.endsAt = endsAt;
  return (
    <SettingsView
      locale={locale}
      profile={profile}
      logoPath={clinic?.logo_path as string | null | undefined}
      logoUrl={logoUrl}
      logoQuality={logoQuality}
      canKeepOriginal={canKeepOriginal}
      plan={plan}
      plans={dvAvailablePlans()}
      billingIssue={panel && panel.kind !== "plans" ? panel : null}
      // Only whether a key exists reaches the page — never the key.
      selfServe={!!dodoApiKey()}
      accountEmail={user.email ?? null}
      clinicId={clinic.id as string}
      topics={topics}
      topicChoice={topics ? topicChoiceView(locale, profile?.services, topicPrefs) : null}
      emailIssue={emailIssue && user.email ? { issue: emailIssue, email: user.email } : null}
      skipWeeks={skipWeeks}
      waitingRoom={playlist ? { text: shareLinkText(locale), url: playlist.url } : null}
    />
  );
}
