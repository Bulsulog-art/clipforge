import Link from "next/link";
import { Upload } from "lucide-react";
import type { Locale } from "@/content/dentvideo-locales";
import { appNoticesText } from "@/content/dentvideo-app-notices";
import { DV_SUPPORT_EMAIL, dateLocale } from "@/lib/dentvid/app-ui";
import { dvHref } from "@/lib/dentvid/host";
import { EmailIssueBanner, type EmailIssueStrings } from "./email-issue-banner";

/**
 * Two notices for things the clinic would otherwise never hear about
 * (content/dentvideo-app-notices.ts). Rendered on the server: the copy is
 * resolved here, so the eight languages never ship to the browser; only the
 * email banner's button is a client component.
 */

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/** Mirrors lib/dentvid/email-issues.ts EmailIssue. */
export type EmailIssueView = { kind: "bounced" | "complained" | "delayed"; at: string };
/** Mirrors lib/dentvid/recording-status.ts RecordingFailure. */
export type RecordingFailureView = { uploadedAt: string; reason: "too_long" | "too_large" | "unreadable" | "other" };

export function emailIssueStrings(locale: Locale, issue: EmailIssueView, email: string): EmailIssueStrings {
  const t = appNoticesText(locale).email;
  const vars = { email, contact: DV_SUPPORT_EMAIL };
  const [title, body] =
    issue.kind === "bounced" ? [t.bouncedTitle, t.bouncedBody] : issue.kind === "complained" ? [t.complainedTitle, t.complainedBody] : [t.delayedTitle, t.delayedBody];
  return { title, body: fill(body, vars), howTo: fill(t.howTo, vars), confirm: t.confirm, saving: t.saving, saved: t.saved, failed: fill(t.failed, vars) };
}

export function EmailIssueNotice({ locale, issue, email }: { locale: Locale; issue: EmailIssueView; email: string }) {
  return <EmailIssueBanner text={emailIssueStrings(locale, issue, email)} />;
}

/** The clinic's newest recording could not be turned into clips: what to do next. */
export function RecordingFailedNotice({ locale, failure, showUpload = true }: { locale: Locale; failure: RecordingFailureView; showUpload?: boolean }) {
  const t = appNoticesText(locale).recording;
  const d = new Date(failure.uploadedAt);
  const date = Number.isNaN(d.getTime()) ? failure.uploadedAt.slice(0, 10) : new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  const why = failure.reason === "too_long" ? t.tooLong : failure.reason === "too_large" ? t.tooLarge : failure.reason === "unreadable" ? t.unreadable : t.other;
  return (
    <section role="status" aria-labelledby="recording-failed-title" className="rounded-xl bg-[#fdf6ea] px-4 py-4 text-sm text-[#5c4a2a] ring-1 ring-inset ring-[#f0dcb5] sm:px-5" data-testid="recording-failed">
      <h2 id="recording-failed-title" className="font-semibold text-[#3d3018]">
        {t.title}
      </h2>
      <p className="mt-1">
        {fill(t.lead, { date })} {why}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {showUpload && (
          <Link href={dvHref("/dentvideo/app/record")} className="dv-btn dv-btn-secondary px-4 py-2 text-sm !text-dv-teal" data-testid="recording-failed-upload">
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t.upload}
          </Link>
        )}
        <span>{fill(t.help, { contact: DV_SUPPORT_EMAIL })}</span>
      </div>
    </section>
  );
}
