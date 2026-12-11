"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, Eye, EyeOff, ImagePlus, Loader2, Lock } from "lucide-react";
import { dirOf, type Locale } from "@/content/dentvideo-locales";
import { appText, fmt } from "@/content/dentvideo-app";
import { authText } from "@/content/dentvideo-auth";
import { fastStartText } from "@/content/dentvideo-fast-start";
import { landingSamples, sampleSrc } from "@/content/dentvideo-samples";
import { dvHref } from "@/lib/dentvid/host";
import { trackDv } from "@/lib/dentvid/events-client";
import { captureFromLocation, readAttribution } from "@/lib/dentvid/attribution";
import { isInternalClient } from "@/lib/dentvid/internal-flag";
import { passwordTooLong } from "@/lib/dentvid/password";
import { TEASER_KEY } from "@/lib/dentvid/onboarding";
import { teaserLogoFile, clinicInitial, inkOn } from "@/lib/dentvid/teaser-seed";
import { hasService, suggestedServices, toggleService } from "@/lib/dentvid/service-hints";
import { checkoutOutcome, defaultTreatments, fastSubmit, signupOutcome, type FastTier, type SignupOutcome } from "@/lib/dentvid/fast-start";
import type { DvPlanOption } from "@/lib/dentvid/billing";
import { announceLocale } from "./chrome";
import { CountryField, useClinicDraft } from "./clinic-form";
import { ConsentLine, CheckoutConsent } from "./consent-line";
import { FieldError, ValidatingForm } from "./validating-form";
import { HelpLine } from "./help-line";
import { VerifyCard } from "./verify-email";
import { planPrice, planTax } from "./plan-panel";
import { PhoneFrame } from "./phone";
import { ClinicBadgeOverlay } from "./hero-name";
import { TURNSTILE_SITE_KEY, TurnstileWidget, type TurnstileHandle } from "./turnstile-widget";

// The same ad measurement as the sign-up form (start-form.tsx): loaded on mount, waited for at most 1.5 s.
let adClickLoad: Promise<typeof import("@/lib/dentvid/ad-click") | null> | null = null;
const adClickRules = () => (adClickLoad ??= import("@/lib/dentvid/ad-click").catch(() => ((adClickLoad = null), null)));
const META_ON = !!process.env.NEXT_PUBLIC_META_PIXEL_ID;
let metaLoad: Promise<typeof import("@/lib/dentvid/meta-client") | null> | null = null;
const metaRules = () => (metaLoad ??= import("@/lib/dentvid/meta-client").catch(() => ((metaLoad = null), null)));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const AD_CLICK_WAIT_MS = 1500;
/** The server's bot brake (lib/dentvid/bot-check): a form sent sooner waits, it is never refused. */
const MIN_FORM_MS = 2700;

type Phase = "form" | "code" | "opening";

/**
 * The one-screen start (/start?flow=fast): from the landing in one tap, to Dodo's checkout.
 *
 * 1. The clinic's name on a real sample, the four things the plan delivers, and every field that is needed
 *    before money: clinic name, treatments, country (rules and currency), email, password, plan.
 *    Logo is optional; topics, voice, handle and second language move to Settings after payment.
 * 2. Sent: the account is made by the same sign-up as the wizard (api/dentvideo/signup: bot brakes, Turnstile,
 *    limits), the clinic saved by the same route (api/dentvideo/clinic), then the 6-digit code the sign-up
 *    emailed is asked for on this same screen: checkout refuses an unconfirmed address (api/dentvideo/checkout).
 * 3. Confirmed: checkout opens for the chosen plan, straight to Dodo.
 *
 * An address that already has an account never overwrites that clinic: signed in (right password), the
 * server page takes over from where that account stands; otherwise the clinic is asked to sign in.
 */
export function FastStart({ locale, plans, legal = true, initialPlan = "starter" }: { locale: Locale; plans: DvPlanOption[]; legal?: boolean; initialPlan?: FastTier }) {
  const f = fastStartText(locale);
  const text = appText(locale);
  const s = text.start;
  const a = authText(locale);
  const draft = useClinicDraft({ locale, initial: { services: defaultTreatments(locale) } });
  const { p } = draft;
  const [tier, setTier] = useState<FastTier>(initialPlan);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  // The code was accepted: a payment-page failure after that offers a retry, never the code card again.
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState<string | null>(null);
  const [existing, setExisting] = useState(false);
  // The account exists and is signed in on this tab: a second press only retries the clinic save.
  const accountReady = useRef(false);
  // Shown: the account is made, so its email and password are fixed on this screen.
  const [made, setMade] = useState(false);
  const [website, setWebsite] = useState("");
  const openedAt = useRef<number>(Date.now());
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaBox = useRef<TurnstileHandle>(null);
  const codeBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    announceLocale(locale);
    captureFromLocation();
    trackDv("fast_start_viewed", { locale, once: "fast-start" });
    void adClickRules();
    if (META_ON) void metaRules();
  }, [locale]);

  // What the landing left in this tab (the hero's name, the preview's colour and logo): filled in before paint.
  useLayoutEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(TEASER_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const seed = JSON.parse(raw) as { name?: unknown; brandColor?: unknown; logo?: unknown; logoName?: unknown };
      if (typeof seed.name === "string" && seed.name.trim()) draft.update("name", seed.name.trim().slice(0, 80));
      if (typeof seed.brandColor === "string" && /^#[0-9a-f]{6}$/i.test(seed.brandColor)) draft.update("brandColor", seed.brandColor.toLowerCase());
      const file = teaserLogoFile(typeof seed.logo === "string" ? seed.logo : undefined, typeof seed.logoName === "string" ? seed.logoName : undefined);
      if (file) void draft.chooseLogo(file);
    } catch {
      // a malformed seed: the empty form
    }
    // once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === "code") codeBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase]);

  const opt = (t: FastTier) => plans.find((o) => o.tier === t && o.interval === "month");

  function fail(message: string, code: string | null) {
    setError(message);
    setHelp(code);
  }

  /** The account, as start-form.tsx makes it (same body, brakes, ad and Meta measurement). */
  async function createAccount(addr: string): Promise<SignupOutcome> {
    const internal = isInternalClient();
    const rules = internal ? null : Promise.race([adClickRules(), wait(AD_CLICK_WAIT_MS).then(() => null)]);
    const metaMod = internal || !META_ON ? null : Promise.race([metaRules(), wait(AD_CLICK_WAIT_MS).then(() => null)]);
    const elapsed = Date.now() - openedAt.current;
    if (elapsed < MIN_FORM_MS) await wait(MIN_FORM_MS - elapsed);
    const adClick = (await rules)?.readAdClick() ?? null;
    const meta = (await metaMod) ?? null;
    const metaAds = meta?.metaSignal() ?? null;
    const res = await fetch("/api/dentvideo/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: addr,
        password,
        website,
        elapsedMs: Math.max(0, Math.round(Date.now() - openedAt.current)),
        locale,
        attribution: readAttribution(),
        ...(adClick ? { adClick } : {}),
        ...(metaAds ? { metaAds } : {}),
        ...(internal ? { internal: true } : {}),
        ...(captcha ? { turnstile: captcha } : {}),
      }),
    });
    captchaBox.current?.reset();
    const body = (await res.json().catch(() => null)) as Parameters<typeof signupOutcome>[1] & { metaEventId?: unknown };
    const out = signupOutcome(res.status, body, text.errors.createFailed, [text.errors.badSignup]);
    if (out.kind === "created") {
      if (meta && metaAds && typeof body?.metaEventId === "string") meta.metaTrack("CompleteRegistration", {}, body.metaEventId);
      else if (meta && !metaAds && meta.metaBasis() === "no_prompt") meta.metaTrack("CompleteRegistration");
    }
    return out;
  }

  async function browserSignIn(addr: string): Promise<boolean> {
    try {
      const { dvBrowser } = await import("@/lib/dentvid/supabase");
      for (const delay of [0, 1200]) {
        if (delay) await wait(delay);
        const { error: e } = await dvBrowser().auth.signInWithPassword({ email: addr, password });
        if (!e) {
          await fetch("/api/dentvideo/join", { method: "POST" }).catch(() => null);
          return true;
        }
      }
    } catch {
      // offline or the client did not load
    }
    return false;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setHelp(null);
    setExisting(false);
    const addr = email.trim().toLowerCase();
    try {
      if (!accountReady.current) {
        if (passwordTooLong(password)) return fail(a.passwordTooLong, null);
        trackDv("fast_start_submitted", { locale, props: { tier } });
      }
      const out = await fastSubmit({
        accountReady: accountReady.current,
        signup: () => createAccount(addr),
        signIn: () => browserSignIn(addr),
        saveClinic: () => draft.save(),
        text: { existing: f.existing, signInFailed: a.signInFailedAfterSignup },
      });
      if (out.next === "resume") {
        window.location.assign(dvHref(`/dentvideo/start?lang=${encodeURIComponent(locale)}`));
        return;
      }
      accountReady.current = out.accountReady;
      setMade(out.accountReady);
      if (out.next === "code") return setPhase("code");
      setExisting(!!out.existing);
      fail(out.message, out.help);
    } catch {
      fail(text.errors.createFailed, "signup-network");
    } finally {
      setBusy(false);
    }
  }

  async function openCheckout() {
    setPhase("opening");
    setError(null);
    setHelp(null);
    trackDv("plan_clicked", { locale, props: { tier, interval: "month", where: "fast" } });
    try {
      const res = await fetch("/api/dentvideo/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan: tier, interval: "month", attribution: readAttribution() }),
      });
      const out = checkoutOutcome(res.status, await res.json().catch(() => null), text.errors.checkoutFailed);
      if (out.kind === "go") {
        window.location.href = out.url;
        return;
      }
      setPhase("code");
      if (out.kind === "error") fail(out.message, out.help);
    } catch {
      setPhase("code");
      fail(text.errors.checkoutFailed, "checkout-network");
    }
  }

  const name = p.name.trim();
  const sample = landingSamples(locale)[0];
  const chosen = opt(tier);
  const services = suggestedServices(p.language);
  const label = "block text-sm font-semibold text-dv-ink";
  const errorBox = error && (
    <div data-fast-error>
      <p role="alert" className="rounded-xl bg-[#fbeaea] px-4 py-3 text-sm text-[#8a1f1f]">
        {error}
        {existing && (
          <>
            {" "}
            <a href={dvHref(`/dentvideo/start?mode=signin&lang=${encodeURIComponent(locale)}`)} className="font-semibold underline">
              {f.signIn}
            </a>
          </>
        )}
      </p>
      {help && <HelpLine locale={locale} code={help} message={error} />}
    </div>
  );

  return (
    <main lang={locale} dir={dirOf(locale)} className="relative isolate overflow-hidden" data-fast-start={phase}>
      <div aria-hidden="true" className="dv-grid absolute inset-x-0 top-0 -z-10 h-[36rem]" />
      <div className="mx-auto grid max-w-5xl items-start gap-8 px-4 pb-24 pt-6 sm:px-6 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
        {/* The "this is mine" moment: the clinic's name on a real sample, beside what the plan delivers. */}
        <header className="flex items-start gap-4 lg:col-start-1 lg:row-start-1">
          {sample && (
            <figure className="w-[6.75rem] shrink-0 lg:hidden">
              <SamplePhone locale={locale} name={name} placeholder={f.titleNoName} slug={sample.slug} plate={sample.plate} />
            </figure>
          )}
          <div className="min-w-0">
            <h1 className="dv-display text-balance text-[1.75rem] leading-[1.12] text-dv-ink sm:text-[2.5rem]" data-fast-title>
              {name ? fmt(f.title, { name }) : f.titleNoName}
            </h1>
            <ul className="mt-3 space-y-1.5">
              {f.gets.map((g) => (
                <li key={g} className="flex items-start gap-2 text-[0.875rem] leading-snug text-dv-body sm:text-[0.9375rem]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-dv-teal" strokeWidth={3} aria-hidden="true" />
                  {g}
                </li>
              ))}
            </ul>
          </div>
        </header>

        {sample && (
          <aside className="hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block">
            <div className="sticky top-24">
              <SamplePhone locale={locale} name={name} placeholder={f.titleNoName} slug={sample.slug} plate={sample.plate} />
              <p className="mt-4 text-center text-xs text-dv-muted">{f.sampleCaption}</p>
            </div>
          </aside>
        )}

        <div className="min-w-0 lg:col-start-1">
          {phase === "form" ? (
            <ValidatingForm locale={locale} onSubmit={submit} method="post" action="/api/dentvideo/reload" className="dv-card space-y-6 p-5 sm:p-8">
              <label className={label}>
                {text.form.clinicName}
                <input required data-field="name" value={p.name} onChange={draft.set("name")} autoComplete="organization" maxLength={80} className="dv-field" />
                <FieldError name="name" />
              </label>

              <fieldset>
                <legend className="text-sm font-semibold text-dv-ink">{f.treatments}</legend>
                <p className="mt-1 text-xs text-dv-muted">{f.treatmentsHelp}</p>
                <div className="mt-3 flex flex-wrap gap-2" data-fast-treatments>
                  {services.map((svc) => {
                    const on = hasService(p.services, svc);
                    return (
                      <button
                        key={svc}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          const next = toggleService(p.services, svc, p.language);
                          // At least one: the videos are made only about these.
                          if (next.trim()) draft.update("services", next);
                        }}
                        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 ring-inset transition-colors ${on ? "bg-dv-teal text-white ring-dv-teal" : "bg-white text-dv-ink ring-dv-line hover:ring-dv-teal/50"}`}
                      >
                        {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                        {svc}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <CountryField draft={draft} locale={locale} label={text.form.country} />

              <div>
                <span className={label}>{f.logo}</span>
                <div className="mt-2 flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ background: p.brandColor }}>
                    {draft.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- an object URL
                      <img src={draft.logoUrl} alt="" className="max-h-9 max-w-9 rounded bg-white object-contain p-0.5" />
                    ) : (
                      <span aria-hidden="true" className="text-lg font-semibold" style={{ color: inkOn(p.brandColor) }}>
                        {clinicInitial(name, locale)}
                      </span>
                    )}
                  </span>
                  <label className="dv-btn dv-btn-secondary cursor-pointer px-4 py-2.5 text-sm !text-dv-teal">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    {draft.logoUrl ? f.logoChange : f.logoChoose}
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" data-field="logo" onChange={(e) => void draft.chooseLogo(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
                <p className="mt-1.5 text-xs text-dv-muted">{f.logoHelp}</p>
                {draft.logoError && <p className="mt-1.5 text-xs text-[#8a1f1f]" role="alert">{draft.logoError}</p>}
              </div>

              <fieldset className="space-y-4 border-t border-dv-line pt-6">
                <legend className="sr-only">{f.account}</legend>
                <label className={label}>
                  {s.email}
                  <input type="email" dir="ltr" required data-field="email" autoComplete="email" readOnly={made} value={email} onChange={(e) => setEmail(e.target.value)} className="dv-field" />
                  <FieldError name="email" />
                </label>
                <div>
                  <div className="relative">
                    <label className={label}>
                      {s.password}
                      <input
                        type={showPassword ? "text" : "password"}
                        dir="ltr"
                        required
                        minLength={8}
                        data-field="password"
                        autoComplete="new-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        readOnly={made}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="dv-field !pr-12"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? a.hidePassword : a.showPassword}
                      className="absolute bottom-[3px] right-1 flex h-11 w-11 items-center justify-center rounded-full text-dv-muted hover:text-dv-teal"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                    </button>
                  </div>
                  <FieldError name="password" />
                  <span className="mt-2 block text-xs text-dv-muted [[data-field-error]+&]:hidden">{s.passwordHint}</span>
                </div>
              </fieldset>

              <fieldset className="border-t border-dv-line pt-6">
                <legend className="text-sm font-semibold text-dv-ink">{f.plan}</legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={f.plan}>
                  {(["starter", "practice"] as const).map((t) => {
                    const o = opt(t);
                    if (!o) return null;
                    const copy = text.billing.tiers[t];
                    const on = tier === t;
                    return (
                      <label key={t} data-fast-tier={t} className={`relative flex cursor-pointer flex-col rounded-2xl p-4 ring-inset transition-shadow ${on ? "bg-dv-teal-50 ring-2 ring-dv-teal" : "bg-white ring-1 ring-dv-line hover:ring-dv-teal/50"}`}>
                        <input type="radio" name="plan" value={t} checked={on} onChange={() => setTier(t)} className="sr-only" />
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-dv-ink">{copy.name}</span>
                          <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-inset ${on ? "bg-dv-teal ring-dv-teal" : "ring-dv-line"}`}>
                            {on && <Check className="h-3 w-3 text-white" strokeWidth={3.5} />}
                          </span>
                        </span>
                        <span className="mt-2 flex flex-wrap items-baseline gap-x-1">
                          <span dir="ltr" className="text-[1.75rem] font-semibold leading-none tracking-tight text-dv-ink" data-price={t}>{planPrice(locale, o, p.country)}</span>
                          <span className="text-sm text-dv-muted">{text.billing.perMonth}</span>
                          <span className="text-xs text-dv-muted" data-tax>{planTax(locale, p.country)}</span>
                        </span>
                        <span className="mt-2 text-xs leading-relaxed text-dv-muted">{copy.blurb}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-3 text-sm font-medium text-dv-ink">{f.monthlyNote}</p>
                <p className="mt-1 text-xs leading-relaxed text-dv-muted">{f.later}</p>
              </fieldset>

              <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", top: "auto", width: 1, height: 1, overflow: "hidden" }}>
                <label>
                  Website
                  <input type="text" name="dv_hp_7f3" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </label>
              </div>
              {TURNSTILE_SITE_KEY && <TurnstileWidget ref={captchaBox} locale={locale} onToken={setCaptcha} />}
              {legal && <ConsentLine locale={locale} />}
              {errorBox}
              <button type="submit" disabled={busy || (!!TURNSTILE_SITE_KEY && !captcha)} className="dv-btn dv-btn-primary group w-full px-6 py-4 text-base" data-fast-submit>
                {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {busy ? f.busy : f.submit}
                {!busy && <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />}
              </button>
              <div className="flex items-start gap-2 text-xs leading-relaxed text-dv-muted">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-dv-teal" aria-hidden="true" />
                <div className="min-w-0">
                  <CheckoutConsent locale={locale} />
                </div>
              </div>
              <a href={dvHref(`/dentvideo/start?mode=signin&lang=${encodeURIComponent(locale)}`)} className="mx-auto flex min-h-11 w-fit items-center text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
                {s.toSignin}
              </a>
            </ValidatingForm>
          ) : (
            <div ref={codeBox} className="scroll-mt-24 space-y-4" data-fast-code>
              <div className="dv-card flex items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block text-xs font-medium uppercase tracking-[0.08em] text-dv-muted">{f.plan}</span>
                  <span className="block font-semibold text-dv-ink">
                    {text.billing.tiers[tier].name} · <span dir="ltr">{chosen ? planPrice(locale, chosen, p.country) : ""}</span>
                    {text.billing.perMonth} <span className="text-xs font-normal text-dv-muted">{planTax(locale, p.country)}</span>
                  </span>
                  <span className="block text-xs text-dv-muted">{f.monthlyNote}</span>
                </span>
              </div>
              <h2 className="text-lg font-semibold text-dv-ink">{f.codeTitle}</h2>
              {phase === "opening" ? (
                <p role="status" className="dv-card flex items-center gap-3 p-5 text-sm font-medium text-dv-ink" data-fast-opening>
                  <Loader2 className="h-4 w-4 animate-spin text-dv-teal motion-reduce:animate-none" aria-hidden="true" />
                  {f.opening}
                </p>
              ) : verified ? (
                <button type="button" onClick={() => void openCheckout()} className="dv-btn dv-btn-primary w-full px-6 py-4 text-base" data-fast-retry>
                  {f.submit}
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                </button>
              ) : (
                <VerifyCard
                  locale={locale}
                  email={email.trim().toLowerCase()}
                  where="fast"
                  lead={f.codeLead}
                  onVerified={() => {
                    setVerified(true);
                    void openCheckout();
                  }}
                />
              )}
              {errorBox}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/** A real sample, muted and looping, with the clinic's name on its plate (the hero's ClinicBadgeOverlay). */
function SamplePhone({ locale, name, placeholder, slug, plate }: { locale: Locale; name: string; placeholder: string; slug: string; plate?: { kind: "pill"; right: number } }) {
  // The plate's placeholder is the name field's own: "Your clinic" (fast-start text, before the colon).
  const empty = placeholder.split(/[:：]/)[0];
  // Reduced motion: the sample's poster frame, still (the name is on it all the same).
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.current?.pause();
  }, []);
  return (
    <PhoneFrame compact>
      <div className="relative h-full w-full" data-fast-sample>
        <video ref={video} src={sampleSrc(locale, slug, "mp4")} poster={sampleSrc(locale, slug, "jpg")} muted autoPlay loop playsInline preload="metadata" aria-hidden="true" className="h-full w-full object-cover" />
        <ClinicBadgeOverlay placeholder={empty} plate={plate} name={name} />
      </div>
    </PhoneFrame>
  );
}

