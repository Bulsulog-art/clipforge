import { describe, expect, it } from "vitest";
import { ImageFetchError, checkImageUrl, fetchImageSafely, isBlockedAddress } from "./safe-image-fetch";
import { agentActor } from "./agent-auth";
import { parseDemoInput } from "./demos";

/**
 * Security round 2026-11-29 (night): the agent demo route (PR #237) and its
 * logo fetch, attacked with the forms that usually slip past SSRF filters.
 * These passed before any change; they pin "checked and found safe" so the
 * next round does not have to redo them (docs/SECURITY.md).
 */

const neverConnect = async () => {
  throw new Error("transport must not be reached");
};

describe("security: logo fetch refuses obfuscated private addresses", () => {
  it.each([
    "https://2130706433/logo.png", // decimal 127.0.0.1
    "https://0x7f000001/logo.png", // hex
    "https://0177.0.0.1/logo.png", // octal
    "https://127.1/logo.png", // short form
    "https://[::ffff:127.0.0.1]/logo.png", // mapped, normalised to ::ffff:7f00:1
    "https://[::ffff:a9fe:a9fe]/logo.png", // mapped metadata address
    "https://[0:0:0:0:0:ffff:10.0.0.1]/logo.png",
    "https://[::1]/logo.png",
    "https://[fd00::1]/logo.png",
    "https://[64:ff9b::a9fe:a9fe]/logo.png", // NAT64 of 169.254.169.254
    "https://[2002:7f00:1::]/logo.png", // 6to4
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://LOCALHOST/logo.png",
    "https://foo.localhost/logo.png",
  ])("%s", (url) => {
    expect(() => checkImageUrl(url)).toThrow(ImageFetchError);
  });

  it("a trailing-dot or rebinding name that resolves to loopback is refused at the address check, before any connection", async () => {
    for (const url of ["https://localhost./logo.png", "https://rebind.example/logo.png"]) {
      await expect(fetchImageSafely(url, { resolve: async () => ["127.0.0.1"], transport: neverConnect })).rejects.toMatchObject({ code: "blocked" });
      await expect(fetchImageSafely(url, { resolve: async () => ["::ffff:7f00:1"], transport: neverConnect })).rejects.toMatchObject({ code: "blocked" });
    }
  });

  it("credentials, other ports and other schemes never reach the resolver", () => {
    for (const url of ["https://user:pw@example.com/x.png", "https://example.com:8443/x.png", "http://example.com/x.png", "file:///etc/passwd", "gopher://example.com/"]) {
      expect(() => checkImageUrl(url), url).toThrow(ImageFetchError);
    }
  });

  it("unparseable answers count as blocked", () => {
    for (const ip of ["", "not-an-ip", "999.1.1.1", "1.2.3"]) expect(isBlockedAddress(ip), ip).toBe(true);
  });
});

describe("security: agent token", () => {
  const env = { DENTVIDEO_AGENT_TOKEN: "a".repeat(40), DENTVIDEO_AGENT_USER_ID: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d" };
  it("refuses Basic auth, a token split by a comma, a second token and a header with a line break", () => {
    for (const h of [`Basic ${"a".repeat(40)}`, `Bearer ${"a".repeat(40)},x`, `Bearer ${"a".repeat(40)} ${"a".repeat(40)}`, `Bearer\n${"a".repeat(40)}x`, `Bearer ${"a".repeat(39)}`]) {
      expect(agentActor(h, env), JSON.stringify(h)).toBeNull();
    }
  });
});

describe("security: demo text fields", () => {
  it("strips markup and control characters from what the public page shows", () => {
    const r = parseDemoInput({ clinicName: '<img src=x onerror=alert(1)>Clinic\r\nBcc: x@y', city: "<b>Izmir</b>", language: "en", campaign: "us-outbound" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.clinicName).not.toMatch(/[<>\r\n]/);
    expect(r.value.city).not.toMatch(/[<>]/);
  });

  it("refuses a javascript: or data: logo URL and a campaign tag with path characters", () => {
    expect(parseDemoInput({ clinicName: "C", language: "en", logoUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(parseDemoInput({ clinicName: "C", language: "en", logoUrl: "data:image/png;base64,AAAA" }).ok).toBe(false);
    expect(parseDemoInput({ clinicName: "C", language: "en", campaign: "../../admin" }).ok).toBe(false);
  });
});
