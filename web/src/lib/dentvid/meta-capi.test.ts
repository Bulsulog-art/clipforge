import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { buildMetaEvent, hashEmail, metaCapiConfig, normaliseEmail, purchaseEventId, sendMetaEvents } from "./meta-capi";

const config = { pixelId: "123456789012345", token: "secret-token-xyz", version: "v24.0" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

afterEach(() => vi.restoreAllMocks());

describe("Meta Conversions API", () => {
  it("is off unless both the pixel id and the token are set", () => {
    expect(metaCapiConfig({})).toBeNull();
    expect(metaCapiConfig({ NEXT_PUBLIC_META_PIXEL_ID: "123456789012345" })).toBeNull();
    expect(metaCapiConfig({ META_CAPI_TOKEN: "t" })).toBeNull();
    expect(metaCapiConfig({ NEXT_PUBLIC_META_PIXEL_ID: "abc", META_CAPI_TOKEN: "t" })).toBeNull();
    expect(metaCapiConfig({ NEXT_PUBLIC_META_PIXEL_ID: "123456789012345", META_CAPI_TOKEN: "t" })).toEqual({ pixelId: "123456789012345", token: "t", version: "v24.0" });
    expect(metaCapiConfig({ NEXT_PUBLIC_META_PIXEL_ID: "123456789012345", META_CAPI_TOKEN: "t", META_TEST_EVENT_CODE: "TEST123" })?.testEventCode).toBe("TEST123");
  });

  it("hashes the normalised email (trimmed, lower case) with SHA-256; never sends it in plain text", () => {
    expect(normaliseEmail("  Dr.Smile@Clinic.Example ")).toBe("dr.smile@clinic.example");
    expect(hashEmail("  Dr.Smile@Clinic.Example ")).toBe(sha("dr.smile@clinic.example"));
    expect(hashEmail("dr.smile@clinic.example")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEmail("")).toBeNull();
    expect(hashEmail(null)).toBeNull();
    const e = buildMetaEvent({ name: "CompleteRegistration", eventId: "abcdefgh-1", time: 1764500000.7, sourceUrl: "https://dentvideo.com/start", email: "Dr@X.Example" });
    expect(JSON.stringify(e)).not.toMatch(/x\.example/i);
    expect(e.user_data.em).toEqual([sha("dr@x.example")]);
  });

  it("payload shape: one event, website source, the dedup id, value + currency only when given; no IP, no name", () => {
    const e = buildMetaEvent({
      name: "Purchase",
      eventId: "dvpay-abc12345",
      time: 1764500000,
      sourceUrl: "https://dentvideo.com/app",
      email: "a@b.example",
      fbc: "fb.1.1764500000000.IwAR2F4dbP0l7Mn1",
      fbp: "fb.1.1764500000000.1116446470",
      userAgent: "Mozilla/5.0",
      value: 49,
      currency: "USD",
    });
    expect(e).toEqual({
      event_name: "Purchase",
      event_time: 1764500000,
      event_id: "dvpay-abc12345",
      action_source: "website",
      event_source_url: "https://dentvideo.com/app",
      user_data: { em: [sha("a@b.example")], fbc: "fb.1.1764500000000.IwAR2F4dbP0l7Mn1", fbp: "fb.1.1764500000000.1116446470", client_user_agent: "Mozilla/5.0" },
      custom_data: { value: 49, currency: "USD" },
    });
    expect(Object.keys(e.user_data).sort()).toEqual(["client_user_agent", "em", "fbc", "fbp"]);
    const lead = buildMetaEvent({ name: "Lead", eventId: "abcdefgh-2", time: 1, sourceUrl: "https://dentvideo.com/" });
    expect(lead.user_data).toEqual({});
    expect(lead).not.toHaveProperty("custom_data");
  });

  it("the purchase event id is stable per clinic (webhook replays dedupe) and different between clinics; not the clinic id", () => {
    const a = purchaseEventId("11111111-1111-4111-8111-111111111111");
    expect(a).toBe(purchaseEventId("11111111-1111-4111-8111-111111111111"));
    expect(a).not.toBe(purchaseEventId("22222222-2222-4222-8222-222222222222"));
    expect(a).toMatch(/^dvpay-[0-9a-f]{32}$/);
    expect(a).not.toContain("1111");
  });

  it("sends to the pixel's events endpoint with the token in the body; 'off' without config", async () => {
    const f = vi.fn(async () => new Response('{"events_received":1}', { status: 200 }));
    const e = buildMetaEvent({ name: "Lead", eventId: "abcdefgh-3", time: 1, sourceUrl: "https://dentvideo.com/" });
    expect(await sendMetaEvents([e], { config: null, fetchImpl: f })).toBe("off");
    expect(f).not.toHaveBeenCalled();
    expect(await sendMetaEvents([e], { config, fetchImpl: f })).toBe("sent");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v24.0/123456789012345/events");
    expect(JSON.parse(String(init.body))).toEqual({ data: [e], access_token: "secret-token-xyz" });
  });

  it("failure path: an API error or a network error is 'failed', never thrown, and the token is never logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const e = buildMetaEvent({ name: "Lead", eventId: "abcdefgh-4", time: 1, sourceUrl: "https://dentvideo.com/" });
    const bad = vi.fn(async () => new Response('{"error":{"message":"bad token secret-token-xyz"}}', { status: 400 }));
    expect(await sendMetaEvents([e], { config, fetchImpl: bad })).toBe("failed");
    const boom = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    expect(await sendMetaEvents([e], { config, fetchImpl: boom })).toBe("failed");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret-token-xyz");
  });
});
