import { describe, expect, it } from "vitest";
import { MemoryKv, VERIFY_RULES, checkCode, issueCode } from "./verify-email";
import { LIMITS, MemoryStore, checkAll, clientIp } from "@/lib/rate-limit";

// Security round night 3 (docs/SECURITY.md "Round night 3"). Each test here failed before its fix.

const USER = "7d1c6a0e-3b2f-4e5d-9a8b-1c2d3e4f5a6b";
const SECRET = "test-secret";
const T0 = Date.parse("2026-11-30T10:00:00Z");

describe("S1 email code: the five-try limit holds under concurrent guesses", () => {
  it("security: 40 wrong guesses sent at once count as 40 tries, and the right code no longer works", async () => {
    const kv = new MemoryKv(() => T0);
    await issueCode(kv, { userId: USER, email: "dr@clinic.example", secret: SECRET, now: T0, rand: () => 424242 });
    const guess = (code: string) => checkCode(kv, { userId: USER, email: "dr@clinic.example", code, secret: SECRET, now: T0 + 1000 });
    // Each request reads the record, compares, then writes attempts + 1: in parallel they all read 0.
    const wrong = await Promise.all(Array.from({ length: 40 }, (_, i) => guess(String(100000 + i))));
    const accepted = wrong.filter((r) => r.ok === false && r.reason === "wrong").length;
    expect(accepted).toBeLessThanOrEqual(VERIFY_RULES.maxAttempts - 1);
    expect(await guess("424242")).toMatchObject({ ok: false });
  });

  it("security: a right guess inside a parallel burst works only within the first five tries", async () => {
    const kv = new MemoryKv(() => T0);
    await issueCode(kv, { userId: USER, email: "dr@clinic.example", secret: SECRET, now: T0, rand: () => 777777 });
    const guess = (code: string) => checkCode(kv, { userId: USER, email: "dr@clinic.example", code, secret: SECRET, now: T0 + 1000 });
    // Nine wrong guesses, then the right one, all at once: the right one is the tenth try.
    const burst = await Promise.all([...Array.from({ length: 9 }, (_, i) => guess(String(200000 + i))), guess("777777")]);
    expect(burst.some((r) => r.ok)).toBe(false);
  });

  it("the normal path is unchanged: four misses leave one try, a new code starts a fresh count", async () => {
    let now = T0;
    const kv = new MemoryKv(() => now);
    await issueCode(kv, { userId: USER, email: "dr@clinic.example", secret: SECRET, now, rand: () => 111111 });
    const guess = (code: string) => checkCode(kv, { userId: USER, email: "dr@clinic.example", code, secret: SECRET, now });
    for (let i = 1; i <= 4; i++) expect(await guess(`00000${i}`)).toEqual({ ok: false, reason: "wrong", attemptsLeft: VERIFY_RULES.maxAttempts - i });
    expect(await guess("111111")).toEqual({ ok: true });
    now += 61_000;
    await issueCode(kv, { userId: USER, email: "dr@clinic.example", secret: SECRET, now, rand: () => 222222 });
    expect(await guess("000009")).toEqual({ ok: false, reason: "wrong", attemptsLeft: 4 });
    expect(await guess("222222")).toEqual({ ok: true });
  });
});

describe("S2 per-IP rate limits: the bucket is the address our proxy saw, not one the client names", () => {
  // Traefik with forwardedHeaders.insecure (or a broad trustedIPs) keeps a client-sent X-Real-Ip and the
  // client's X-Forwarded-For list, and appends the real peer address last (lib/dentvid/geo-ip.ts).
  const spoofed = (fake: string, real = "198.51.100.7") => new Headers({ "x-real-ip": fake, "x-forwarded-for": `${fake}, ${real}` });

  it("security: a client-chosen X-Real-Ip does not choose the bucket when the proxy appended the real address", () => {
    expect(clientIp(spoofed("203.0.113.1"), {})).toBe("198.51.100.7");
    expect(clientIp(spoofed("203.0.113.2"), {})).toBe("198.51.100.7");
  });

  it("security: rotating X-Real-Ip does not get past the app's sign-in limit per IP", async () => {
    const store = new MemoryStore();
    let allowed = 0;
    for (let i = 0; i < 40; i++) {
      const ip = clientIp(spoofed(`203.0.113.${i + 1}`), {});
      if ((await checkAll(store, [{ key: `rl:msignin:ip:${ip}`, rule: LIMITS.mobileSignInIp }])).ok) allowed++;
    }
    expect(allowed).toBe(LIMITS.mobileSignInIp.limit);
  });

  it("the default setup (proxy sets both headers to the peer) and a run without a proxy are unchanged", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.7", "x-forwarded-for": "198.51.100.7" }), {})).toBe("198.51.100.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.7" }), {})).toBe("198.51.100.7");
    expect(clientIp(new Headers({}), {})).toBe("unknown");
    expect(clientIp(new Headers({ "cf-connecting-ip": "192.0.2.5", "x-forwarded-for": "172.70.0.1" }), { TRUST_CF_CONNECTING_IP: "1" })).toBe("192.0.2.5");
  });
});
