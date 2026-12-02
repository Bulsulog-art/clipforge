import { describe, expect, it } from "vitest";
import {
  META_CLICK_KEY,
  META_CLICK_TTL_MS,
  META_CONSENT_KEY,
  META_CONSENT_TTL_MS,
  fbcOf,
  fbclidFrom,
  metaAllowedPath,
  metaConsentGranted,
  metaCspHosts,
  metaPixelId,
  clearMetaWithdrawalPending,
  metaWithdrawalPending,
  readMetaClick,
  readMetaConsent,
  storeMetaClick,
  validConsent,
  validMetaSignal,
  writeMetaConsent,
  writeMetaWithdrawal,
} from "./meta-ads";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

const FBCLID = "IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk";

describe("Meta config: env unset means everything off", () => {
  it("accepts only a numeric pixel id", () => {
    expect(metaPixelId(undefined)).toBeNull();
    expect(metaPixelId("")).toBeNull();
    expect(metaPixelId("  ")).toBeNull();
    expect(metaPixelId("abc123")).toBeNull();
    expect(metaPixelId("123'); alert(1);//")).toBeNull();
    expect(metaPixelId(" 123456789012345 ")).toBe("123456789012345");
  });

  it("CSP: no Meta host without a pixel id; with one, only the script host and the beacon host", () => {
    expect(metaCspHosts(undefined)).toEqual({ script: "", img: "", connect: "" });
    expect(metaCspHosts("not-a-number")).toEqual({ script: "", img: "", connect: "" });
    expect(metaCspHosts("123456789012345")).toEqual({ script: "https://connect.facebook.net", img: "https://www.facebook.com", connect: "https://www.facebook.com" });
  });
});

describe("Meta consent and click storage", () => {
  it("reads fbclid from the landing URL; rejects junk", () => {
    expect(fbclidFrom(`?fbclid=${FBCLID}&utm_source=facebook`)).toBe(FBCLID);
    expect(fbclidFrom("?fbclid=<script>")).toBeNull();
    expect(fbclidFrom("?fbclid=abc")).toBeNull();
    expect(fbclidFrom("?gclid=TEST123")).toBeNull();
    expect(fbcOf({ fbclid: FBCLID, at: 1764500000000 })).toBe(`fb.1.1764500000000.${FBCLID}`);
  });

  it("keeps a click only after Accept; a decline drops it; both expire (click 90 days, answer 180 days)", () => {
    const s = memory();
    const now = Date.now();
    storeMetaClick({ fbclid: FBCLID, at: now }, s, now);
    expect(s.m.has(META_CLICK_KEY)).toBe(false); // no consent yet: nothing kept
    expect(metaConsentGranted(s, now)).toBe(false);

    writeMetaConsent("granted", s, now);
    storeMetaClick({ fbclid: FBCLID, at: now }, s, now);
    expect(readMetaClick(s, now)).toEqual({ fbclid: FBCLID, at: now });
    expect(metaConsentGranted(s, now)).toBe(true);

    expect(readMetaClick(s, now + META_CLICK_TTL_MS + 1)).toBeNull();
    expect(s.m.has(META_CLICK_KEY)).toBe(false); // expired: removed

    storeMetaClick({ fbclid: FBCLID, at: now }, s, now);
    writeMetaConsent("denied", s, now);
    expect(s.m.has(META_CLICK_KEY)).toBe(false);
    expect(readMetaConsent(s, now)?.v).toBe("denied");
    expect(metaConsentGranted(s, now)).toBe(false);

    writeMetaConsent("granted", s, now);
    expect(metaConsentGranted(s, now + META_CONSENT_TTL_MS + 1)).toBe(false);
    s.m.set(META_CONSENT_KEY, '{"v":"yes","at":1}');
    expect(readMetaConsent(s, now)).toBeNull();
  });

  it("a withdrawal is kept as 'denied' plus a mark for the account until the account has it (security round 2026-12-02 M3b)", () => {
    const s = memory();
    const now = Date.now();
    writeMetaConsent("granted", s, now);
    storeMetaClick({ fbclid: FBCLID, at: now }, s, now);
    expect(metaWithdrawalPending(s, now)).toBe(false);
    writeMetaWithdrawal(s, now);
    expect(readMetaConsent(s, now)).toEqual({ v: "denied", at: now, w: true });
    expect(metaConsentGranted(s, now)).toBe(false);
    expect(metaWithdrawalPending(s, now)).toBe(true);
    expect(s.m.has(META_CLICK_KEY)).toBe(false);
    clearMetaWithdrawalPending(s, now);
    expect(readMetaConsent(s, now)).toEqual({ v: "denied", at: now });
    expect(metaWithdrawalPending(s, now)).toBe(false);
    // A plain Decline is not a withdrawal; a new Accept replaces the mark; the mark expires with the answer.
    writeMetaConsent("denied", s, now);
    expect(metaWithdrawalPending(s, now)).toBe(false);
    writeMetaWithdrawal(s, now);
    expect(metaWithdrawalPending(s, now + META_CONSENT_TTL_MS + 1)).toBe(false);
    writeMetaWithdrawal(s, now);
    writeMetaConsent("granted", s, now);
    expect(metaWithdrawalPending(s, now)).toBe(false);
  });

  it("the mark only rides on a 'denied' answer and must be exactly true", () => {
    const now = Date.now();
    expect(validConsent({ v: "granted", at: now, w: true }, now)).toEqual({ v: "granted", at: now });
    expect(validConsent({ v: "denied", at: now, w: "yes" }, now)).toEqual({ v: "denied", at: now });
    expect(validConsent({ v: "denied", at: now, w: true }, now)).toEqual({ v: "denied", at: now, w: true });
  });

  it("never loads on signed-in or per-clinic pages", () => {
    for (const p of ["/", "/tr", "/de/examples", "/start", "/privacy", "/tr/privacy", "/ad-checker", "/de", "/dentvideo", "/dentvideo/tr", "/guides/x", "/videos/y"]) expect(metaAllowedPath(p), p).toBe(true);
    for (const p of ["/app", "/app/settings", "/dentvideo/app", "/admin/ads", "/approve/abc", "/d/tok123", "/tr/d/tok123", "/dentvideo/ja/d/x", "/post/1", "/reset", "/dev/app", "/preview-demo", "/verify-email"]) expect(metaAllowedPath(p), p).toBe(false);
  });

  it("a posted signal needs consent and a valid event id; malformed Meta ids are dropped", () => {
    expect(validMetaSignal(null)).toBeNull();
    expect(validMetaSignal({ consent: "denied", eventId: "abcdefgh1" })).toBeNull();
    expect(validMetaSignal({ eventId: "abcdefgh1" })).toBeNull();
    expect(validMetaSignal({ consent: "granted", eventId: "<x>" })).toBeNull();
    expect(validMetaSignal({ consent: "granted", eventId: "abcdefgh1", fbc: "fb.1.1.x", fbp: "javascript:1", email: "a@b.c" })).toEqual({ consent: "granted", eventId: "abcdefgh1" });
    const fbc = `fb.1.1764500000000.${FBCLID}`;
    expect(validMetaSignal({ consent: "granted", eventId: "abcdefgh1", fbc, fbp: "fb.1.1764500000000.1116446470" })).toEqual({ consent: "granted", eventId: "abcdefgh1", fbc, fbp: "fb.1.1764500000000.1116446470" });
  });
});
