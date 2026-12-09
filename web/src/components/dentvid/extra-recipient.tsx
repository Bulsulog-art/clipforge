"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { RecipientText } from "@/content/dentvideo-recipient";
import { fillText } from "@/lib/dentvid/fill-text";
import type { RecipientView } from "@/lib/dentvid/extra-recipient";

type Reply = { ok: boolean; recipient?: RecipientView | null; message?: string; error?: string };

/** PUT or DELETE api/dentvideo/recipient. Never throws: a network failure reads as `ok: false`. */
export async function sendRecipient(email: string | null, fetcher: typeof fetch = fetch): Promise<Reply> {
  try {
    const res = await fetcher("/api/dentvideo/recipient", email === null ? { method: "DELETE" } : { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    const body = (await res.json().catch(() => null)) as { recipient?: RecipientView | null; message?: string; error?: string } | null;
    return { ok: res.ok, recipient: body?.recipient, message: body?.message, error: body?.error };
  } catch {
    return { ok: false };
  }
}

/** The line under the field: whether the address has confirmed. */
export function recipientStatus(t: RecipientText["card"], recipient: RecipientView | null): string {
  return recipient ? fillText(recipient.status === "confirmed" ? t.confirmed : t.pending, { email: recipient.email }) : "";
}

/**
 * Settings → a second person for the Monday email (lib/dentvid/extra-recipient.ts). The card says
 * what is handed over (the email's links approve and post without a sign-in), sends one
 * confirmation email to the address, and shows whether it has confirmed. Saved on its own.
 */
export function ExtraRecipientSettings({ text: t, initial }: { /** The card's words in the page's language (content/dentvideo-recipient.ts stays on the server). */ text: RecipientText["card"]; initial: RecipientView | null }) {
  const [recipient, setRecipient] = useState<RecipientView | null>(initial);
  const [value, setValue] = useState(initial?.email ?? "");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  async function run(kind: "save" | "remove") {
    setBusy(kind);
    setNote(null);
    const r = await sendRecipient(kind === "remove" ? null : value);
    setBusy(null);
    // A failed send still stored the address (unconfirmed): the reply says so, and the card shows it.
    if (r.recipient !== undefined) setRecipient(r.recipient);
    if (r.ok && kind === "remove") setValue("");
    setNote(r.ok ? { text: r.message ?? "", bad: false } : { text: r.error ?? t.errors.failed, bad: true });
  }

  return (
    <section aria-labelledby="dv-extra-recipient" data-section="extra-recipient">
      <h2 id="dv-extra-recipient" className="text-xl font-semibold text-dv-ink">{t.title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-muted">{t.lead}</p>
      <form
        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void run("save");
        }}
      >
        <label className="block text-sm font-medium text-dv-ink sm:w-80">
          {t.label}
          <input
            type="email"
            inputMode="email"
            autoComplete="off"
            dir="ltr"
            required
            maxLength={254}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setNote(null);
            }}
            className="dv-field mt-1.5"
            data-field="extraRecipient"
          />
        </label>
        <button type="submit" disabled={busy !== null || !value.trim()} className="dv-btn dv-btn-secondary px-5 py-3 !text-dv-teal">
          {busy === "save" && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {busy === "save" ? t.saving : t.save}
        </button>
      </form>
      {recipient && !note && (
        <p className="mt-2 text-sm text-dv-body [overflow-wrap:anywhere]" data-recipient-status={recipient.status}>
          {recipientStatus(t, recipient)}
        </p>
      )}
      <p role="status" className={`mt-2 text-sm [overflow-wrap:anywhere] ${note?.bad ? "text-[#8a1f1f]" : "text-dv-muted"}`}>
        {note?.text ?? ""}
      </p>
      {recipient && (
        <button type="button" onClick={() => void run("remove")} disabled={busy !== null} className="mt-1 text-sm font-semibold text-dv-teal underline-offset-4 hover:underline" data-action="remove-recipient">
          {t.remove}
        </button>
      )}
    </section>
  );
}
