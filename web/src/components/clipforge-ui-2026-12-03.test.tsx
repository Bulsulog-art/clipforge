import { beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

// ClipForge web fixes of 2026-12-03, checked on the rendered markup.

(globalThis as { React?: typeof React }).React = React;

const state = { tier: "free", credits: 3, params: new URLSearchParams() };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => state.params,
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: {} }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { id: "u1", tier: state.tier, credits_balance: state.credits, email: "u@example.com" } }) }),
      }),
    }),
  }),
}));

const { AuthPage } = await import("./auth-form");
const { FallbackLanding } = await import("./fallback-landing");
const { ClipsGrid } = await import("./clips-grid");
const { DashboardNav } = await import("./dashboard-nav");
const BillingPage = (await import("@/app/dashboard/billing/page")).default;

async function billing(query: Record<string, string>) {
  const el = await BillingPage({ searchParams: Promise.resolve(query) });
  return renderToStaticMarkup(el);
}

describe("sign-in (CF-MW-1)", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_AUTH_GOOGLE;
  });

  it("hides 'Continue with Google' when the flag is unset", () => {
    const html = renderToStaticMarkup(<AuthPage mode="signup" />);
    expect(html).toContain("Email me a sign-up link");
    expect(html).not.toContain("Continue with Google");
    expect(html).not.toMatch(/Google/);
  });

  it("shows it when NEXT_PUBLIC_AUTH_GOOGLE=1", () => {
    process.env.NEXT_PUBLIC_AUTH_GOOGLE = "1";
    expect(renderToStaticMarkup(<AuthPage mode="login" />)).toContain("Continue with Google");
  });
});

describe("fallback landing (CF-MW-11)", () => {
  it("links to the real App Store listing, never id0", () => {
    const html = renderToStaticMarkup(<FallbackLanding kind="clip" id="abc" />);
    expect(html).toContain("id6770277172");
    expect(html).not.toContain("/id0");
  });
});

describe("clips grid (CF-MW-10)", () => {
  const clip = (id: string, storage_path: string | null) =>
    ({ id, storage_path, thumbnail_path: null, hook: "h", caption: null, viral_score: 7, duration_seconds: 30, status: storage_path ? "ready" : "failed" }) as never;

  it("offers no Play or Save link for a clip without a stored file", () => {
    const html = renderToStaticMarkup(<ClipsGrid clips={[clip("a", null)]} />);
    expect(html).not.toContain("/api/storage/sign?path=&amp;");
    expect(html).not.toContain("download=1");
    expect(html).toContain("Could not be rendered");
  });

  it("keeps Play and Save for a rendered clip", () => {
    const html = renderToStaticMarkup(<ClipsGrid clips={[clip("b", "u1/j/clip-0.mp4")]} />);
    expect(html).toContain("download=1");
    expect(html).toContain("Play clip");
  });
});

describe("dashboard nav on phones (CF-MW-3)", () => {
  it("has a phone-only nav with a Billing link and 44px targets", () => {
    const html = renderToStaticMarkup(<DashboardNav profile={null} />);
    const phoneNav = html.slice(html.indexOf('aria-label="Studio"'));
    expect(phoneNav).toContain("sm:hidden");
    expect(phoneNav).toContain('href="/dashboard/billing"');
    expect(phoneNav).toContain("min-h-11");
  });
});

describe("billing page (CF-MW-5/6/7/8/9)", () => {
  beforeEach(() => {
    state.tier = "free";
    state.credits = 3;
  });

  it("without ?checkout=done shows no payment banner", async () => {
    const html = await billing({});
    expect(html).not.toContain("Payment received");
    expect(html).toContain("/api/billing/checkout?product=clipforge_plus_yearly");
  });

  it("a free profile back from checkout sees 'appear within a minute'", async () => {
    const html = await billing({ checkout: "done" });
    expect(html).toContain("Payment received. Your plan and credits usually appear within a minute.");
  });

  it("a Plus profile back from checkout sees 'plan is active', the cancel path, and no plan checkout", async () => {
    state.tier = "pro";
    const html = await billing({ checkout: "done" });
    expect(html).toContain("Payment received. Your plan is active.");
    expect(html).toContain("Manage subscription");
    expect(html).toContain("mailto:info@bulsulabs.com");
    expect(html).not.toContain("product=clipforge_plus_");
    expect(html).not.toContain("Switch to this");
    expect(html).toContain("product=clipforge_credits_topup");
  });

  it("shows a known checkout error from the fixed map, and never echoes an unknown one", async () => {
    expect(await billing({ checkout_error: "unavailable" })).toContain("Web checkout is not available right now");
    const html = await billing({ checkout_error: "<script>x</script>" });
    expect(html).not.toContain("script>x");
    expect(html).not.toContain('role="alert"');
  });

  it("states no popularity it cannot back, and prices come from PRICING", async () => {
    const html = await billing({});
    expect(html).not.toContain("Most popular");
    expect(html).toContain("Recommended");
    expect(html).toContain("about $4.17/mo");
    expect(html).toContain("Sources up to 90 minutes");
  });

  it("the page source holds no hard-coded price or 'Hour-long'", () => {
    const src = fs.readFileSync(path.join(__dirname, "../app/dashboard/billing/page.tsx"), "utf8");
    expect(src).not.toMatch(/\$\d/);
    expect(src).not.toContain("Hour-long");
  });
});
