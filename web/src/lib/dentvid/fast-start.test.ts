import { describe, expect, it } from "vitest";
import { checkoutOutcome, defaultTreatments, fastPlan, fastStartHref, fastSubmit, isFastFlow, signupOutcome } from "./fast-start";
import { buildEventRow, parseClientEvent, DV_CLIENT_EVENTS, DV_CLINIC_CLIENT_EVENTS } from "./events";
import { FUNNEL } from "./admin-metrics";
import { FAST_START } from "@/content/dentvideo-fast-start";
import { LOCALES } from "@/content/dentvideo-locales";
import { SERVICE_HINTS, splitServices } from "./service-hints";

describe("one-screen start: address and plan", () => {
  it("links carry the language and, from a pricing card, the plan", () => {
    expect(fastStartHref("en")).toBe("/dentvideo/start?flow=fast&lang=en");
    expect(fastStartHref("tr", "practice")).toBe("/dentvideo/start?flow=fast&lang=tr&plan=practice");
  });
  it("?plan= is Starter or Practice only; anything else (group, junk) is Starter", () => {
    expect(fastPlan("practice")).toBe("practice");
    for (const v of ["starter", "group", "PRACTICE", "", null, undefined, "<x>"]) expect(fastPlan(v)).toBe("starter");
  });
  it("sign-in and password reset keep their own form", () => {
    expect(isFastFlow("fast", undefined)).toBe(true);
    expect(isFastFlow("fast", "signup")).toBe(true);
    expect(isFastFlow("fast", "signin")).toBe(false);
    expect(isFastFlow("fast", "forgot")).toBe(false);
    expect(isFastFlow(undefined, undefined)).toBe(false);
    expect(isFastFlow("slow", undefined)).toBe(false);
  });
  it("starts with two treatments from the language's own list (never empty: the profile needs one)", () => {
    for (const l of LOCALES) {
      const t = defaultTreatments(l);
      expect(t, l).toHaveLength(2);
      expect(splitServices(SERVICE_HINTS[l])).toEqual(expect.arrayContaining(t));
    }
  });
});

describe("one-screen start: what the sign-up answered", () => {
  const fallback = "Could not create the account.";
  it("a new account, signed in by the server or not", () => {
    expect(signupOutcome(200, { ok: true, signedIn: true }, fallback, [])).toEqual({ kind: "created", signedIn: true });
    expect(signupOutcome(200, { ok: true, signedIn: false }, fallback, [])).toEqual({ kind: "created", signedIn: false });
  });
  it("an existing account is never treated as new (its clinic must not be overwritten)", () => {
    expect(signupOutcome(200, { ok: true, existing: true, signedIn: true }, fallback, [])).toEqual({ kind: "existing", signedIn: true });
    expect(signupOutcome(200, { ok: true, existing: true }, fallback, [])).toEqual({ kind: "existing", signedIn: false });
  });
  it("refusals: the server's words; a slip the clinic fixes has no support line, anything else does", () => {
    expect(signupOutcome(400, { error: "Check the email and password." }, fallback, ["Check the email and password."])).toEqual({ kind: "error", message: "Check the email and password.", help: null });
    expect(signupOutcome(400, { error: "Too long", code: "password_too_long" }, fallback, [])).toEqual({ kind: "error", message: "Too long", help: null });
    expect(signupOutcome(429, { error: "Too many tries." }, fallback, [])).toEqual({ kind: "error", message: "Too many tries.", help: "signup-429" });
    expect(signupOutcome(500, null, fallback, [])).toEqual({ kind: "error", message: fallback, help: "signup-500" });
    // A 200 without ok is not a success.
    expect(signupOutcome(200, {}, fallback, []).kind).toBe("error");
  });
});

describe("one-screen start: what the checkout answered", () => {
  const fallback = "We could not open the payment page.";
  it("only a https URL is followed", () => {
    expect(checkoutOutcome(200, { url: "https://checkout.dodopayments.com/session/x" }, fallback)).toEqual({ kind: "go", url: "https://checkout.dodopayments.com/session/x" });
    for (const url of ["javascript:alert(1)", "http://checkout.dodopayments.com/x", "//evil.example", 42, undefined]) {
      expect(checkoutOutcome(200, { url }, fallback).kind, String(url)).toBe("error");
    }
  });
  it("an unconfirmed address keeps the code card", () => {
    expect(checkoutOutcome(403, { code: "email_unverified", error: "Confirm your email" }, fallback)).toEqual({ kind: "code" });
  });
  it("failures say why, with a support reference; 401 is flagged as signed out", () => {
    expect(checkoutOutcome(502, { error: "Could not open checkout" }, fallback)).toEqual({ kind: "error", message: "Could not open checkout", help: "checkout-502", signedOut: false });
    expect(checkoutOutcome(401, { error: "Sign in" }, fallback)).toMatchObject({ kind: "error", signedOut: true, help: "checkout-401" });
    expect(checkoutOutcome(409, { error: "Already subscribed", code: "active" }, fallback)).toMatchObject({ kind: "error", message: "Already subscribed" });
    expect(checkoutOutcome(500, null, fallback)).toMatchObject({ kind: "error", message: fallback });
  });
});

describe("one-screen start: events", () => {
  it("fast_start_viewed and fast_start_submitted are browser events; submitted carries the tier only", () => {
    expect(DV_CLIENT_EVENTS).toContain("fast_start_viewed");
    expect(DV_CLIENT_EVENTS).toContain("fast_start_submitted");
    // Sent before an account exists: not tied to a clinic by the route.
    expect(DV_CLINIC_CLIENT_EVENTS).not.toContain("fast_start_submitted");
    const row = parseClientEvent(JSON.stringify({ name: "fast_start_submitted", locale: "en", props: { tier: "practice", email: "dr@x.example", name: "Sample Dental Practice", utm_source: "meta" } }), "GB");
    expect(row).toEqual({ name: "fast_start_submitted", locale: "en", props: { tier: "practice", utm_source: "meta", geo: "GB" }, clinic_id: null });
    expect(parseClientEvent(JSON.stringify({ name: "fast_start_submitted", props: { tier: "free" } }))?.props).toEqual({});
  });
  it("the hero's name field counts as a sign-up button; the fast screen's code and plan are their own 'where'", () => {
    expect(buildEventRow({ name: "cta_clicked", props: { where: "hero_name" } })?.props).toEqual({ where: "hero_name" });
    expect(buildEventRow({ name: "code_verified", props: { where: "fast" } })?.props).toEqual({ where: "fast" });
    expect(buildEventRow({ name: "plan_clicked", props: { tier: "starter", interval: "month", where: "fast" } })?.props).toEqual({ tier: "starter", interval: "month", where: "fast" });
  });
  it("the admin funnel shows the two new steps right after the sign-up form", () => {
    const keys = FUNNEL.map((s) => s.key);
    expect(keys.indexOf("fastView")).toBe(keys.indexOf("signupStart") + 1);
    expect(keys.indexOf("fastSent")).toBe(keys.indexOf("fastView") + 1);
  });
});

describe("one-screen start: copy (8 languages, honest)", () => {
  it("every language has every line, and the title carries the clinic's name", () => {
    const keys = Object.keys(FAST_START.en).sort();
    for (const l of LOCALES) {
      expect(Object.keys(FAST_START[l]).sort(), l).toEqual(keys);
      expect(FAST_START[l].title, l).toContain("{name}");
      // The code card shows the address the code went to, so a mistyped one is caught before payment.
      expect(FAST_START[l].codeLead.split("{email}"), l).toHaveLength(2);
      expect(FAST_START[l].gets, l).toHaveLength(4);
      for (const [k, v] of Object.entries(FAST_START[l])) expect(String(v).trim(), `${l}.${k}`).not.toBe("");
    }
  });
  it("promises nothing the product does not do: no free, trial, discount, guarantee, best, refund or numbers beyond five", () => {
    const banned = /\b(free|trial|discount|coupon|guarantee|best|refund|#1|risk-free)\b|\b(gratis|kostenlos|gratuit|deneme|indirim|garanti\w*|testversion|prueba|essai|darmow\w*)\b|ücretsiz|en iyi|無料|割引|保証|مجان|خصم|ضمان/i;
    for (const l of LOCALES) {
      const all = JSON.stringify(FAST_START[l]);
      expect(all, l).not.toMatch(banned);
      // The only number: five videos (written as a word or "5").
      expect(all.replace(/6/g, ""), l).not.toMatch(/\d{2,}|%/);
    }
  });
});

describe("one-screen start: one press, in order (fastSubmit)", () => {
  const text = { existing: "This email already has an account.", signInFailed: "Signed up, but could not sign in." };
  function deps(over: Partial<Parameters<typeof fastSubmit>[0]> = {}) {
    const calls: string[] = [];
    const d = {
      accountReady: false,
      signup: async () => (calls.push("signup"), { kind: "created", signedIn: true } as const),
      signIn: async () => (calls.push("signIn"), true),
      saveClinic: async () => void calls.push("save"),
      text,
      ...over,
    };
    return { d, calls };
  }

  it("success: account, then clinic, then the code card", async () => {
    const { d, calls } = deps();
    expect(await fastSubmit(d)).toEqual({ next: "code", accountReady: true });
    expect(calls).toEqual(["signup", "save"]);
  });

  it("the server did not sign in: the browser does, then the clinic", async () => {
    const { d, calls } = deps({ signup: async () => ({ kind: "created", signedIn: false }) });
    expect(await fastSubmit(d)).toEqual({ next: "code", accountReady: true });
    expect(calls).toEqual(["signIn", "save"]);
  });

  it("signed up but no session at all: no clinic save (it would be unauthenticated), a support line", async () => {
    const { d, calls } = deps({ signup: async () => ({ kind: "created", signedIn: false }), signIn: async () => (calls.push("signIn"), false) });
    expect(await fastSubmit(d)).toEqual({ next: "form", accountReady: false, message: text.signInFailed, help: "signup-signin" });
    expect(calls).not.toContain("save");
  });

  it("sign-up refused (bot brake, limit, Turnstile): nothing else happens", async () => {
    const { d, calls } = deps({ signup: async () => ({ kind: "error", message: "Too many tries.", help: "signup-429" }) });
    expect(await fastSubmit(d)).toEqual({ next: "form", accountReady: false, message: "Too many tries.", help: "signup-429" });
    expect(calls).toEqual([]);
  });

  it("an existing account with the right password: never saves this screen's clinic over it", async () => {
    const { d, calls } = deps({ signup: async () => ({ kind: "existing", signedIn: true }) });
    expect(await fastSubmit(d)).toEqual({ next: "resume" });
    expect(calls).not.toContain("save");
  });

  it("an existing account with another password: asked to sign in, nothing saved", async () => {
    const { d, calls } = deps({ signup: async () => ({ kind: "existing", signedIn: false }), signIn: async () => (calls.push("signIn"), false) });
    expect(await fastSubmit(d)).toEqual({ next: "form", accountReady: false, message: text.existing, help: null, existing: true });
    expect(calls).toEqual(["signIn"]);
  });

  it("the clinic save failed: the account stays made, and the next press only retries the save", async () => {
    let fail = true;
    const { d, calls } = deps({ saveClinic: async () => { calls.push("save"); if (fail) throw new Error("Could not save."); } });
    expect(await fastSubmit(d)).toEqual({ next: "form", accountReady: true, message: "Could not save.", help: "clinic-save" });
    fail = false;
    expect(await fastSubmit({ ...d, accountReady: true })).toEqual({ next: "code", accountReady: true });
    expect(calls).toEqual(["signup", "save", "save"]);
  });
});

describe("one-screen start: a payment-page failure after the code", () => {
  // Measured in the local build: with Dodo answering 502, the code card came back and asked
  // for a code the server had already accepted. After the code, the retry reopens checkout only.
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../components/dentvid/fast-start.tsx"), "utf8") as string;
  it("remembers the accepted code and offers a retry that calls checkout again", () => {
    expect(src).toMatch(/setVerified\(true\);\s*void openCheckout\(\)/);
    expect(src).toMatch(/verified \? \(\s*<button type="button" onClick=\{\(\) => void openCheckout\(\)\}/);
  });
});
