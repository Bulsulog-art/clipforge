"use client";

import { useState } from "react";
import { Check, Mail } from "lucide-react";
import { DV_SUPPORT_EMAIL, mailtoHref } from "@/lib/dentvid/app-ui";

/** The banner's words, already in the clinic's language and filled in (app-notices.tsx): no copy ships to the browser. */
export type EmailIssueStrings = { title: string; body: string; howTo: string; confirm: string; saving: string; saved: string; failed: string };

/**
 * Our email to the account address bounced or was marked as spam (a delay is never shown).
 * "This address is right" clears it (POST /api/dentvideo/email-status); a new
 * address is set by writing to us (the app has no address field).
 */
export function EmailIssueBanner({ text }: { text: EmailIssueStrings }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  async function confirm() {
    setState("saving");
    try {
      const res = await fetch("/api/dentvideo/email-status", { method: "POST" });
      setState(res.ok ? "saved" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "saved") {
    return (
      <p role="status" className="rounded-xl bg-dv-teal-50 px-4 py-3 text-sm text-dv-teal ring-1 ring-inset ring-dv-teal/15" data-testid="email-issue-saved">
        {text.saved}
      </p>
    );
  }
  return (
    <section role="alert" aria-labelledby="email-issue-title" className="rounded-xl bg-[#fdf6ea] px-4 py-4 text-sm text-[#5c4a2a] ring-1 ring-inset ring-[#f0dcb5] sm:px-5" data-testid="email-issue">
      <h2 id="email-issue-title" className="font-semibold text-[#3d3018]">
        {text.title}
      </h2>
      <p className="mt-1">{text.body}</p>
      <p className="mt-1">{text.howTo}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={confirm} disabled={state === "saving"} className="dv-btn dv-btn-secondary px-4 py-2 text-sm !text-dv-teal" data-testid="email-issue-confirm">
          <Check className="h-4 w-4" aria-hidden="true" />
          {state === "saving" ? text.saving : text.confirm}
        </button>
        <a href={mailtoHref("DentVideo")} className="inline-flex items-center gap-1.5 text-dv-teal underline-offset-2 hover:underline">
          <Mail className="h-4 w-4" aria-hidden="true" />
          {DV_SUPPORT_EMAIL}
        </a>
      </div>
      {state === "failed" && (
        <p role="alert" className="mt-3 text-[#8a1f1f]">
          {text.failed}
        </p>
      )}
    </section>
  );
}
