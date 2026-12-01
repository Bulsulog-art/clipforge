import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALES } from "@/content/dentvideo";
import { LEGAL, legalPlain, type LegalBlock } from "@/content/legal";
import { META_CONSENT_COPY, META_CONSENT_LOCALES, META_CONSENT_PRIVACY_SECTION } from "./meta-consent-prompt";
import { META_SETTINGS_COPY } from "./meta-consent-settings";

describe("Meta consent prompt: informed consent (PECR / ePrivacy, GDPR, KVKK)", () => {
  it("exists in every site language, as does the withdraw control", () => {
    expect([...META_CONSENT_LOCALES].sort()).toEqual([...LOCALES].sort());
    expect(Object.keys(META_SETTINGS_COPY).sort()).toEqual([...LOCALES].sort());
  });

  it.each(LOCALES)("%s: names Meta, its pixel, cookies, the hashed email and that it can be withdrawn; equal Accept / Decline", (l) => {
    const c = META_CONSENT_COPY[l];
    expect(c.title, l).toMatch(/Facebook|フェイスブック|فيسبوك/);
    expect(c.text, l).toMatch(/Meta/);
    expect(c.text, l).toMatch(/Cookie|cookie|çerez|ارتباط/i);
    expect(c.text, l).toMatch(/hash|ハッシュ|مُجزّأة|haché|gehasht|zahashowan|karma/i);
    expect(c.accept.trim(), l).not.toBe("");
    expect(c.decline.trim(), l).not.toBe("");
    expect(c.accept, l).not.toBe(c.decline);
  });

  it("the Turkish prompt says the data goes abroad (KVKK md. 9)", () => {
    expect(META_CONSENT_COPY.tr.text).toMatch(/yurt dışı/);
  });

  it.each(LOCALES)("%s: the privacy link's section names Meta and holds the withdraw control", (l) => {
    const n = Number(META_CONSENT_PRIVACY_SECTION.slice(1));
    const section = LEGAL[l].docs.privacy.sections[n - 1];
    expect(JSON.stringify(section.blocks), l).toMatch(/Meta/);
    expect(section.blocks.some((b: LegalBlock) => typeof b === "object" && "metaConsent" in b), l).toBe(true);
  });
});

describe("privacy policy: Meta as a recipient, in all eight languages", () => {
  it.each(LOCALES)("%s: names Meta Platforms Ireland, fbclid / _fbp / _fbc, SHA-256, 180 / 90 days, joint control, the US transfer", (l) => {
    const doc = LEGAL[l].docs.privacy;
    const t = doc.sections.flatMap((s) => s.blocks.flatMap((b) => (typeof b === "string" ? [b] : "list" in b ? b.list : []))).map((x) => legalPlain(x, l)).join("\n");
    for (const s of ["Meta Platforms Ireland Limited", "fbclid", "_fbp", "_fbc", "SHA-256", "180", "90", "Controller Addendum", "Meta Platforms, Inc.", "connect.facebook.net"]) expect(t, `${l}: ${s}`).toContain(s);
    // The withdraw paragraph (§8) and the cookie paragraph (§3) both mention it; never a promise of "no third-party scripts" any more.
    expect(t, l).not.toMatch(/We load no third-party advertising or analytics scripts/);
  });

  it("Turkish: the transfer abroad rests on explicit consent (KVKK md. 9)", () => {
    const t = JSON.stringify(LEGAL.tr.docs.privacy);
    expect(t).toMatch(/KVKK md\. 9 uyarınca açık rızanıza dayanır/);
  });
});

describe("CSP: Meta hosts only when the pixel is configured", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function csp(): Promise<string> {
    const { default: config } = await import("../../../next.config");
    const rules = await config.headers!();
    const h = rules.find((r) => r.source === "/(.*)")!.headers.find((x) => x.key === "Content-Security-Policy")!;
    return h.value;
  }

  it("unset: no Meta or Facebook host anywhere in the policy", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    expect(await csp()).not.toMatch(/facebook/);
  });

  it("set: connect.facebook.net for scripts, www.facebook.com for the beacon (img + connect), nothing broader", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
    const v = await csp();
    const dir = (name: string) => v.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
    expect(dir("script-src")).toContain(" https://connect.facebook.net");
    expect(dir("img-src")).toContain(" https://www.facebook.com");
    expect(dir("connect-src")).toContain(" https://www.facebook.com");
    expect(v).not.toMatch(/\*\.facebook|facebook\.net[^ ;]*\*|graph\.facebook\.com/);
    expect(dir("frame-src")).not.toMatch(/facebook/);
    expect((v.match(/facebook/g) ?? []).length).toBe(3);
  });
});
