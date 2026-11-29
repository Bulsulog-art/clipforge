import { describe, expect, it } from "vitest";
import { isSafeLocalPath, isSafeReturnTo, safeLocalPath } from "./safe-redirect";
import { appUrl } from "./app-url";

const UNSAFE = [
  "",
  "dashboard",
  "https://evil.com",
  "//evil.com",
  "/\\evil.com",
  "/\\/evil.com",
  "\\\\evil.com",
  "/\t/evil.com",
  "/\n/evil.com",
  "/\r\n/evil.com",
  "javascript:alert(1)",
  "/" + "a".repeat(3000),
];

const SAFE = ["/", "/dashboard", "/studio/new", "/studio/abc?tab=clips", "/dashboard/billing#plans", "/a//b"];

describe("isSafeLocalPath", () => {
  it.each(SAFE)("accepts the same-site path %j", (p) => {
    expect(isSafeLocalPath(p)).toBe(true);
  });

  it.each(UNSAFE)("rejects %j", (p) => {
    expect(isSafeLocalPath(p)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isSafeLocalPath(null)).toBe(false);
    expect(isSafeLocalPath(undefined)).toBe(false);
    expect(isSafeLocalPath(42)).toBe(false);
  });

  // The bug this guards: the old "starts with / and not //" check let these
  // through, and appUrl() then built an absolute URL on another host.
  it.each(["/\\evil.com", "/\t/evil.com"])("%j would have left the site through appUrl", (p) => {
    expect(new URL(appUrl(p)).host).not.toBe("clipforge.bulsulabs.com");
    expect(isSafeLocalPath(p)).toBe(false);
  });

  it("every accepted path stays on the site through appUrl", () => {
    for (const p of SAFE) expect(new URL(appUrl(p)).host).toBe("clipforge.bulsulabs.com");
  });
});

describe("safeLocalPath", () => {
  it("keeps a safe path and falls back otherwise", () => {
    expect(safeLocalPath("/studio/new")).toBe("/studio/new");
    expect(safeLocalPath("/\\evil.com")).toBe("/dashboard");
    expect(safeLocalPath(null, "/login")).toBe("/login");
  });
});

describe("isSafeReturnTo", () => {
  it("accepts the iOS app scheme and same-site paths", () => {
    expect(isSafeReturnTo("clipforge://oauth/tiktok")).toBe(true);
    expect(isSafeReturnTo("/dashboard/social")).toBe(true);
  });

  it("rejects other hosts and schemes", () => {
    for (const v of ["", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "evil://x", "clipforge://x\\y"]) {
      expect(isSafeReturnTo(v)).toBe(false);
    }
  });
});
