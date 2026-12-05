import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dvHref } from "@/lib/dentvid/host";
import { signInFor } from "@/lib/dentvid/app-next";
import { dvSession } from "@/lib/dentvid/auth";
import { loadShootCards } from "@/lib/dentvid/items";
import { clinicLocale, dvLocale } from "@/lib/dentvid/locale-server";
import { appText } from "@/content/dentvideo-app";
import { RecordView, type ShootCard } from "@/components/dentvid/app-screens";
import { loadClinicPlan } from "@/lib/dentvid/plan";
import { dodoApiKey } from "@/lib/dentvid/dodo-account";
import { recordingFailureOrNull, type RecordingQueue } from "@/lib/dentvid/recording-status";
import { canRecord } from "@/lib/dentvid/storage-quota";
import { dentvidQueue } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: appText(await clinicLocale()).record.metaTitle, robots: { index: false } };
}

export default async function RecordPage() {
  const { db, user } = await dvSession();
  if (!user) redirect(dvHref(signInFor("record")));
  // Only the newest filming cards (title + card): the page shows text, so it loads no videos and signs no URLs.
  const [shootCards, { data: clinic }] = await Promise.all([
    loadShootCards(db, user.id),
    db.from("dentvid_clinics").select("id, profile").eq("owner_id", user.id).maybeSingle(),
  ]);
  const locale = await dvLocale((clinic?.profile as { language?: string } | undefined)?.language);
  const cards = shootCards.map((r) => ({ title: r.title, card: r.shoot_card as ShootCard }));

  // Starter has no own recordings: the page shows what Practice adds instead of an upload that would be refused.
  // The newest recording failed for good: say so above the upload (docs/RELIABILITY.md §5 item 3). Read in
  // parallel with the plan (bounded at 1.5 s), and shown only when the plan can record.
  const [plan, failure] = clinic
    ? await Promise.all([loadClinicPlan(db, clinic.id), recordingFailureOrNull(db, dentvidQueue as unknown as RecordingQueue, user.id, clinic.id as string)])
    : [null, null];
  const recordingFailure = plan && canRecord(plan.plan, plan.tier) ? failure : null;

  // Only whether a key exists reaches the page — never the key.
  return <RecordView locale={locale} cards={cards} plan={plan} selfServe={!!dodoApiKey()} recordingFailure={recordingFailure} />;
}
