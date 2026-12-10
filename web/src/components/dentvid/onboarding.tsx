"use client";

import type { LogoQuality } from "@/remotion/logo-normalise";
import { logoChipBackground } from "@/lib/dentvid/logo-chip";
import { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeft, ArrowRight, Pencil } from "lucide-react";
import { dirOf, type Locale } from "@/content/dentvideo-locales";
import { appText, fmt } from "@/content/dentvideo-app";
import { PLAN_AFTER_CODE, funnelNote } from "@/content/dentvideo-funnel-notes";
import type { ClinicProfile } from "@/lib/dentvid/profile";
import { keepChoice, resumeAfterVerified, type CheckoutChoice, type CheckoutResume } from "@/lib/dentvid/checkout-resume";
import { STEP_COOKIE, TEASER_KEY, type OnboardingStep } from "@/lib/dentvid/onboarding";
import { clinicInitial, inkOn, teaserLogoFile } from "@/lib/dentvid/teaser-seed";
import { voiceText } from "@/content/dentvideo-voice";
import { BrandFields, ClinicDetailsFields, HandleField, LanguageField, NarratorVoiceField, useClinicDraft, type ClinicDraft } from "./clinic-form";
import { PlanPanel, tierName, type PlanOption } from "./plan-panel";
import { HelpLine } from "./help-line";
import { VerifiedNote, VerifyCard, type VerifyCardHandle } from "./verify-email";
import type { PreviewProfile } from "./live-preview";
import { trackDv } from "@/lib/dentvid/events-client";
import { Stepper } from "./stepper";
import { FieldError, ValidatingForm } from "./validating-form";
import { dvHref } from "@/lib/dentvid/host";

export { Stepper };

/** The live preview runs only in the browser (canvas/video, object URLs): load it there, lazily. */
const LivePreview = dynamic(() => import("./live-preview").then((m) => m.LivePreview), {
  ssr: false,
  loading: () => <PhoneSkeleton />,
});

function PhoneSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto aspect-[9/19.5] w-full max-w-[18rem] animate-pulse rounded-[2.6rem] bg-[#1b2523] p-[10px]">
      <div className="h-full rounded-[2.1rem] bg-[#0b3f3e]" />
    </div>
  );
}

function rememberStep(step: OnboardingStep) {
  try {
    const now = document.cookie.match(new RegExp(`(?:^|; )${STEP_COOKIE}=([^;]*)`))?.[1];
    // Remember the furthest step only: going back to edit does not lose "plan".
    if (now === "plan" && step !== "plan") return;
    document.cookie = `${STEP_COOKIE}=${step}; path=/; max-age=${60 * 60 * 24 * 90}; samesite=lax`;
  } catch {
    // cookies blocked: the server falls back to the preview step
  }
}

type Props = {
  locale: Locale;
  step: Exclude<OnboardingStep, "account">;
  initial?: Partial<ClinicProfile>;
  /** Signed URL of the saved logo. */
  logoUrl?: string | null;
  /** Migration 0032 is live: the clinic can keep its original logo file. */
  canKeepOriginal?: boolean;
  /** The saved logo's quality and plate decision (0032): its chip in the summary, its score. */
  logoQuality?: LogoQuality | null;
  plans: PlanOption[];
  /** Back from Dodo without paying. */
  checkoutCancelled?: boolean;
  /** …because the card was refused (not abandoned): "your payment didn't go through". */
  paymentFailed?: boolean;
  /** The signed-in account's address and whether it is confirmed (lib/dentvid/verify-email). */
  account?: { email: string; verified: boolean };
  /** Dev harness: show the code card without asking the server for a code. */
  autoSendCode?: boolean;
  /**
   * Arrived from a personalised demo link (/d/<token>) with no clinic yet:
   * the clinic as the demo showed it (name, city, country, language,
   * colour) and its logo, so nothing is retyped.
   */
  demo?: { token: string; profile: Partial<ClinicProfile>; logoUrl?: string | null };
  /** Under the voice cards, in this language (content/dentvideo-voice-note.ts, passed by the server page). */
  voiceNote?: string;
};

/**
 * Steps 2–4 of the paid funnel — clinic details, live preview, plan — in one
 * client component, so the profile being edited (and a logo not uploaded
 * yet) carries from step to step without a round trip. Each step's position
 * is kept in the URL (?step=) and the furthest one in a cookie, so a
 * returning visitor lands where they left off (lib/dentvid/onboarding.ts).
 */
export function Onboarding({ locale, step: initialStep, initial, logoUrl, canKeepOriginal, logoQuality, plans, checkoutCancelled, paymentFailed, account, autoSendCode = true, demo, voiceNote }: Props) {
  const t = appText(locale).onboarding;
  // A demo fills only a clinic that has no name yet; what the clinic saved always wins.
  const fromDemo = demo && !initial?.name ? demo : undefined;
  const draft = useClinicDraft({
    locale,
    initial: fromDemo ? { ...fromDemo.profile, ...initial } : initial,
    logoUrl: logoUrl ?? fromDemo?.logoUrl ?? null,
    canKeepOriginal,
    logoQuality,
    demoToken: demo?.token,
  });
  const [step, setStep] = useState(initialStep);
  // The address is confirmed once, wherever the code is entered: on the clinic step right after sign-up
  // (the code was emailed then) or at the plan step's gate. Checkout still refuses an unconfirmed address.
  const [emailVerified, setEmailVerified] = useState(account?.verified ?? true);

  useEffect(() => rememberStep(initialStep), [initialStep]);
  // Funnel (once per tab): the wizard's first live preview, and the preview step itself.
  useEffect(() => {
    if (step === "clinic" || step === "preview") trackDv("preview_started", { locale, props: { where: "wizard" }, once: "preview:wizard" });
    if (step === "preview") trackDv("preview_step_viewed", { locale, once: "preview-step" });
    if (step === "plan") trackDv("plan_viewed", { locale, once: "plan-step" });
  }, [step, locale]);

  // Arrived from the landing's "Try it with your logo": carry the name,
  // colour, language and logo over (a new clinic only).
  useEffect(() => {
    if (initial?.name) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(TEASER_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const seed = JSON.parse(raw) as { name?: string; brandColor?: string; logo?: string; logoName?: string };
      if (seed.name) draft.update("name", seed.name.slice(0, 80));
      if (seed.brandColor && /^#[0-9a-f]{6}$/i.test(seed.brandColor)) draft.update("brandColor", seed.brandColor.toLowerCase());
      // Decoded in place: fetch(dataUrl) is refused by the CSP (no data: in connect-src).
      const file = teaserLogoFile(seed.logo, seed.logoName);
      if (file) void draft.chooseLogo(file);
    } catch {
      // ignore a malformed seed
    }
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function go(next: Exclude<OnboardingStep, "account">) {
    setStep(next);
    rememberStep(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("step", next);
      url.searchParams.delete("billing");
      url.searchParams.delete("payment");
      window.history.replaceState(null, "", url.toString());
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main lang={locale} dir={dirOf(locale)} className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="dv-grid absolute inset-x-0 top-0 -z-10 h-[40rem]" />
      <div aria-hidden="true" className="absolute -end-40 top-0 -z-10 h-[30rem] w-[30rem] rounded-full bg-[#cfe6e0] opacity-60 blur-3xl" />
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <Stepper locale={locale} current={step} />
        {account && <FunnelAccount locale={locale} email={account.email} />}
        {step === "clinic" && account && <EarlyVerify locale={locale} email={account.email} verified={emailVerified} wasVerified={account.verified} autoSend={autoSendCode} onVerified={() => setEmailVerified(true)} />}
        {step === "clinic" && <ClinicStep locale={locale} draft={draft} onDone={() => go("preview")} />}
        {step === "preview" && <PreviewStep locale={locale} draft={draft} voiceNote={voiceNote} onBack={() => go("clinic")} onDone={() => go("plan")} />}
        {step === "plan" && (
          <PlanStep
            locale={locale}
            preview={draft.preview}
            country={draft.p.country}
            plans={plans}
            cancelled={!!checkoutCancelled}
            declined={!!paymentFailed}
            onEdit={() => go("preview")}
            account={account ? { ...account, verified: emailVerified } : undefined}
            autoSendCode={autoSendCode}
          />
        )}
      </div>
    </main>
  );
}

/**
 * Who is signed in, and a way out. The funnel's header keeps only the logo,
 * and the app header (with its sign-out) is for paying clinics: before this,
 * a clinic that signed up with the wrong address, or on a shared practice
 * computer, could not sign out at all until it paid.
 */
export function FunnelAccount({ locale, email }: { locale: Locale; email: string }) {
  const t = appText(locale).chrome;
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    setLeaving(true);
    const { signOutDentvideo } = await import("@/lib/dentvid/sign-out-client");
    await signOutDentvideo();
    try {
      // The next account on this browser starts from its own step (a returning
      // clinic resumes from its recorded progress: lib/dentvid/onboarding resolveStep).
      document.cookie = `${STEP_COOKIE}=; path=/; max-age=0; samesite=lax`;
    } catch {
      // cookies blocked
    }
    window.location.assign(dvHref(`/dentvideo/start?mode=signin&lang=${encodeURIComponent(locale)}`));
  }
  return (
    <p className="mt-3 flex items-center justify-center gap-x-2 text-sm text-dv-muted">
      {/* One line, a long address shortened ("· Sign out" opened a line of its own). */}
      <span dir="ltr" title={email} className="min-w-0 truncate">{email}</span>
      {/* The dot travels with the button: on a phone a long address fills the line, and a lone "·" opened the next one. */}
      <span data-funnel-signout className="inline-flex items-center gap-x-2 whitespace-nowrap">
        <span aria-hidden="true">·</span>
        <button type="button" onClick={signOut} disabled={leaving} className="inline-flex min-h-11 items-center rounded-md px-1 font-medium text-dv-teal underline-offset-4 hover:underline disabled:opacity-60">
          {leaving ? t.signingOut : t.signOut}
        </button>
      </span>
    </p>
  );
}

/** Kept for the tab: "Later" was pressed, so the early code card stays away on a reload or after "Edit details". */
export const VERIFY_LATER_KEY = "dv-verify-later";

/**
 * The email code, asked for right after sign-up: the code is in the inbox at that moment, and a clinic that
 * enters it here meets no gate at the plan step. It can wait ("I'll do this later"): the clinic and preview
 * steps never needed a confirmed address, and the plan step still asks before checkout
 * (api/dentvideo/checkout refuses an unconfirmed one).
 */
export function EarlyVerify({ locale, email, verified, wasVerified, autoSend, onVerified }: { locale: Locale; email: string; verified: boolean; wasVerified: boolean; autoSend: boolean; onVerified: () => void }) {
  // Drawn with the page (the server renders it, so the form below never jumps down after loading); only a
  // tab that already pressed "Later" takes it away again, after mount.
  const [later, setLater] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(VERIFY_LATER_KEY) === "1") setLater(true);
    } catch {
      // storage blocked: the card stays
    }
  }, []);
  if (wasVerified) return null;
  if (verified) {
    return (
      <div className="mt-6" data-early-verify="done">
        <VerifiedNote locale={locale} early />
      </div>
    );
  }
  if (later) return null;
  return (
    <div className="mt-6" data-early-verify="card">
      <VerifyCard
        locale={locale}
        email={email}
        autoSend={autoSend}
        where="signup"
        onVerified={onVerified}
        onLater={() => {
          setLater(true);
          try {
            sessionStorage.setItem(VERIFY_LATER_KEY, "1");
          } catch {
            // storage blocked: away for this page view
          }
        }}
      />
    </div>
  );
}

function StepHeader({ title, lead }: { title: string; lead: string }) {
  return (
    <header className="mx-auto mt-10 max-w-3xl text-center sm:mt-14">
      <h1 className="dv-display dv-h-page text-dv-ink">{title}</h1>
      <p className="mx-auto mt-4 max-w-2xl text-pretty text-[1.0625rem] leading-relaxed text-dv-body">{lead}</p>
    </header>
  );
}

function useSave(draft: ClinicDraft, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await draft.save();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

function ClinicStep({ locale, draft, onDone }: { locale: Locale; draft: ClinicDraft; onDone: () => void }) {
  const text = appText(locale);
  const t = text.onboarding;
  const { busy, error, submit } = useSave(draft, onDone);
  return (
    <>
      <StepHeader title={t.clinicTitle} lead={t.clinicLead} />
      <ValidatingForm locale={locale} onSubmit={submit} className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
        <div className="dv-card p-5 sm:p-8">
          <ClinicDetailsFields draft={draft} locale={locale} moreLabel={t.moreDetails} />
          <div className="mt-8 border-t border-dv-line pt-7">
            <h2 className="text-base font-semibold text-dv-ink">{t.brandHeading}</h2>
            <p className="mt-1 text-sm text-dv-muted">{t.brandHint}</p>
            <div className="mt-5">
              <BrandFields draft={draft} locale={locale} />
            </div>
          </div>
          {error && (
            <>
              <p className="mt-6 rounded-xl bg-[#fbeaea] px-4 py-3 text-sm text-[#8a1f1f]" role="alert">{error}</p>
              <HelpLine locale={locale} code="clinic-save" message={error} />
            </>
          )}
          <button type="submit" disabled={busy} className="dv-btn dv-btn-primary group mt-8 w-full px-7 py-4 text-base sm:w-auto">
            {busy ? text.form.saving : t.clinicNext}
            {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />}
          </button>
        </div>
        {/* A first glimpse while typing; the next step is the full preview. */}
        <aside className="hidden lg:block" aria-hidden="true" inert>
          <div className="sticky top-24">
            <LivePreview profile={draft.preview} />
          </div>
        </aside>
      </ValidatingForm>
    </>
  );
}

function PreviewStep({ locale, draft, voiceNote, onBack, onDone }: { locale: Locale; draft: ClinicDraft; voiceNote?: string; onBack: () => void; onDone: () => void }) {
  const text = appText(locale);
  const t = text.onboarding;
  const f = text.form;
  // Unchanged since the last save: nothing to upload, just move on.
  const { busy, error, submit } = useSave(draft, onDone);
  // A failed save says why under the "Looks good" that was tapped (the phone's top one is two screens up).
  // Set only while the top button's own click submits the form. That button is type="button", so it is never
  // the form's default button: Enter in a field (desktop, or a phone keyboard's Go) is always "bottom",
  // where the error shows beside the field. Reading the event's submitter put it in the hidden top box (lg).
  const [from, setFrom] = useState<"top" | "bottom">("bottom");
  const topTap = useRef(false);
  const next = (e: React.FormEvent) => {
    setFrom(topTap.current ? "top" : "bottom");
    return draft.dirty ? submit(e) : (e.preventDefault(), onDone());
  };
  const formId = `${useId()}-preview-form`;
  // A failed save off screen (Enter in the name field leaves the form's foot a screen below): bring it into view.
  const alertRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const a = alertRef.current;
    if (!error || !a) return;
    const r = a.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) a.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [error, from]);
  const saveError = error && (
    <>
      <p ref={alertRef} className="mt-6 rounded-xl bg-[#fbeaea] px-4 py-3 text-sm text-[#8a1f1f]" role="alert">{error}</p>
      <HelpLine locale={locale} code="clinic-save" message={error} />
    </>
  );
  return (
    <>
      <StepHeader title={t.previewTitle} lead={t.previewLead} />
      <div className="mt-10 grid items-start gap-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div className="relative lg:sticky lg:top-24">
          <div aria-hidden="true" className="absolute left-1/2 top-1/2 -z-10 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-3xl" style={{ background: draft.p.brandColor }} />
          <div className="mx-auto w-full max-w-[14.5rem] sm:max-w-[19rem] lg:max-w-[21rem]">
            <LivePreview profile={draft.preview} track="wizard" />
          </div>
          <p className="mx-auto mt-6 max-w-sm text-center text-xs leading-relaxed text-dv-muted">{t.previewNote}</p>
          {/* Phones: "Looks good" under the preview too (the form below is two screens long); it submits that form. */}
          <div className="mx-auto mt-5 max-w-sm lg:hidden" data-preview-next="top">
            <button type="button" aria-controls={formId} onClick={() => submitFromTop(document.getElementById(formId), topTap)} disabled={busy} className="dv-btn dv-btn-primary group w-full px-7 py-4 text-base">
              {busy ? f.saving : t.previewNext}
              {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />}
            </button>
            {from === "top" && saveError}
          </div>
        </div>

        <ValidatingForm id={formId} locale={locale} onSubmit={next} className="dv-card p-5 sm:p-8">
          <h2 className="dv-display text-[1.875rem] leading-tight">{t.previewControls}</h2>
          <div className="mt-6 grid gap-5">
            <label className="block text-sm font-semibold text-dv-ink">
              {f.clinicName}
              <input required data-field="name" value={draft.p.name} onChange={draft.set("name")} className="dv-field" />
              <FieldError name="name" />
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <HandleField draft={draft} t={f} />
              <LanguageField draft={draft} t={f} />
            </div>
            <div className="border-t border-dv-line pt-5">
              <BrandFields draft={draft} locale={locale} />
            </div>
            {/* The narrator: hear both voices in the videos' language, pick one. */}
            <div className="border-t border-dv-line pt-5" data-onboarding-voice>
              <NarratorVoiceField draft={draft} locale={locale} heading={{ title: voiceText(locale).heading, lead: voiceText(locale).lead, note: voiceNote }} />
            </div>
          </div>
          {from === "bottom" && saveError}
          <button type="submit" disabled={busy} className="dv-btn dv-btn-primary group mt-8 w-full px-7 py-4 text-base">
            {busy ? f.saving : t.previewNext}
            {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />}
          </button>
          <button type="button" onClick={onBack} className="mx-auto mt-3 flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {t.editDetails}
          </button>
        </ValidatingForm>
      </div>
    </>
  );
}

/**
 * The phone's top "Looks good" (under the preview): submits the step's form with `mark` set for exactly the
 * length of that submit (requestSubmit dispatches synchronously), so the form's onSubmit knows it came from
 * here. A browser without requestSubmit (Safari < 16) gets a plain submit event, which React handles alike.
 */
export function submitFromTop(form: unknown, mark: { current: boolean }): void {
  const f = form as { requestSubmit?: () => void; dispatchEvent?: (e: Event) => boolean } | null;
  if (!f) return;
  mark.current = true;
  try {
    if (typeof f.requestSubmit === "function") f.requestSubmit();
    else f.dispatchEvent?.(new Event("submit", { bubbles: true, cancelable: true }));
  } finally {
    mark.current = false;
  }
}

/** A name with a word of 10+ letters does not fit beside the plan step's "Back" on a phone (8–13 fit). */
export function recapStacks(name: string): boolean {
  return name.split(/\s+/).some((w) => [...w].length >= 10);
}

function PlanStep({
  locale,
  preview,
  country,
  plans,
  cancelled,
  declined,
  onEdit,
  account,
  autoSendCode,
}: {
  locale: Locale;
  preview: PreviewProfile;
  /** The clinic's country: the plan cards show the currency the checkout charges. */
  country?: string | null;
  plans: PlanOption[];
  cancelled: boolean;
  declined: boolean;
  onEdit: () => void;
  account?: { email: string; verified: boolean };
  autoSendCode: boolean;
}) {
  const t = appText(locale).onboarding;
  // Checkout waits for a confirmed address; the clinic and preview steps never do.
  const [verified, setVerified] = useState(account?.verified ?? true);
  const [justVerified, setJustVerified] = useState(false);
  const card = useRef<VerifyCardHandle>(null);
  // The plan chosen before the address was confirmed: checkout opens for it once the code is in (lib/dentvid/checkout-resume).
  const [pending, setPending] = useState<CheckoutChoice | null>(null);
  const [resume, setResume] = useState<CheckoutResume | null>(null);
  const stacked = recapStacks(preview.name);
  return (
    <>
      <StepHeader title={t.planTitle} lead={t.planLead} />
      {cancelled && (
        <p role="status" className="mx-auto mt-8 max-w-[60rem] rounded-xl bg-[#fdf1dc] px-4 py-3 text-center text-sm text-[#7a4b00]">
          {declined ? appText(locale).billing.paymentFailed : t.cancelled}
        </p>
      )}
      {/* Phones: a long compound broke mid-word beside "Back" ("Zahnarztp|raxis"); under 360 px any name. Then "Back" goes under it. */}
      <div
        data-recap-stacked={stacked || undefined}
        className={`mx-auto mt-10 flex max-w-[60rem] items-center gap-x-4 gap-y-2 rounded-2xl bg-white/80 p-3 pe-4 shadow-[var(--dv-shadow-1)] backdrop-blur ${stacked ? "max-sm:flex-wrap" : "max-[359px]:flex-wrap"}`}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ background: preview.brandColor }}>
          {preview.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- object URL or signed URL
            <img src={preview.logoUrl} alt="" className="max-h-9 max-w-9 rounded object-contain p-0.5" style={{ background: logoChipBackground(preview.logoFixed) }} />
          ) : (
            // No logo: the clinic's initial, as the sign-up recap draws it, not an empty colour square.
            <span aria-hidden="true" data-recap-initial className="text-lg font-semibold" style={{ color: inkOn(preview.brandColor ?? "") }}>
              {clinicInitial(preview.name, locale)}
            </span>
          )}
        </span>
        <span className={`min-w-0 flex-1 ${stacked ? "max-sm:basis-[calc(100%-4rem)]" : "max-[359px]:basis-[calc(100%-4rem)]"}`}>
          <span className="block text-xs font-medium uppercase tracking-[0.08em] text-dv-muted">{t.planRecap}</span>
          <span className="line-clamp-2 block font-semibold leading-snug text-dv-ink [overflow-wrap:anywhere]">{preview.name || "—"}</span>
        </span>
        <button type="button" onClick={onEdit} className={`dv-btn dv-btn-secondary shrink-0 px-4 py-2 text-sm !text-dv-teal ${stacked ? "max-sm:ms-16" : "max-[359px]:ms-16"}`}>
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          {t.back}
        </button>
      </div>
      {account && !verified && (
        <div className="mt-6">
          {pending && (
            <p role="status" className="mx-auto mb-3 max-w-[60rem] rounded-xl bg-[#e6f2ef] px-4 py-3 text-sm font-medium text-[#0f5c5c]" data-testid="dv-plan-after-code">
              {fmt(funnelNote(PLAN_AFTER_CODE, locale), { plan: tierName(locale, pending.tier) })}
            </p>
          )}
          <VerifyCard
            ref={card}
            locale={locale}
            email={account.email}
            autoSend={autoSendCode}
            onVerified={() => {
              setVerified(true);
              setJustVerified(true);
              setResume(resumeAfterVerified(pending, Date.now()));
              setPending(null);
            }}
          />
        </div>
      )}
      {justVerified && (
        <div className="mt-6">
          <VerifiedNote locale={locale} />
        </div>
      )}
      <div className="mt-6">
        <PlanPanel
          locale={locale}
          state="trial"
          options={plans}
          country={country}
          language={preview.language}
          bare
          resume={resume}
          onNeedsVerification={
            account
              ? (choice: CheckoutChoice) => {
                  setPending(keepChoice(choice));
                  setVerified(false);
                  setJustVerified(false);
                  setTimeout(() => card.current?.focus(), 0);
                }
              : undefined
          }
        />
      </div>
    </>
  );
}
