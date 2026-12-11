import { SAMPLE_KINDS, sampleEmailFor, type SampleKind } from "@/lib/dentvid/email-samples";
import { unsubscribePage, type UnsubState } from "@/lib/dentvid/lifecycle-email";
import { approvePage, type ApproveState } from "@/lib/dentvid/approve-link";
import { recipientConfirmEmail, recipientPage, type RecipientPageState } from "@/lib/dentvid/extra-recipient";
import { accountNudgeEmail } from "@/lib/dentvid/account-nudge";
import { monthlyEmail } from "@/lib/dentvid/lifecycle-email";
import { readyEmail } from "@/lib/dentvid/email";
import { asLocale } from "@/lib/dentvid/locale";

export const dynamic = "force-dynamic";

/**
 * Dev-only: every DentVideo email as HTML, for design review.
 * 404 unless DENTVIDEO_DEV_PREVIEW=1.
 *   /dentvideo/dev/email?lang=ar&kind=<one of SAMPLE_KINDS>[&format=text][&brand=0]
 *   kind=unsub-confirm|unsub-done|unsub-invalid|unsub-error   the unsubscribe page
 *   kind=approve-confirm|approve-done|approve-nothing|approve-invalid|approve-error   the one-tap approve page
 *       (done and nothing list the videos still to post; &post=0 shows them without)
 *   kind=recipient-confirm|recipient-copy   the second recipient's confirmation email and its copy of the Monday email
 *   kind=recipient-page-confirmAsk|confirmed|stopAsk|stopped|invalid|expired|error   the pages its links open
 *   kind=account-first|account-last   the two reminders to an account without a clinic
 *   kind=monthly-results   the monthly summary with the clinic's own post results
 */
export async function GET(req: Request) {
  if (process.env.DENTVIDEO_DEV_PREVIEW !== "1") return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const lang = sp.get("lang") ?? "en";
  const kind = sp.get("kind") ?? "code";
  const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
  if (kind.startsWith("unsub-")) {
    return html(unsubscribePage({ language: lang, state: kind.slice(6) as UnsubState, homeUrl: "/dentvideo", action: "/api/dentvideo/unsubscribe?t=dev" }));
  }
  if (kind.startsWith("approve-")) {
    const items = [
      { id: "1", title: "Proper brushing technique" },
      { id: "2", title: "Whitening myths" },
    ];
    // After approving (and with nothing left to approve): the approved videos still to post, each with its post page.
    const post = items.map((i) => ({ title: i.title, href: `${new URL(req.url).origin}/dentvideo/dev/post?state=approved&lang=${encodeURIComponent(lang)}` }));
    return html(approvePage({ language: lang, state: kind.slice(8) as ApproveState, items, count: items.length, appUrl: "/dentvideo/app", action: "/api/dentvideo/approve?t=dev", post: sp.get("post") === "0" ? [] : post }));
  }
  const loc = asLocale(lang) ?? "en";
  const mail = (m: { html: string; subject: string; text: string } | null) =>
    !m ? new Response("nothing", { status: 400 }) : sp.get("format") === "text" ? new Response(`Subject: ${m.subject}\n\n${m.text}`, { headers: { "content-type": "text/plain; charset=utf-8" } }) : html(m.html);
  if (kind.startsWith("recipient-page-")) return html(recipientPage({ language: lang, state: kind.slice(15) as RecipientPageState, clinicName: "Smile Clinic", homeUrl: "/dentvideo", action: "/api/dentvideo/recipient/link?t=dev&a=stop" }));
  if (kind === "recipient-confirm") return mail(recipientConfirmEmail({ language: lang, clinicName: "Smile Clinic", confirmUrl: "https://dentvideo.com/api/dentvideo/recipient/link?t=dev&a=confirm", stopUrl: "https://dentvideo.com/api/dentvideo/recipient/link?t=dev&a=stop" }));
  if (kind === "recipient-copy")
    return mail(readyEmail({ kind: "week", counts: { ready: 4, flagged: 1 }, clinicName: "Smile Clinic", language: lang, appUrl: "https://dentvideo.com/app", approveUrl: "https://dentvideo.com/api/dentvideo/approve?t=dev", copyStopUrl: "https://dentvideo.com/api/dentvideo/recipient/link?t=dev&a=stop" }));
  if (kind === "account-first" || kind === "account-last")
    return mail(accountNudgeEmail({ kind: kind === "account-first" ? "nudge_clinic_first" : "nudge_clinic_last", language: loc, startUrl: `https://dentvideo.com/start?step=clinic&lang=${loc}`, unsubscribeUrl: "https://dentvideo.com/api/dentvideo/unsubscribe/account?t=dev" }));
  if (kind === "monthly-results")
    return mail(
      monthlyEmail({ language: lang, clinicName: "Smile Clinic", unsubscribeUrl: "https://dentvideo.com/api/dentvideo/unsubscribe?t=dev", url: "https://dentvideo.com/app", year: 2026, month: 11, stats: { made: 20, approved: 17, shared: 6, posted: 6, results: { videos: 4, views: 5230, mentions: 7, top: { title: "Proper brushing technique", views: 2100 } } } }),
    );
  if (!(SAMPLE_KINDS as readonly string[]).includes(kind)) return new Response(`kind: ${SAMPLE_KINDS.join(", ")}`, { status: 400 });
  const m = sampleEmailFor(kind as SampleKind, lang, { brand: sp.get("brand") !== "0" });
  if (sp.get("format") === "text") return new Response(`Subject: ${m.subject}\n\n${m.text}`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  return html(m.html);
}
