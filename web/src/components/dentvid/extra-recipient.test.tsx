import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExtraRecipientSettings, recipientStatus, sendRecipient } from "./extra-recipient";
import { LOCALES } from "@/content/dentvideo-locales";
import { RECIPIENT_TEXT } from "@/content/dentvideo-recipient";

// The components are compiled with the classic JSX runtime here: React has to be in scope.
(globalThis as { React?: typeof React }).React = React;

const SINK = "delivered@resend.dev";

describe("ExtraRecipientSettings", () => {
  it("says what is handed over, in every language, and shows no state without an address", () => {
    for (const l of LOCALES) {
      const html = renderToStaticMarkup(<ExtraRecipientSettings text={RECIPIENT_TEXT[l].card} initial={null} />);
      expect(html, l).toContain(RECIPIENT_TEXT[l].card.title.replace(/'/g, "&#x27;"));
      expect(html, l).toContain(RECIPIENT_TEXT[l].card.save.replace(/'/g, "&#x27;"));
      expect(html, l).not.toContain("data-recipient-status");
      expect(html, l).not.toContain('data-action="remove-recipient"');
    }
  });
  it("shows whether the address has confirmed, and a way to remove it", () => {
    const pending = renderToStaticMarkup(<ExtraRecipientSettings text={RECIPIENT_TEXT.en.card} initial={{ email: SINK, status: "pending" }} />);
    expect(pending).toContain('data-recipient-status="pending"');
    expect(pending).toContain(`Waiting for ${SINK} to confirm.`);
    expect(pending).toContain('data-action="remove-recipient"');
    expect(recipientStatus(RECIPIENT_TEXT.en.card, { email: SINK, status: "confirmed" })).toBe(`${SINK} confirmed and gets the Monday email.`);
    expect(recipientStatus(RECIPIENT_TEXT.en.card, null)).toBe("");
  });
});

describe("sendRecipient", () => {
  const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it("PUTs the address, DELETEs on null", async () => {
    const f = reply(200, { ok: true, recipient: { email: SINK, status: "pending" }, message: "sent" });
    expect(await sendRecipient(SINK, f)).toEqual({ ok: true, recipient: { email: SINK, status: "pending" }, message: "sent", error: undefined });
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual(["/api/dentvideo/recipient", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: SINK }) }]);
    const d = reply(200, { ok: true, recipient: null });
    await sendRecipient(null, d);
    expect((d as unknown as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual(["/api/dentvideo/recipient", { method: "DELETE" }]);
  });
  it("a refusal carries the server's words and the stored state; a network failure is ok:false, never a throw", async () => {
    expect(await sendRecipient(SINK, reply(502, { error: "not sent", recipient: { email: SINK, status: "pending" } }))).toEqual({ ok: false, recipient: { email: SINK, status: "pending" }, message: undefined, error: "not sent" });
    expect(await sendRecipient(SINK, vi.fn(async () => Promise.reject(new Error("offline"))) as unknown as typeof fetch)).toEqual({ ok: false });
  });
});
