import { describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import { LOCALES } from "@/content/dentvideo-locales";
import { RECIPIENT_TEXT } from "@/content/dentvideo-recipient";
import {
  CONFIRM_TTL_DAYS,
  cleanRecipient,
  deleteRecipient,
  getRecipient,
  handleRecipientLink,
  putRecipient,
  recipientConfirmEmail,
  recipientLink,
  recipientPage,
  recipientToken,
  tokenClinic,
  tokenMatches,
  type RecipientRow,
  type RecipientStore,
} from "./extra-recipient";
import type { DvActor } from "./clinic-requests";

/**
 * The second recipient of the Monday email. Every address is Resend's sink
 * (delivered@resend.dev) or a variation of it, and nothing is sent: `send` is a spy.
 */
const SINK = "delivered@resend.dev";
const SINK2 = "delivered+two@resend.dev";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const SECRET = "test-secret";
const BASE = "https://dentvideo.com";
const NOW = new Date("2026-12-09T10:00:00Z");

/** Two clinics, each with its own owner, and the recipient rows in memory. */
function world(opts: { missing?: boolean; rows?: RecipientRow[] } = {}) {
  const clinics = [
    { id: A, owner: "owner-a", name: "Smile & Co", language: "en", plan: "active" },
    { id: B, owner: "owner-b", name: "Zahnarztpraxis Nord", language: "de", plan: "active" },
    { id: "33333333-3333-4333-8333-333333333333", owner: "owner-trial", name: "Buy now at spam.example", language: "en", plan: "trial" },
  ];
  const rows = new Map<string, RecipientRow>((opts.rows ?? []).map((r) => [r.clinic_id, r]));
  const store: RecipientStore = {
    ownClinic: async (ownerId) => clinics.find((c) => c.owner === ownerId) ?? null,
    clinic: async (id) => clinics.find((c) => c.id === id) ?? null,
    get: async (id) => (opts.missing ? "missing" : (rows.get(id) ?? null)),
    request: async (r) => {
      if (opts.missing) return "missing";
      rows.set(r.clinic_id, { ...r, status: "pending", confirmed_at: null });
      return "ok";
    },
    confirm: async (id, email, at) => {
      const r = rows.get(id);
      if (!r || r.email !== email) return false;
      rows.set(id, { ...r, status: "confirmed", confirmed_at: at });
      return true;
    },
    remove: async (id, email) => {
      const r = rows.get(id);
      if (!r || (email && r.email !== email)) return false;
      return rows.delete(id);
    },
  };
  return { store, rows };
}
const actor = (id: string, email = "dr@klinik.example"): DvActor => ({ db: {} as never, user: { id, email } as User });
const pending = (clinic = A, email = SINK, requested = "2026-12-08T10:00:00Z"): RecipientRow => ({ clinic_id: clinic, owner_id: clinic === A ? "owner-a" : "owner-b", email, status: "pending", requested_at: requested, confirmed_at: null });
const confirmed = (clinic = A, email = SINK): RecipientRow => ({ ...pending(clinic, email), status: "confirmed", confirmed_at: "2026-12-08T11:00:00Z" });
const deps = (send = vi.fn(async () => true), secret: string | null = SECRET) => ({ send, secret, base: BASE, now: () => NOW });

describe("cleanRecipient", () => {
  it("one plain address, trimmed and lower case", () => {
    expect(cleanRecipient("  Delivered@Resend.dev ")).toBe(SINK);
    expect(cleanRecipient(SINK2)).toBe(SINK2);
  });
  it("refuses anything a header or a list could be built from", () => {
    for (const bad of ["", "a", "a@b", "a@b.c, d@e.f", "Team <a@b.co>", "a@b.co\nBcc: x@y.z", "a b@c.de", "a@-b.co", `${"x".repeat(65)}@b.co`, null, 7, ["a@b.co"]]) expect(cleanRecipient(bad), String(bad)).toBeNull();
  });
});

describe("the token", () => {
  it("is bound to the clinic and to its current address", () => {
    const t = recipientToken(A, SINK, SECRET);
    expect(tokenClinic(t)).toBe(A);
    expect(tokenMatches(t, pending(), SECRET)).toBe(true);
    expect(tokenMatches(t, pending(A, SINK2), SECRET)).toBe(false); // the address was changed
    expect(tokenMatches(t, pending(B), SECRET)).toBe(false); // another clinic, same address
    expect(tokenMatches(t, pending(), "other-secret")).toBe(false);
    expect(tokenMatches(t, null, SECRET)).toBe(false);
    expect(tokenMatches(t, pending(), null)).toBe(false);
    // Clinic B's id with clinic A's signature: forged.
    expect(tokenMatches(`${B}.${t.split(".")[1]}`, pending(B), SECRET)).toBe(false);
  });
  it("is not the reminder unsubscribe token of the same clinic", async () => {
    const { unsubscribeToken } = await import("./unsubscribe-token");
    expect(tokenMatches(unsubscribeToken(A, SECRET), pending(), SECRET)).toBe(false);
  });
  it("refuses shapes that are not ours", () => {
    for (const bad of [null, "", "x", `${A}`, `${A}.short`, `${A}.${"a".repeat(32)}.x`, `not-a-uuid.${"a".repeat(32)}`]) expect(tokenClinic(bad), String(bad)).toBeNull();
    expect(() => recipientToken("nope", SINK, SECRET)).toThrow();
  });
});

describe("PUT: the owner adds an address", () => {
  it("success: stored unconfirmed, one confirmation email to that address with a confirm and a stop link", async () => {
    const w = world();
    const d = deps();
    const res = await putRecipient(actor("owner-a"), w.store, { email: ` ${SINK.toUpperCase()} ` }, d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, recipient: { email: SINK, status: "pending" }, message: `We emailed ${SINK}. The Monday email goes there once they confirm.` });
    expect(w.rows.get(A)).toMatchObject({ email: SINK, status: "pending", owner_id: "owner-a", requested_at: NOW.toISOString(), confirmed_at: null });
    expect(d.send).toHaveBeenCalledTimes(1);
    const [to, msg, o] = d.send.mock.calls[0] as unknown as [string, { subject: string; text: string }, { log: { clinicId: string; kind: string } }];
    expect(to).toBe(SINK);
    expect(o.log).toMatchObject({ clinicId: A, kind: "recipient_confirm" });
    expect(msg.subject).toBe("Smile & Co would like to send you its weekly DentVideo email");
    expect(msg.text).toContain(recipientLink(BASE, A, SINK, SECRET, "confirm"));
    expect(msg.text).toContain(recipientLink(BASE, A, SINK, SECRET, "stop"));
    expect(msg.text).toContain(`This link works for ${CONFIRM_TTL_DAYS} days.`);
  });

  it("failure: the email could not be sent → 502, the address stays unconfirmed and gets nothing", async () => {
    for (const send of [vi.fn(async () => false), vi.fn(async () => Promise.reject(new Error("down")))]) {
      const w = world();
      const res = await putRecipient(actor("owner-a"), w.store, { email: SINK }, deps(send as never));
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: RECIPIENT_TEXT.en.card.errors.notSent, code: "not_sent", recipient: { email: SINK, status: "pending" } });
      expect(w.rows.get(A)?.status).toBe("pending");
    }
  });

  it("the same unconfirmed address again sends the link again; a confirmed one is left alone and gets nothing", async () => {
    const again = world({ rows: [pending()] });
    const d = deps();
    expect((await putRecipient(actor("owner-a"), again.store, { email: SINK }, d)).status).toBe(200);
    expect(d.send).toHaveBeenCalledTimes(1);
    const done = world({ rows: [confirmed()] });
    const d2 = deps();
    const res = await putRecipient(actor("owner-a"), done.store, { email: SINK }, d2);
    expect(await res.json()).toMatchObject({ ok: true, recipient: { email: SINK, status: "confirmed" } });
    expect(d2.send).not.toHaveBeenCalled();
    expect(done.rows.get(A)?.status).toBe("confirmed");
  });

  it("a new address replaces a confirmed one and starts unconfirmed", async () => {
    const w = world({ rows: [confirmed()] });
    await putRecipient(actor("owner-a"), w.store, { email: SINK2 }, deps());
    expect(w.rows.get(A)).toMatchObject({ email: SINK2, status: "pending", confirmed_at: null });
    // The old address's links are dead.
    expect(tokenMatches(recipientToken(A, SINK, SECRET), w.rows.get(A)!, SECRET)).toBe(false);
  });

  it("refuses: not an address, the owner's own address, no clinic; and stores and sends nothing", async () => {
    const w = world();
    const d = deps();
    const cases: [DvActor, unknown, number, string][] = [
      [actor("owner-a"), { email: "nope" }, 400, "invalid"],
      [actor("owner-a"), null, 400, "invalid"],
      [actor("owner-a", SINK), { email: SINK.toUpperCase() }, 400, "same"],
      [actor("nobody"), { email: SINK }, 404, "not_found"],
    ];
    for (const [who, body, status, code] of cases) {
      const res = await putRecipient(who, w.store, body, d);
      expect(res.status, code).toBe(status);
      expect((await res.json()).code).toBe(code);
    }
    expect(w.rows.size).toBe(0);
    expect(d.send).not.toHaveBeenCalled();
  });

  it("no signing secret, or the table is not there yet (0044): 503, nothing stored, nothing sent", async () => {
    const w = world();
    const d = deps(undefined, null);
    expect((await putRecipient(actor("owner-a"), w.store, { email: SINK }, d)).status).toBe(503);
    expect(w.rows.size).toBe(0);
    const m = world({ missing: true });
    const d2 = deps();
    expect((await putRecipient(actor("owner-a"), m.store, { email: SINK }, d2)).status).toBe(503);
    expect(d.send).not.toHaveBeenCalled();
    expect(d2.send).not.toHaveBeenCalled();
  });

  it("a clinic that is not paying cannot add one: nothing stored, no email with its name sent to anyone", async () => {
    const w = world();
    const d = deps();
    const res = await putRecipient(actor("owner-trial"), w.store, { email: SINK }, d);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("no_plan");
    expect(w.rows.size).toBe(0);
    expect(d.send).not.toHaveBeenCalled();
  });

  it("answers in the clinic's language", async () => {
    const w = world();
    const res = await putRecipient(actor("owner-b"), w.store, { email: "x" }, deps());
    expect((await res.json()).error).toBe(RECIPIENT_TEXT.de.card.errors.invalid);
  });
});

describe("cross-clinic: one owner never sees or touches another clinic's recipient", () => {
  it("GET returns only the caller's own row", async () => {
    const w = world({ rows: [confirmed(A, SINK), pending(B, SINK2)] });
    expect(await (await getRecipient(actor("owner-a"), w.store)).json()).toEqual({ recipient: { email: SINK, status: "confirmed" }, available: true });
    expect(await (await getRecipient(actor("owner-b"), w.store)).json()).toEqual({ recipient: { email: SINK2, status: "pending" }, available: true });
    const none = await getRecipient(actor("nobody"), w.store);
    expect(none.status).toBe(404);
    expect(JSON.stringify(await none.json())).not.toContain("resend.dev");
  });
  it("PUT and DELETE change only the caller's own clinic, whatever the body names", async () => {
    const w = world({ rows: [confirmed(A, SINK)] });
    await putRecipient(actor("owner-b"), w.store, { email: SINK2, clinic_id: A, clinicId: A }, deps());
    expect(w.rows.get(A)).toMatchObject({ email: SINK, status: "confirmed" });
    expect(w.rows.get(B)).toMatchObject({ email: SINK2, status: "pending", owner_id: "owner-b" });
    await deleteRecipient(actor("owner-b"), w.store);
    expect(w.rows.has(B)).toBe(false);
    expect(w.rows.get(A)).toMatchObject({ email: SINK, status: "confirmed" });
    expect((await deleteRecipient(actor("nobody"), w.store)).status).toBe(404);
    expect(w.rows.has(A)).toBe(true);
  });
  it("a link signed for clinic A does nothing to clinic B, even with the same address", async () => {
    const w = world({ rows: [pending(A, SINK), pending(B, SINK)] });
    const sig = recipientToken(A, SINK, SECRET).split(".")[1];
    for (const a of ["confirm", "stop"]) {
      const r = await handleRecipientLink({ method: "POST", url: `${BASE}/api/dentvideo/recipient/link?t=${B}.${sig}&a=${a}` }, { store: () => w.store, secret: SECRET, homeUrl: BASE, now: () => NOW });
      expect(r.status).toBe(400);
    }
    expect(w.rows.get(B)).toMatchObject({ status: "pending" });
    expect(w.rows.get(A)).toMatchObject({ status: "pending" });
  });
  it("GET before 0044 says not available; DELETE answers 503", async () => {
    const m = world({ missing: true });
    expect(await (await getRecipient(actor("owner-a"), m.store)).json()).toEqual({ recipient: null, available: false });
    expect((await deleteRecipient(actor("owner-a"), m.store)).status).toBe(503);
  });
});

describe("the links", () => {
  const link = (w: ReturnType<typeof world>, method: "GET" | "POST", action: string, token = recipientToken(A, SINK, SECRET), over: { now?: Date; secret?: string | null; accept?: string } = {}) =>
    handleRecipientLink(
      { method, url: `${BASE}/api/dentvideo/recipient/link?t=${encodeURIComponent(token)}&a=${action}`, accept: over.accept ?? (method === "POST" ? "text/html" : null) },
      { store: () => w.store, secret: over.secret === undefined ? SECRET : over.secret, homeUrl: BASE, now: () => over.now ?? NOW },
    );

  it("GET shows a page with one button and changes nothing (a mail scanner cannot confirm or stop)", async () => {
    const w = world({ rows: [pending()] });
    const c = await link(w, "GET", "confirm");
    expect(c.status).toBe(200);
    expect(c.body).toContain('<form method="post"');
    expect(c.body).toContain("Smile &amp; Co");
    const s = await link(w, "GET", "stop");
    expect(s.body).toContain("Stop these emails?");
    expect(w.rows.get(A)).toEqual(pending());
  });

  it("POST confirm: the address is confirmed; a second press says so again", async () => {
    const w = world({ rows: [pending()] });
    const r = await link(w, "POST", "confirm");
    expect(r.status).toBe(200);
    expect(r.body).toContain("Confirmed");
    expect(w.rows.get(A)).toMatchObject({ status: "confirmed", confirmed_at: NOW.toISOString() });
    expect((await link(w, "POST", "confirm")).body).toContain("Confirmed");
    expect((await link(w, "GET", "confirm")).body).not.toContain("<form");
  });

  it("POST stop deletes the address, pending or confirmed; a mail client's one-click POST gets plain text", async () => {
    for (const row of [pending(), confirmed()]) {
      const w = world({ rows: [row] });
      const r = await link(w, "POST", "stop", undefined, { accept: "*/*" });
      expect(r).toEqual({ status: 200, contentType: "text/plain", body: "stopped" });
      expect(w.rows.has(A)).toBe(false);
      // The link is dead afterwards.
      expect((await link(w, "POST", "stop")).status).toBe(400);
    }
  });

  it("a confirmation link older than the limit has expired and confirms nothing; the stop link still works", async () => {
    const w = world({ rows: [pending(A, SINK, "2026-11-20T10:00:00Z")] });
    const r = await link(w, "POST", "confirm");
    expect(r.status).toBe(410);
    expect(r.body).toContain("This link has expired");
    expect(w.rows.get(A)?.status).toBe("pending");
    expect((await link(w, "POST", "stop")).status).toBe(200);
    expect(w.rows.has(A)).toBe(false);
  });

  it("forged, malformed, unknown action, no secret, no row, a changed address: invalid, and nothing changes", async () => {
    const w = world({ rows: [pending(A, SINK2)] });
    const good = recipientToken(A, SINK2, SECRET);
    const tries: [string, string, { secret?: string | null }?][] = [
      [recipientToken(A, SINK2, "wrong-secret"), "confirm"],
      [recipientToken(A, SINK, SECRET), "confirm"], // signed for the address before the change
      ["garbage", "confirm"],
      [good, "delete"],
      [good, ""],
      [good, "confirm", { secret: null }],
      [recipientToken(B, SINK2, SECRET), "stop"], // no row for B
    ];
    for (const [t, a, o] of tries) {
      const r = await link(w, "POST", a, t, o);
      expect(r.status, `${t} ${a}`).toBe(400);
      expect(r.body).toContain("This link no longer works");
    }
    expect(w.rows.get(A)).toEqual(pending(A, SINK2));
  });

  it("the address was changed between the page and the button: nothing is confirmed", async () => {
    const w = world({ rows: [pending()] });
    const store: RecipientStore = { ...w.store, confirm: async () => false };
    const r = await handleRecipientLink({ method: "POST", url: `${BASE}/x?t=${recipientToken(A, SINK, SECRET)}&a=confirm`, accept: "text/html" }, { store: () => store, secret: SECRET, homeUrl: BASE, now: () => NOW });
    expect(r.status).toBe(400);
  });

  it("a database failure is an error page (503), never a false 'confirmed' or 'stopped'", async () => {
    const boom: RecipientStore = { ...world().store, get: async () => Promise.reject(new Error("timeout")) };
    for (const a of ["confirm", "stop"]) {
      const r = await handleRecipientLink({ method: "POST", url: `${BASE}/x?t=${recipientToken(A, SINK, SECRET)}&a=${a}`, accept: "text/html" }, { store: () => boom, secret: SECRET, homeUrl: BASE });
      expect(r.status).toBe(503);
      expect(r.body).toContain("Something went wrong");
    }
  });

  it("the page is in the clinic's language once the clinic is known", async () => {
    const w = world({ rows: [pending(B, SINK)] });
    const r = await link(w, "GET", "confirm", recipientToken(B, SINK, SECRET));
    expect(r.body).toContain('lang="de"');
    expect(r.body).toContain("Zahnarztpraxis Nord");
  });
});

describe("the words, in all eight languages", () => {
  const leaves = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(leaves));
  const keys = (o: unknown, p = ""): string[] => (typeof o === "string" ? [p] : Object.entries(o as object).flatMap(([k, v]) => keys(v, `${p}.${k}`)));
  const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

  it("every language has every line, translated, with the same placeholders as English", () => {
    const en = RECIPIENT_TEXT.en;
    for (const l of LOCALES) {
      const t = RECIPIENT_TEXT[l];
      expect(keys(t), l).toEqual(keys(en));
      const a = leaves(t);
      const b = leaves(en);
      a.forEach((s, i) => {
        expect(s.trim(), `${l} ${keys(en)[i]}`).not.toBe("");
        expect(tokens(s), `${l} ${keys(en)[i]}`).toBe(tokens(b[i]));
        if (l !== "en" && b[i].length > 12) expect(s, `${l} ${keys(en)[i]}`).not.toBe(b[i]);
      });
    }
  });

  it("promises nothing and pushes no one: no outcome, discount or urgency words, no em dash", () => {
    for (const l of LOCALES) for (const s of leaves(RECIPIENT_TEXT[l])) expect(s, l).not.toMatch(/—|%|guarantee|garant|free\b|gratis|ücretsiz|discount|rabatt|indirim|hurry|last chance|more patients|mehr patienten|daha fazla hasta/i);
  });

  it("the confirmation email renders in every language with both links, the days and the clinic's name; right-to-left for Arabic", () => {
    for (const l of LOCALES) {
      const m = recipientConfirmEmail({ language: l, clinicName: "Smile & Co", confirmUrl: `${BASE}/c`, stopUrl: `${BASE}/s` });
      expect(m.text, l).toContain(`${BASE}/c`);
      expect(m.text, l).toContain(`${BASE}/s`);
      expect(m.text, l).toContain("Smile & Co");
      expect(m.text, l).toContain(String(CONFIRM_TTL_DAYS));
      expect(m.text, l).not.toMatch(/\{\w+\}/);
      expect(m.html, l).not.toMatch(/\{\w+\}/);
      expect(m.subject, l).toContain("Smile & Co");
    }
    expect(recipientConfirmEmail({ language: "ar", clinicName: "X", confirmUrl: `${BASE}/c`, stopUrl: `${BASE}/s` }).html).toContain('dir="rtl"');
  });

  it("every page state renders in every language, escapes the clinic's name, and has a button only where it asks", () => {
    for (const l of LOCALES) {
      for (const state of ["confirmAsk", "confirmed", "stopAsk", "stopped", "invalid", "expired", "error"] as const) {
        const h = recipientPage({ language: l, state, clinicName: '<script>"x"</script>', homeUrl: BASE, action: "/api/dentvideo/recipient/link?t=x&a=stop" });
        expect(h, `${l} ${state}`).not.toContain("<script>");
        expect(h, `${l} ${state}`).not.toMatch(/\{\w+\}/);
        expect(h.includes("<form"), `${l} ${state}`).toBe(state === "confirmAsk" || state === "stopAsk");
        expect(h).toContain(`lang="${l}"`);
      }
    }
  });
});
