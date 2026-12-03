import { describe, expect, it } from "vitest";
import { authCallbackPath, authCopy, authErrorMessage } from "./auth-copy";

describe("authCopy", () => {
  it("greets new and returning people differently", () => {
    expect(authCopy("signup").heading).not.toBe(authCopy("login").heading);
    expect(authCopy("signup").heading).not.toMatch(/welcome back/i);
    expect(authCopy("login").heading).toBe("Welcome back");
  });

  it("states the free allowance from the price list", () => {
    expect(authCopy("signup").sub).toContain("5 minutes");
    expect(authCopy("signup").sub).toMatch(/no card/);
  });
});

describe("authCallbackPath", () => {
  it("encodes the target so query strings survive", () => {
    const p = authCallbackPath("/studio/x?tab=a&b=c");
    expect(new URL(p, "https://x.test").searchParams.get("redirect")).toBe("/studio/x?tab=a&b=c");
  });

  it("falls back to the dashboard for a missing or unsafe target", () => {
    for (const r of [null, undefined, "", "//evil.com", "/\\evil.com", "https://evil.com"]) {
      expect(new URL(authCallbackPath(r), "https://x.test").searchParams.get("redirect")).toBe("/dashboard");
    }
  });
});

describe("authErrorMessage", () => {
  it("turns a dropped connection into a plain sentence", () => {
    expect(authErrorMessage({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 })).toMatch(/connection/);
    expect(authErrorMessage({ message: "Failed to fetch" })).toMatch(/connection/);
    expect(authErrorMessage(null)).toMatch(/connection/);
  });

  it("explains a rate limit", () => {
    expect(authErrorMessage({ status: 429, message: "email rate limit exceeded" })).toMatch(/Wait a minute/);
  });

  it("passes other messages through", () => {
    expect(authErrorMessage({ status: 400, message: "Unable to validate email address: invalid format" })).toBe(
      "Unable to validate email address: invalid format",
    );
    expect(authErrorMessage({ status: 400, message: "  " })).toBe("Sign-in failed. Please try again.");
  });
});

// CF-MW-1: Google is off on the Supabase project; the button led to a raw 400.
describe("Google sign-in flag", () => {
  it("is off unless NEXT_PUBLIC_AUTH_GOOGLE is exactly 1", async () => {
    const { googleSignInEnabled } = await import("./auth-copy");
    expect(googleSignInEnabled(undefined)).toBe(false);
    expect(googleSignInEnabled("0")).toBe(false);
    expect(googleSignInEnabled("true")).toBe(false);
    expect(googleSignInEnabled("1")).toBe(true);
  });

  it("the copy promises Google only when it is enabled", async () => {
    const { authCopy } = await import("./auth-copy");
    expect(authCopy("login", false).sub).toBe("Sign in with a magic link.");
    expect(authCopy("signup", false).sub).not.toMatch(/Google/);
    expect(authCopy("login", true).sub).toMatch(/Google/);
  });
});
