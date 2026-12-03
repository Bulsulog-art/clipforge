import { describe, expect, it } from "vitest";
import { isAllowedSourceUrl, isOwnedPath, isOwnedStoragePath, bearerEquals, normaliseSourceUrl } from "./security";
import { isYouTubeSourceUrl } from "./source-url";
// The worker's copy of the rule: what POST /api/jobs, "try again" and "remix" queue must pass it.
import { normaliseSourceUrl as workerNormaliseSourceUrl } from "../../../worker/src/lib/clipforge-ownership";

/**
 * Security round 2026-12-03, C2 (as reviewed). The host was read with this (WHATWG) parser and the
 * raw string went to yt-dlp, which reads it with Python's urlsplit. A backslash splits the two: in
 * `http://www.tiktok.com\@169.254.169.254/…` WHATWG sees host www.tiktok.com, Python sees a user
 * name `www.tiktok.com\` and connects to 169.254.169.254. POST /api/jobs accepted it from any free
 * account (one credit, refunded when the job failed).
 */
const REFUSED_LINKS = [
  // backslash-@: metadata address, loopback with a port, an internal host name (measured with yt-dlp 2026.11.23)
  "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/",
  "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4",
  "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4",
  "https://www.tiktok.com\\\\@10.0.0.5/",
  "https://www.tiktok.com/@a/video/1\\@127.0.0.1",
  // whitespace or a control character left inside after the ends are trimmed
  "https://www.tiktok.com/@a/video/1 --exec id",
  "https://www.tiktok.com\t@evil.example/",
  "https://www.tik\ntok.com/@a/video/1",
  "https://www.tiktok.com/@a/video/1\u0000",
  "https://www.tiktok.com/@a/\u0085video/1",
  // credentials and ports (the worker refused these already; POST /api/jobs did not)
  "https://user:pass@www.tiktok.com/@a/video/1",
  "https://www.tiktok.com@169.254.169.254/",
  "https://www.tiktok.com:8443/@a/video/1",
  "http://www.tiktok.com:6379/",
  // not an http(s) URL written as one
  "--exec=touch /tmp/pwned",
  " --exec=id",
  "-https://www.tiktok.com/x",
  "https:/www.tiktok.com/@a/video/1",
  "ftp://www.tiktok.com/x",
  "https://www.tiktok.com.evil.example/@a/video/1",
  "https://evil.example#@www.tiktok.com/",
  "https://[::1]/x",
  "",
  "   ",
];

const ACCEPTED_LINKS: [string, string][] = [
  ["https://www.tiktok.com/@a/video/1", "https://www.tiktok.com/@a/video/1"],
  ["https://www.tiktok.com/@a/video/1?is_from_webapp=1&sender_device=pc", "https://www.tiktok.com/@a/video/1?is_from_webapp=1&sender_device=pc"],
  ["https://vm.tiktok.com/ZMabc123/", "https://vm.tiktok.com/ZMabc123/"],
  ["https://www.tiktok.com/t/ZTabc123/", "https://www.tiktok.com/t/ZTabc123/"],
  ["https://m.tiktok.com/v/6718335390845095173.html", "https://m.tiktok.com/v/6718335390845095173.html"],
  ["https://tiktok.com/@a/video/1#x", "https://tiktok.com/@a/video/1#x"],
  // padded the way a pasted link arrives from the iPhone app (spaces, a newline, a non-breaking space)
  [" https://www.tiktok.com/@a/video/1", "https://www.tiktok.com/@a/video/1"],
  ["https://vm.tiktok.com/ZMabc123/\n", "https://vm.tiktok.com/ZMabc123/"],
  [" \thttps://www.tiktok.com/@a/video/1 \r\n", "https://www.tiktok.com/@a/video/1"],
  // written differently, stored the way the worker hands it to yt-dlp
  ["HTTPS://WWW.TIKTOK.COM/@a/video/1", "https://www.tiktok.com/@a/video/1"],
  ["https://www.tiktok.com:443/@a/video/1", "https://www.tiktok.com/@a/video/1"],
  ["https://www.tiktok.com", "https://www.tiktok.com/"],
  ["https://youtu.be/abc123", "https://youtu.be/abc123"],
];

describe("security: C2 source links (normaliseSourceUrl), the same rule in the web and the worker", () => {
  it.each(REFUSED_LINKS)("refuses %j", (u) => {
    expect(normaliseSourceUrl(u)).toBeNull();
    expect(isAllowedSourceUrl(u)).toBe(false);
  });

  it.each(ACCEPTED_LINKS)("accepts %j as %j", (u, href) => {
    expect(normaliseSourceUrl(u)).toBe(href);
    expect(isAllowedSourceUrl(u)).toBe(true);
  });

  it("the stored form is stable: normalising it again changes nothing", () => {
    for (const [u] of ACCEPTED_LINKS) {
      const once = normaliseSourceUrl(u);
      expect(normaliseSourceUrl(once)).toBe(once);
    }
  });

  it("the worker gives the same answer for every case (nothing is queued that the worker refuses)", () => {
    for (const u of [...REFUSED_LINKS, ...ACCEPTED_LINKS.map(([x]) => x), ...ACCEPTED_LINKS.map(([, h]) => h)]) {
      expect(workerNormaliseSourceUrl(u), JSON.stringify(u)).toBe(normaliseSourceUrl(u));
    }
  });

  it("anything that is not a string is refused", () => {
    for (const v of [null, undefined, 42, {}, ["https://www.tiktok.com/"]]) expect(normaliseSourceUrl(v)).toBeNull();
  });
});

describe("isAllowedSourceUrl — SSRF allowlist", () => {
  it("allows youtube watch URL", () => {
    expect(isAllowedSourceUrl("https://www.youtube.com/watch?v=abc123")).toBe(true);
  });
  it("allows youtu.be short URL", () => {
    expect(isAllowedSourceUrl("https://youtu.be/abc123")).toBe(true);
  });
  it("allows tiktok mobile URL", () => {
    expect(isAllowedSourceUrl("https://vm.tiktok.com/ZMabc/")).toBe(true);
  });
  it("rejects file:// (attempted local file read)", () => {
    expect(isAllowedSourceUrl("file:///etc/passwd")).toBe(false);
  });
  it("rejects AWS metadata endpoint", () => {
    expect(isAllowedSourceUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
  });
  it("rejects internal RFC1918 address", () => {
    expect(isAllowedSourceUrl("http://10.0.0.1/admin")).toBe(false);
  });
  it("rejects loopback", () => {
    expect(isAllowedSourceUrl("http://127.0.0.1:6379")).toBe(false);
  });
  it("rejects malformed URL", () => {
    expect(isAllowedSourceUrl("not a url")).toBe(false);
  });
  it("rejects javascript: protocol", () => {
    expect(isAllowedSourceUrl("javascript:alert(1)")).toBe(false);
  });
  it("rejects spoofed hostname trick", () => {
    expect(isAllowedSourceUrl("https://evil.com/youtube.com")).toBe(false);
  });
  it("rejects subdomain of youtube.com.evil.com", () => {
    expect(isAllowedSourceUrl("https://youtube.com.evil.com/")).toBe(false);
  });
});

describe("isOwnedPath — avatar customImagePath ownership", () => {
  const me = "11111111-1111-1111-1111-111111111111";
  const them = "22222222-2222-2222-2222-222222222222";

  it("accepts a path under my own UUID", () => {
    expect(isOwnedPath(`${me}/faces/abc.jpg`, me)).toBe(true);
  });
  it("rejects another user's path (deepfake guard)", () => {
    expect(isOwnedPath(`${them}/faces/abc.jpg`, me)).toBe(false);
  });
  it("rejects parent-directory traversal", () => {
    expect(isOwnedPath(`${me}/../${them}/faces/abc.jpg`, me)).toBe(false);
  });
  it("rejects a prefix-only match (UUID followed by extra chars)", () => {
    expect(isOwnedPath(`${me}-extra/faces/abc.jpg`, me)).toBe(false);
  });
  it("accepts empty/undefined as no-op (optional field)", () => {
    expect(isOwnedPath(undefined, me)).toBe(true);
    expect(isOwnedPath(null, me)).toBe(true);
  });
  it("security: rejects percent-encoded dot segments the URL parser turns into .. (night round 2026-11-29)", () => {
    for (const p of [`${me}/%2e%2e/${them}/a.mp4`, `${me}/%2E%2e/${them}/a.mp4`, `${me}/.%2e/${them}/a.mp4`, `${me}/%2e./${them}/a.mp4`, `${me}/./a.mp4`, `${me}//a.mp4`, `${me}/a\\..\\b.mp4`, `${me}/a.mp4?x`, `${me}/a#b`, `${me}/a b.mp4`]) {
      expect(isOwnedPath(p, me), p).toBe(false);
      expect(isOwnedStoragePath(p, me), p).toBe(false);
    }
  });
  it("accepts the shapes the worker writes", () => {
    for (const p of [`${me}/job-1/clip-0.mp4`, `${me}/job-1/thumb-0.jpg`, `${me}/derivatives/d_1.mp4`, `${me}/generate-assets/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mov`]) {
      expect(isOwnedStoragePath(p, me), p).toBe(true);
    }
  });
});

describe("bearerEquals — RevenueCat webhook constant-time auth", () => {
  const secret = "supersecret_webhook_token_12345";

  it("returns true on exact match", () => {
    expect(bearerEquals(`Bearer ${secret}`, secret)).toBe(true);
  });
  it("returns false on different secret", () => {
    expect(bearerEquals(`Bearer wrong`, secret)).toBe(false);
  });
  it("returns false on missing Bearer prefix", () => {
    expect(bearerEquals(secret, secret)).toBe(false);
  });
  it("returns false on null header", () => {
    expect(bearerEquals(null, secret)).toBe(false);
  });
  it("returns false if server-side secret is missing", () => {
    expect(bearerEquals(`Bearer ${secret}`, undefined)).toBe(false);
  });
  it("returns false on a length-only-matching candidate (no early-exit oracle)", () => {
    const same_length_garbage = `Bearer ${"x".repeat(secret.length)}`;
    expect(bearerEquals(same_length_garbage, secret)).toBe(false);
  });
});

describe("isYouTubeSourceUrl — refused up front, YouTube blocks our servers", () => {
  it("catches every YouTube host", () => {
    for (const u of [
      "https://www.youtube.com/watch?v=abc",
      "https://youtube.com/shorts/abc",
      "https://m.youtube.com/watch?v=abc",
      "https://music.youtube.com/watch?v=abc",
      "https://youtu.be/abc",
      "  https://YOUTU.BE/abc  ",
    ]) expect(isYouTubeSourceUrl(u)).toBe(true);
  });
  it("lets TikTok and junk through to the other checks", () => {
    expect(isYouTubeSourceUrl("https://www.tiktok.com/@a/video/1")).toBe(false);
    expect(isYouTubeSourceUrl("https://vm.tiktok.com/x")).toBe(false);
    expect(isYouTubeSourceUrl("https://notyoutube.com/watch")).toBe(false);
    expect(isYouTubeSourceUrl("not a url")).toBe(false);
  });
});
