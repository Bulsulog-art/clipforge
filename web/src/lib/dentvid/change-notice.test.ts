import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { changeEmail, sendChangeNotice } from "./change-notice";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { CHANGE_EMAIL_TEXT } from "@/content/dentvideo-change-email";
import { LOCALES } from "@/content/dentvideo";

const CLINIC = "5f1e2d3c-4b5a-4968-8776-655443322110";
const OTHER = "99999999-9999-4999-8999-999999999999";
const REQ = "11111111-2222-4333-8444-555555555555";

type Req = { id: string; clinic_id: string; status: string; reason: string | null };

function fakeDb(opts: { request?: Req | null; email?: string | null; language?: string } = {}) {
  const request = opts.request === undefined ? { id: REQ, clinic_id: CLINIC, status: "done", reason: null } : opts.request;
  const db = {
    from(table: string) {
      const filters: [string, unknown][] = [];
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        maybeSingle: async () => {
          const ok = (row: Record<string, unknown>) => filters.every(([k, v]) => row[k] === v);
          if (table === "dentvid_clinics") {
            const row = { id: CLINIC, owner_id: "owner-1", profile: { name: "Smile Co", language: opts.language ?? "en" } };
            return { data: ok(row) ? row : null, error: null };
          }
          if (table === "dentvid_change_requests") return { data: request && ok(request as Record<string, unknown>) ? request : null, error: null };
          return { data: null, error: null };
        },
      };
      return q;
    },
    auth: { admin: { getUserById: async () => ({ data: { user: { email: opts.email === undefined ? "dr@klinik.example" : opts.email } } }) } },
  };
  return db as unknown as SupabaseClient;
}

describe("change notice (journey C4)", () => {
  it("done: 'your video change is ready', watch it again before approving; once per request", async () => {
    const send = vi.fn(async () => true);
    expect(await sendChangeNotice(fakeDb(), CLINIC, REQ, { send, appUrl: "https://dentvideo.com/app" })).toEqual({ sent: true });
    const [to, msg, o] = send.mock.calls[0] as unknown as [string, { subject: string; text: string }, { idempotencyKey: string; log: { kind: string } }];
    expect(to).toBe("dr@klinik.example");
    expect(msg.subject).toBe("Your video change is ready");
    expect(msg.text).toContain("watch the video again");
    expect(o.idempotencyKey).toBe(`dentvideo-change-${REQ}`);
    expect(o.log.kind).toBe("change_done");
  });

  it("refused by the checks: says so, with the request's own reason", async () => {
    const send = vi.fn(async () => true);
    await sendChangeNotice(fakeDb({ request: { id: REQ, clinic_id: CLINIC, status: "refused", reason: "checks" } }), CLINIC, REQ, { send });
    const msg = (send.mock.calls[0] as unknown as [string, { subject: string; text: string }])[1];
    expect(msg.subject).toBe("We couldn't make your video change");
    expect(msg.text).toContain(REQUESTS_TEXT.en.change.reasons.checks);
    expect((send.mock.calls[0] as unknown as [string, unknown, { log: { kind: string } }])[2].log.kind).toBe("change_refused");
  });

  it("a failed change (ours, not the checks) is logged as change_failed", async () => {
    const send = vi.fn(async () => true);
    await sendChangeNotice(fakeDb({ request: { id: REQ, clinic_id: CLINIC, status: "failed", reason: "technical" } }), CLINIC, REQ, { send });
    expect((send.mock.calls[0] as unknown as [string, unknown, { log: { kind: string } }])[2].log.kind).toBe("change_failed");
  });

  it("another clinic's request id, a request still working, a test account: nothing sent", async () => {
    const send = vi.fn(async () => true);
    // The request belongs to another clinic: the call names CLINIC, the row says OTHER.
    expect(await sendChangeNotice(fakeDb({ request: { id: REQ, clinic_id: OTHER, status: "done", reason: null } }), CLINIC, REQ, { send })).toEqual({ sent: false, reason: "no request" });
    expect(await sendChangeNotice(fakeDb(), OTHER, REQ, { send })).toEqual({ sent: false, reason: "no clinic" });
    expect(await sendChangeNotice(fakeDb({ request: { id: REQ, clinic_id: CLINIC, status: "working", reason: null } }), CLINIC, REQ, { send })).toEqual({ sent: false, reason: "not finished" });
    expect(await sendChangeNotice(fakeDb({ email: "e2e-1@bulsulabs.com" }), CLINIC, REQ, { send })).toEqual({ sent: false, reason: "test account" });
    expect(send).not.toHaveBeenCalled();
  });

  it("a failed send is reported so the worker retries", async () => {
    expect(await sendChangeNotice(fakeDb(), CLINIC, REQ, { send: vi.fn(async () => false) })).toEqual({ sent: false, reason: "send failed" });
  });

  it("renders in every language, with an unknown reason falling back to a safe line", () => {
    for (const l of LOCALES) {
      const m = changeEmail({ language: l, clinicName: "A", outcome: "failed", reason: "weird", appUrl: "https://dentvideo.com/app" });
      expect(m.subject, l).toBe(CHANGE_EMAIL_TEXT[l].notSubject);
      expect(m.text, l).toContain(REQUESTS_TEXT[l].change.reasons.technical);
    }
  });
});
