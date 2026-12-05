import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dvHref } from "@/lib/dentvid/host";
import { deliveryWeek, dvSession } from "@/lib/dentvid/auth";
import { loadItems } from "@/lib/dentvid/items";
import { clampWeeks } from "@/lib/dentvid/library-weeks";
import { clinicLocale, dvLocale } from "@/lib/dentvid/locale-server";
import { appText } from "@/content/dentvideo-app";
import { AppHomeView } from "@/components/dentvid/app-screens";
import { loadClinicPlan } from "@/lib/dentvid/plan";
import { appSendsToFunnel, billingReturn, paymentDeclined, showFirstWeek } from "@/lib/dentvid/onboarding";
import { dvAvailablePlans } from "@/lib/dentvid/billing";
import { readWeekDelay } from "@/lib/dentvid/ops-server";
import { weekDelivered, weekJobId } from "@/lib/dentvid/week-job";
import { dentvidQueue } from "@/lib/queue";
import type { FirstWeekJob } from "@/lib/dentvid/first-week-state";
import { adminOrNull, loadAppBillingPanel, loadPlanEnd, paymentSeen } from "@/lib/dentvid/billing-state";
import { marksBrowserInternal } from "@/lib/dentvid/internal-traffic";
import { InternalMark } from "@/components/dentvid/internal-mark";
import { supabaseRequestStore } from "@/lib/dentvid/clinic-requests";
import { loadEmailIssue, supabaseEmailIssueStore } from "@/lib/dentvid/email-issues";
import { recordingFailureOrNull, type RecordingQueue } from "@/lib/dentvid/recording-status";
import { canRecord } from "@/lib/dentvid/storage-quota";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: appText(await clinicLocale()).home.metaTitle, robots: { index: false } };
}

export default async function AppHome({ searchParams }: { searchParams: Promise<{ billing?: string; status?: string; weeks?: string | string[] }> }) {
  const { db, user } = await dvSession();
  if (!user) redirect(dvHref("/dentvideo/start?mode=signin"));

  const { data: clinic } = await db.from("dentvid_clinics").select("id, profile, logo_path").eq("owner_id", user.id).maybeSingle();
  // No clinic yet: the onboarding wizard describes it (and shows the preview).
  if (!clinic) redirect(dvHref("/dentvideo/start?step=clinic"));
  const profile = (clinic.profile ?? {}) as { name?: string; language?: string; country?: string };
  const locale = await dvLocale(profile.language);

  const sp = await searchParams;
  // "This week" is the week being delivered: from the Saturday-evening batch on, the coming Monday's.
  const week = deliveryWeek();
  // Liman is asked in as few rounds as the data allows (the page after sign-in waited on eight in a row):
  // the library, the plan and the topic suggestions start together; what depends only on the plan starts
  // as soon as the plan is in, while the library is still loading.
  // The library shows the newest 12 weeks; "Show earlier weeks" asks for 12 more each time (?weeks=24, 36, … up to 520),
  // or jumps past a pause. The posted weeks before them keep the posting streak whole.
  // Settled (see settle): a failed read is thrown when the page awaits it, never left unhandled meanwhile.
  const itemsRead = settle(loadItems(db, user.id, { weeks: clampWeeks(sp.weeks), clinicId: clinic.id, streak: true, clinicName: profile.name, language: profile.language }));
  // "Suggest a topic for next week" (0025): read with the rest, shown only while videos are being made; null = not available yet.
  const topicsRead = supabaseRequestStore(db, () => null).topics(user.id, 30).catch(() => null);
  const [plan, admin] = await Promise.all([loadClinicPlan(db, clinic.id), adminOrNull()]);
  // A run that is being retried or is delayed: the library says so calmly (never an error). A cancelled plan
  // that is paid up to a date: the week card must not name a Monday after it (as settings, F9). Not paying:
  // the plan picker — unless buying would double-charge (on hold → update the card, payment being confirmed,
  // cancelled but paid up). Settled, not thrown, while the library loads: its error (or a redirect) comes first.
  const planSide = settle(
    Promise.all([
      plan.canMake ? readWeekDelay(clinic.id, week) : null,
      plan.canMake && plan.plan === "active" ? loadPlanEnd({ id: clinic.id, plan: plan.plan, dodo_subscription_id: plan.subscriptionId }, admin) : null,
      plan.canMake ? null : loadAppBillingPanel({ id: clinic.id, plan: plan.plan, dodo_subscription_id: plan.subscriptionId, adminPaused: plan.adminPaused }, admin),
    ]),
  );
  const { items, hasEarlier, weeks, earlierWeeks, postedWeeks } = unsettle(await itemsRead);
  // Dodo returns to ?billing=success whatever happened and says how it went in &status= (a declined card is "failed").
  const billing = billingReturn(sp.billing, sp.status);
  // A refused card is not a cancelled checkout: say what happened.
  const declined = paymentDeclined(sp.billing, sp.status);
  // Not paid yet, and nothing to show: back to the preview / plans.
  // Videos older than the window still count: a clinic with any library is never sent back to the funnel.
  if (appSendsToFunnel(plan.plan, billing, items.length + (hasEarlier ? 1 : 0))) {
    redirect(dvHref(billing === "cancelled" ? `/dentvideo/start?step=plan&billing=cancelled${declined ? "&payment=failed" : ""}` : "/dentvideo/start"));
  }

  const generated = items.filter((i) => i.kind === "generated");
  // Only usable videos count: a week that ended with nothing but rejected topics can be made again (api/dentvideo/week).
  const madeThisWeek = weekDelivered(items, week);
  // ?billing=success shows "being made" only with evidence of a payment (or right after the return from checkout).
  const seen = billing === "success" && plan.plan === "trial" && !madeThisWeek ? await paymentSeen(clinic.id, admin) : true;
  // Paused by DentVideo (admin): nothing is being made, so never "your first week is being made".
  const firstWeek = !plan.adminPaused && showFirstWeek({ plan: plan.plan, billing, madeThisWeek, everMade: hasEarlier || generated.some((i) => i.status !== "failed"), paymentSeen: seen });
  // The first week's job, so a card that waits far longer than promised can offer "try again".
  // Things the clinic would otherwise never hear about: our email to it bounced (0037), its newest recording failed.
  const [[weekDelay, endsAt, panel], firstWeekJob, topicsLoaded, emailIssue, recordingFailure] = await Promise.all([
    planSide.then(unsettle),
    firstWeek && plan.plan === "active" ? readWeekJob(clinic.id, week) : undefined,
    topicsRead,
    loadEmailIssue(admin ? supabaseEmailIssueStore(admin) : null, clinic.id, user.email),
    canRecord(plan.plan, plan.tier) ? recordingFailureOrNull(db, dentvidQueue as unknown as RecordingQueue, user.id, clinic.id) : null,
  ]);
  const topics = plan.canMake ? topicsLoaded : undefined;
  plan.endsAt = endsAt;
  const b = appText(locale).billing;
  const notice = billing === "cancelled" ? (declined ? b.paymentFailed : b.cancelled) : null;

  return (
    <>
      {/* Owner / QA / e2e signed in: this browser is internal traffic from now on (lib/dentvid/internal-flag). */}
      {marksBrowserInternal(user) && <InternalMark />}
      <AppHomeView
        locale={locale}
        clinicName={profile.name}
        country={profile.country}
        plan={plan}
        items={items}
        firstWeek={firstWeek}
        madeThisWeek={madeThisWeek}
        currentWeek={week}
        weekDelay={weekDelay}
        firstWeekJob={firstWeekJob}
        notice={notice}
        plans={dvAvailablePlans()}
        billingIssue={panel && panel.kind !== "plans" ? panel : null}
        topics={topics}
        hasEarlier={hasEarlier}
        weeks={weeks}
        earlierWeeks={earlierWeeks}
        postedWeeks={postedWeeks}
        emailIssue={emailIssue && user.email ? { issue: emailIssue, email: user.email } : null}
        recordingFailure={recordingFailure}
      />
    </>
  );
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
/** A promise that never rejects (so nothing goes unhandled while the page awaits something else first). */
function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  return p.then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));
}
function unsettle<T>(s: Settled<T>): T {
  if (!s.ok) throw s.error;
  return s.value;
}

/** The week's job state and when it was queued; undefined when the queue does not answer within 1.5 s. */
async function readWeekJob(clinicId: string, week: string): Promise<FirstWeekJob> {
  const ask = (async (): Promise<FirstWeekJob> => {
    const job = await dentvidQueue.getJob(weekJobId(clinicId, week));
    if (!job) return { state: null, createdAt: null };
    return { state: await job.getState(), createdAt: typeof job.timestamp === "number" ? job.timestamp : null };
  })().catch(() => undefined);
  const timeout = new Promise<undefined>((r) => setTimeout(() => r(undefined), 1_500));
  return Promise.race([ask, timeout]);
}
