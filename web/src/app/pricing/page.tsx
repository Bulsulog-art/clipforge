import type { Metadata } from "next";
import { absoluteUrl, PRICING } from "@/lib/site";
import Link from "next/link";
import { Scissors } from "lucide-react";
import { ShowcaseStrip } from "@/components/generate/showcase-strip";
import { ClipForgeJsonLd } from "@/components/clipforge-jsonld";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    `One free clip set to start. Plus from ${PRICING.weekly.price}/week, or ${PRICING.yearly.price} a year: no watermark, ${PRICING.yearly.credits.toLocaleString("en-US")} credits, cancel anytime.`,
  alternates: { canonical: absoluteUrl("/pricing") },
};

/**
 * Public pricing page.
 *
 * Two reasons this exists beyond marketing:
 *  1. Trust. People do not subscribe from an app whose prices only appear
 *     after they have installed it and hit a paywall.
 *  2. App Store 3.1.2 wants the subscription terms — length, price, renewal —
 *     stated plainly, with Terms and Privacy reachable from the same place.
 *
 * Prices mirror the RevenueCat products (clipforge_plus_weekly / _monthly /
 * _yearly). Apple charges in the user's local currency at their own tiers, so
 * these USD figures are labelled as such rather than presented as exact.
 */

type Plan = {
  name: string;
  price: string;
  period: string;
  credits: string;
  note?: string;
  features: string[];
  highlight?: boolean;
  cta: { label: string; href: string };
};

// Buying needs an account, so the paid plans go through sign-up and land on
// Billing (the checkout lives there). The page used to have no button at all.
const BILLING_SIGNUP = `/signup?redirect=${encodeURIComponent("/dashboard/billing")}`;

const FREE: Plan = {
  name: "Free",
  price: "$0",
  period: "forever",
  credits: "1 clip set, once",
  cta: { label: "Start free", href: "/signup" },
  features: [
    `Upload a video up to ${PRICING.free.sourceMinutes} minutes`,
    "Word-by-word captions",
    "Auto-generated hook + thumbnail",
    "Watermark and a short outro on free renders",
    "Making a video from a prompt costs 1 credit (Plus credits refill every cycle)",
  ],
};

const PLANS: Plan[] = [
  {
    name: "Plus weekly",
    price: PRICING.weekly.price,
    period: "per week",
    credits: `${PRICING.weekly.credits} credits every week`,
    cta: { label: "Get Plus weekly", href: BILLING_SIGNUP },
    features: [
      "Describe a video, get an mp4 — 1 credit, +3 with a voiceover",
      "Add your own clips and we cut them in",
      "No watermark",
      `Sources up to ${PRICING.plus.sourceMinutes} minutes`,
      "5 caption styles, niche color presets",
      "Clip by prompt — “only the parts where I talk about pricing”",
      "Translate a clip's captions into 14 languages (2 credits)",
      "Cancel anytime",
    ],
  },
  {
    name: "Plus yearly",
    price: PRICING.yearly.price,
    period: "per year",
    credits: `${PRICING.yearly.credits.toLocaleString("en-US")} credits a year`,
    note: "Best value",
    highlight: true,
    cta: { label: "Get Plus yearly", href: BILLING_SIGNUP },
    features: [
      "Everything in weekly",
      `Works out to ${PRICING.yearly.perMonth} a month`,
      "Credits don't expire",
      "Cancel anytime",
    ],
  },
];

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
         style={{ flex: "0 0 auto", marginTop: 3, opacity: 0.75 }}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <div
      style={{
        // Theme tokens: the old white-alpha borders vanished on the light theme that ships.
        border: plan.highlight ? "2px solid #FF3366" : "1px solid hsl(var(--border))",
        borderRadius: 18,
        padding: "26px 22px",
        background: plan.highlight ? "rgba(255, 51, 102, 0.05)" : "hsl(var(--card))",
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <h2 style={{ fontSize: 18, margin: 0 }}>{plan.name}</h2>
        {plan.note && (
          <span style={{
            fontSize: 11, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase",
            padding: "3px 8px", borderRadius: 999, background: "rgba(255, 51, 102, 0.12)", color: "#FF3366",
          }}>
            {plan.note}
          </span>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 34, fontWeight: 800 }}>{plan.price}</span>
        <span style={{ opacity: 0.6, fontSize: 14 }}>{plan.period}</span>
      </div>

      <p style={{ margin: 0, opacity: 0.85, fontSize: 14 }}>{plan.credits}</p>

      <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 9 }}>
        {plan.features.map((f) => (
          <li key={f} style={{ display: "flex", gap: 9, fontSize: 14, lineHeight: 1.45, opacity: 0.9 }}>
            <Check />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <Link
        href={plan.cta.href}
        className={`mt-auto block rounded-full px-4 py-2.5 text-center text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-brand/40 ${
          plan.highlight ? "bg-brand text-white hover:bg-brand-glow" : "border border-border bg-card text-foreground hover:bg-accent"
        }`}
      >
        {plan.cta.label}
      </Link>
    </div>
  );
}

export default function PricingPage() {
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "0 20px 96px" }}>
      <ClipForgeJsonLd />
      <nav className="flex items-center justify-between py-6" style={{ marginBottom: 40 }}>
        <Link href="/" className="flex items-center gap-2 rounded-lg text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
          <Scissors className="h-5 w-5 text-brand" aria-hidden="true" />
          ClipForge
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/login" className="rounded-lg text-muted-foreground outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand/40">
            Log in
          </Link>
          <Link href="/signup" className="rounded-full bg-brand px-4 py-2 font-medium text-white outline-none transition hover:bg-brand-glow focus-visible:ring-2 focus-visible:ring-brand/40">
            Start free
          </Link>
        </div>
      </nav>
      <header style={{ textAlign: "center", marginBottom: 44 }}>
        <h1 style={{ fontSize: 40, lineHeight: 1.1, margin: "0 0 14px", fontWeight: 800 }}>
          Start free. Upgrade when it pays for itself.
        </h1>
        <p style={{ opacity: 0.75, fontSize: 17, margin: 0 }}>
          Your first clip set is on us — no card, no trial timer.
        </p>
      </header>

      {/* Proof before price. Every one of these came out of the renderer the
          plan below pays for, from a single sentence. */}
      <div style={{ marginBottom: 48 }}>
        <ShowcaseStrip
          heading="Made from one sentence each"
          sub="Real output from the renderer you're paying for — no mockups."
        />
      </div>

      <div style={{
        display: "grid", gap: 18,
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        marginBottom: 22,
      }}>
        <PlanCard plan={FREE} />
        {PLANS.map((p) => <PlanCard key={p.name} plan={p} />)}
      </div>

      {/* Top-ups are a members-only refill, not a way in. Saying so here saves
          someone buying credits that would leave them watermarked and capped. */}
      <section style={{
        border: "1px solid hsl(var(--border))", borderRadius: 14,
        padding: "18px 20px", marginBottom: 22, fontSize: 14, lineHeight: 1.6,
      }}>
        <h2 style={{ fontSize: 15, margin: "0 0 6px" }}>Run out mid-month?</h2>
        <p style={{ margin: 0, opacity: 0.8 }}>
          Add {PRICING.topup.credits} more credits for {PRICING.topup.price}. Credits don&apos;t expire. Top-ups are
          for members only — credits on their own don&apos;t lift the watermark or the source-length
          cap, so a pack without a plan would be a dead end.
        </p>
      </section>

      <section style={{
        border: "1px solid hsl(var(--border))", borderRadius: 14,
        padding: "18px 20px", fontSize: 13.5, lineHeight: 1.6, opacity: 0.8,
      }}>
        <h2 style={{ fontSize: 15, margin: "0 0 8px" }}>Subscription terms</h2>
        <p style={{ margin: "0 0 8px" }}>
          Plus is an auto-renewing subscription. In the iOS app, payment is charged to your
          Apple ID at confirmation of purchase. It renews for the same period and price unless
          you turn off auto-renew at least 24 hours before the current period ends. Manage or
          cancel it any time in Settings → Apple ID → Subscriptions. Prices are shown in
          USD; Apple bills in your local currency at its own price tiers. On the web, Plus is
          bought from Billing in your account; to cancel, use the &ldquo;Manage subscription&rdquo; link in
          your Dodo Payments receipt email, or email us at{" "}
          <a href="mailto:info@bulsulabs.com" style={{ textDecoration: "underline" }}>info@bulsulabs.com</a> and we
          cancel it for you. You keep Plus until the end of the period you paid for.
        </p>
        <p style={{ margin: 0 }}>
          <Link href="/legal/terms" style={{ textDecoration: "underline" }}>Terms of Use</Link>
          {"  ·  "}
          <Link href="/legal/privacy" style={{ textDecoration: "underline" }}>Privacy Policy</Link>
        </p>
      </section>
    </main>
  );
}
