import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Mail, Plus } from "lucide-react";
import { LANDING, dirOf, type Locale } from "@/content/dentvideo";
import { landingSamples, sampleSrc, type SampleVideo as SampleClip } from "@/content/dentvideo-samples";
import { EXAMPLES_PATH, EXAMPLES_UI, examplePath } from "@/content/dentvideo-examples";
import { GROUP_CONTACT, groupMailto } from "@/content/dentvideo-group";
import { SHOWCASE } from "@/content/dentvideo-showcase";
import { OPERATOR } from "@/content/guides/operator";
import { ENTITY } from "@/content/guides/entity";
import { ABOUT_PATH } from "@/content/guides/ui";
import { HOW_SHOT_SIZES, type HowShot } from "@/content/landing/how-shots";
import { homeFaq, homeTierFeatures } from "@/content/landing/home";
import { landingJsonLd } from "@/lib/dentvid/seo";
import { dvHref } from "@/lib/dentvid/host";
import { typeset } from "@/lib/dentvid/typeset";
import { AdHeroVideo, PhoneFrame, type HeroPick } from "./phone";
import { CurrencyNote, FromPrice, PriceRegion, TaxSuffix, TierPrice } from "./price";
import { SampleVideo } from "./sample-video";
import { Teaser } from "./teaser";
import { LandingView, TrackedLink, TryLink } from "./track";
import { LandingEngagement } from "./engagement";
import { ClinicBadgeOverlay, HeroNameForm } from "./hero-name";
import { HtmlLang } from "./guide-parts";
import { LanguageHint } from "./lang-hint";
import { H2, Section, Tick } from "./landing-parts";

/**
 * The DentVideo home page, in every language: five sections (redesign 2026-12-10, scratchpad DENTVIDEO-TASARIM.md;
 * the owner judged the 16-section page "not professional, not simple").
 *
 *   1. Hero: one sentence, one lead, ONE action (the clinic-name field, down to the logo preview), a playing sample.
 *   2. Real samples, then the live logo preview (Teaser, #try): the honest proof, the visitor's own clinic on a video.
 *   3. How it works in three steps, with one trust line linking to what we check and what we can't.
 *   4. The two plans (prices from lib/dentvid/pricing.ts), Group as a contact row.
 *   5. Six questions, then the one action again.
 *
 * Everything else the page used to carry (what arrives every Monday in detail, what changes, approval, the advertising
 * rules, the comparison, scope, who it is for, who is behind it) is on the About page, unchanged
 * (components/dentvid/landing-details.tsx). The guides are one link in the footer, the languages in the header and footer.
 *
 * Everything here is a server component: static text, real images and the small client islands (the hero video and
 * name field, the logo preview, the sample players). Links to other pages carry prefetch={false}: a phone scrolling
 * the page fetched every one of them ahead (683 KB of page data on the English landing, see chrome.tsx DvFooter).
 */

/** The landing's plan cards, in order: Starter, Practice (Group follows as "Contact us"). */
const TIER_IDS = ["starter", "practice"] as const;

const duration = (s: number) => `0:${String(s).padStart(2, "0")}`;

/** "How it works": one element per step (StepShot), in step order. */
const HOW_SHOTS = ["setup", "week", "card"] as const satisfies readonly HowShot[];
const howShotSrc = (locale: Locale, name: HowShot) => `/dentvideo/landing/${locale}/how-${name}.webp`;

/**
 * The one element of a real app screen that a step is about (the clinic details card, the week card, a video card ready
 * to approve), shown whole: no crop, no fade, no device frame. Captured on a transparent page at device scale 2 by
 * scripts/dentvideo-landing-shots.mjs from the dev harness's five-video week, so its numbers agree with the step, and
 * never shown wider than it was laid out (max-width: half its pixel width), so it is always at least 2x sharp.
 * The card's own hairline edge is the only frame; a soft drop shadow (it follows the rounded corners) lifts it.
 * Sized, lazy, never part of the first paint.
 */
function StepShot({ locale, name, alt, className = "" }: { locale: Locale; name: HowShot; alt: string; className?: string }) {
  const [w, h] = HOW_SHOT_SIZES[locale][name];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed-size WebP; next/image would add a client hop for nothing
    <img
      src={howShotSrc(locale, name)}
      alt={alt}
      width={w}
      height={h}
      loading="lazy"
      decoding="async"
      className={`dv-shot block h-auto w-full drop-shadow-[0_16px_22px_rgba(8,46,45,0.13)] ${className}`}
      style={{ maxWidth: `${w / 2}px` }}
    />
  );
}

/** A sample as the hero phone plays it. One without a measured loop starts on the hook all the same. */
function heroPick(locale: Locale, v: SampleClip): HeroPick {
  return { slug: v.slug, src: sampleSrc(locale, v.slug, "mp4"), poster: sampleSrc(locale, v.slug, "jpg"), title: v.name, loop: v.hero ?? { start: 0.9, skip: [] } };
}

/* ------------------------------------------------------------------ */
/* 1 Hero                                                               */
/* ------------------------------------------------------------------ */

function Hero({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  const hero = landingSamples(locale)[0];
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#f4efe6] via-[#f8f4ee] to-dv-paper">
      {/*
        Phones: the sentence, the lead, the one action (the clinic's name), the price line, then the playing sample.
        From lg: the copy on the left, the phone on the right.
        A visit from one of our paid social ads (html[data-dv-paid], set before the first paint by lib/dentvid/paid-landing):
        on phones and tablets the headline, then the playing sample (smaller), then the name field, all on the first
        screen; the lead and the rest follow, and the visitor's clinic name rides on the video's plate.
        dentvideo.css "Paid social first screen".
      */}
      <div className="dv-hero-grid mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 pb-14 pt-6 [grid-template-areas:'text'_'phone'_'facts'] sm:px-6 sm:pt-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:grid-rows-[auto_1fr] lg:gap-y-6 lg:pb-24 lg:pt-20 lg:[grid-template-areas:'text_phone'_'facts_phone']">
        <div className="dv-rise dv-hero-text min-w-0 [grid-area:text] lg:self-end">
          <div className="dv-hero-head min-w-0">
            <h1 className="dv-display dv-h1 text-balance text-dv-ink">{c.hero.h1}</h1>
          </div>
          <p className="dv-hero-lead mt-4 max-w-[36rem] text-base leading-relaxed text-dv-body sm:mt-5 sm:text-lg">{c.hero.lead}</p>
          {/*
            The one action, the same for every visitor: the clinic's name, then down to the logo preview (#try), which
            plays it on a real video. The sign-up (/start) is the next step from there. (A logo file is rarely at hand
            in an in-app browser; a name is enough.)
          */}
          <div className="dv-hero-actions min-w-0" data-cta="hero">
            <HeroNameForm locale={locale} label={c.teaser.name} placeholder={c.teaser.namePlaceholder} cta={c.hero.cta} className="mt-6 max-w-[34rem] sm:mt-8" />
          </div>
          <p className="dv-hero-hint mt-3 text-[0.9375rem] leading-relaxed text-dv-muted">
            <span className="font-medium text-dv-ink">{c.hero.ctaHint}</span>
            <span aria-hidden="true"> · </span>
            <a href="#pricing" className="underline decoration-dv-line underline-offset-4 hover:decoration-dv-teal">
              <FromPrice locale={locale} template={c.pricing.from} /> <TaxSuffix locale={locale} />
            </a>
            <span aria-hidden="true"> · </span>
            {c.hero.priceNote}
          </p>
        </div>

        {/*
          The one-sentence definition (content/guides/entity.ts), the same words as the About page, llms.txt and the
          structured data: what an answer engine quotes when asked "what is DentVideo?". Small, under the action.
        */}
        <div className="min-w-0 [grid-area:facts] lg:self-start">
          <p className="max-w-[36rem] border-t border-dv-line pt-5 text-sm leading-relaxed text-dv-muted" data-definition>
            {typeset(locale, ENTITY[locale].definition)}
          </p>
        </div>

        <div className="dv-hero-phone relative mx-auto w-full max-w-[14.5rem] [grid-area:phone] sm:max-w-[16.5rem] lg:max-w-[19rem] lg:self-center">
          {/* A soft halo and two hairline lens rings behind the phone (CSS only, no image). */}
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2">
            <div className="dv-halo absolute inset-0 rounded-full" />
            <div className="dv-rings absolute inset-[30%] max-sm:hidden" />
          </div>
          <PhoneFrame>
            {hero ? (
              <AdHeroVideo locale={locale} first={heroPick(locale, hero)} others={landingSamples(locale).slice(1).map((v) => heroPick(locale, v))} labels={c.video} />
            ) : null}
            {/* A paid social visit: the visitor's clinic on the plate, not the demo clinic's (hero-name.tsx). */}
            {hero ? <ClinicBadgeOverlay placeholder={c.teaser.namePlaceholder} className="dv-paid-only" /> : null}
          </PhoneFrame>
          {/* The app's own words, beside the phone (from md up; on a phone the video speaks for itself). */}
          <p aria-hidden="true" className="dv-glass-note dv-hero-note absolute -start-32 top-[20%] hidden items-center gap-2.5 py-2 pe-4 ps-2 text-[0.8125rem] font-semibold text-dv-ink md:flex">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-dv-teal-50 ring-1 ring-inset ring-dv-teal/20">
              <span className="h-2 w-2 rounded-full bg-dv-teal" />
            </span>
            {c.mock.ready}
          </p>
          <p aria-hidden="true" className="dv-glass-note dv-hero-note absolute -end-20 bottom-[18%] hidden items-center gap-2.5 py-2 pe-4 ps-2 text-[0.8125rem] font-semibold text-dv-ink md:flex">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-dv-teal text-white">
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
            {c.mock.copied}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 2 What arrives on Monday: the real samples (the logo preview follows) */
/* ------------------------------------------------------------------ */

function Samples({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  const week = landingSamples(locale);
  if (week.length === 0) return null;
  return (
    // The sideways-scrolling row below is its own compositing layer on phones: no grain on this section.
    <section id="samples" aria-labelledby="samples-heading" className="scroll-mt-20 border-y border-dv-line bg-dv-sand">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20 lg:py-24">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
          <div>
            <H2 id="samples-heading">{c.monday.heading}</H2>
            <p className="mt-4 flex items-center gap-2 text-sm font-medium text-dv-muted">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-dv-teal" />
              {c.samples.badge}
            </p>
          </div>
          <p className="max-w-xl text-[1.0625rem] leading-relaxed text-dv-body">{c.samples.text}</p>
        </div>
        {/* On phones this row scrolls sideways, so keyboard users can focus and scroll it too. */}
        <ul tabIndex={0} aria-label={c.samples.heading} className="-mx-4 mt-10 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto rounded-2xl px-4 pb-4 [scrollbar-width:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dv-teal sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-8 sm:overflow-visible sm:px-0 lg:mt-12 lg:gap-12">
          {week.map(({ slug, name, seconds, topic }, i) => (
            <li key={slug} className="w-[68%] shrink-0 snap-start sm:w-auto">
              <PhoneFrame className="mx-auto max-w-[17rem]" tightShadow>
                <SampleVideo src={sampleSrc(locale, slug, "mp4")} poster={sampleSrc(locale, slug, "jpg")} title={name} playLabel={c.video.play} locale={locale} slug={slug} />
              </PhoneFrame>
              <div className="mx-auto mt-4 max-w-[17rem]">
                {/* Each sample has its own page: what it covers, its on-screen text, and how to get your own. */}
                <Link prefetch={false} href={dvHref(examplePath({ locale, slug }))} className="block min-h-11 py-1 text-[0.9375rem] font-semibold leading-snug text-dv-ink underline decoration-dv-teal/30 underline-offset-[3px] hover:decoration-dv-teal">
                  {topic}
                </Link>
                <p className="text-[0.8125rem] text-dv-muted">
                  <span>{SHOWCASE[locale].videoOf.replace("{n}", String(i + 1))}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums" dir="ltr">{duration(seconds)}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
        {/* Every video, in four short facts: one quiet row, not another list of ticks. */}
        <ul className="mt-8 flex flex-wrap gap-2 sm:mt-10 sm:justify-center" data-specs>
          {c.samples.specs.map((s) => (
            <li key={s} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-dv-ink ring-1 ring-inset ring-dv-line">
              {s}
            </li>
          ))}
        </ul>
        <p className="mt-6 sm:text-center">
          <Link prefetch={false} href={dvHref(EXAMPLES_PATH[locale])} className="dv-link inline-flex min-h-11 items-center gap-1.5 font-semibold" data-testid="landing-examples-link">
            {EXAMPLES_UI[locale].seeAll}
            <ArrowUpRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 3 How it works                                                       */
/* ------------------------------------------------------------------ */

function How({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  const h = c.how;
  return (
    <Section id="how" labelledBy="how-heading" className="border-t border-dv-line">
      <H2 id="how-heading">{h.heading}</H2>
      <ol className="mt-8 grid gap-12 sm:mt-10 sm:gap-16 lg:mt-12 lg:grid-cols-3 lg:grid-rows-[auto_auto] lg:gap-x-6 lg:gap-y-0">
        {h.steps.map((s, i) => (
          // Phones: the words, then the element of the real screen they describe, whole and at its own size.
          // Tablets: words and element side by side. From lg: a card whose element sits in a tinted panel above the
          // words (dentvideo.css .dv-step); the three panels and the three texts share rows (subgrid), so the numbers
          // and titles line up whatever each language's element and text measure.
          <li key={s.title} className="dv-step grid content-start gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-10 lg:row-span-2 lg:grid-cols-1 lg:grid-rows-subgrid lg:items-stretch lg:gap-0">
            <div className="dv-step-panel order-2 flex items-center justify-center lg:order-none">
              <StepShot locale={locale} name={HOW_SHOTS[i]} alt={h.shots[i]} />
            </div>
            <div className="sm:max-w-md lg:max-w-none lg:px-7 lg:pb-8 lg:pt-6">
              <span aria-hidden="true" className="dv-index">{i + 1}</span>
              <h3 className="mt-4 text-balance text-lg font-semibold leading-snug tracking-tight text-dv-ink">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-dv-body">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {/* The one trust line: approval, the two checks, not legal advice; the full "what we check, and what we can't" is on the About page. */}
      <div className="mt-12 flex gap-3.5 rounded-[1.25rem] bg-dv-teal-50/60 p-5 ring-1 ring-inset ring-dv-teal/15 sm:mt-16 sm:p-6" data-trust-line>
        <Tick />
        <p className="text-[0.9375rem] leading-relaxed text-dv-body">
          {h.trust}{" "}
          <Link prefetch={false} href={dvHref(`${ABOUT_PATH[locale]}#rules`)} className="dv-link inline-flex items-center gap-1 font-semibold">
            {c.rules.heading}
            <ArrowRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* 4 Pricing                                                            */
/* ------------------------------------------------------------------ */

function Pricing({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  const p = c.pricing;
  const start = dvHref(`/dentvideo/start?lang=${locale}`);
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-20 border-t border-dv-line bg-gradient-to-b from-dv-paper to-[#f6f1e9]">
      {/* Shows EUR / TL instead of USD where that is what Dodo charges the visitor (the hero's "from" price too). */}
      <PriceRegion locale={locale} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20 lg:py-24">
        <H2 id="pricing-heading" className="mx-auto max-w-3xl sm:text-center">{p.heading}</H2>

        {/* From md: the two plans side by side, Group as a slim row across under them (it has no price to compare). */}
        <ul className="mx-auto mt-10 grid max-w-[56rem] gap-5 md:grid-cols-2 md:items-stretch lg:mt-12 lg:gap-6">
          {p.tiers.map((tier, i) => {
            const featured = i === 1;
            return (
              <li key={tier.name} data-tier={TIER_IDS[i]} className={`relative flex flex-col rounded-[1.5rem] p-7 sm:p-8 ${featured ? "dv-featured" : "dv-card"}`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold text-dv-ink">{tier.name}</h3>
                  {featured && <span className="rounded-full bg-dv-teal-50 px-3 py-1 text-xs font-semibold text-dv-teal ring-1 ring-inset ring-dv-teal/25">{p.recommended}</span>}
                </div>
                {/* Held to the same height from md up, so the prices of the side-by-side plans sit on one line. */}
                <p className="mt-1 text-sm leading-relaxed text-dv-muted md:min-h-[2lh]">{tier.blurb}</p>
                <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
                  <span dir="ltr" className="dv-price text-[3rem] font-semibold leading-none tracking-tight text-dv-ink sm:text-[3.25rem]">
                    <TierPrice locale={locale} tier={TIER_IDS[i]} />
                  </span>
                  <span className="text-[0.9375rem] font-medium text-dv-muted">{p.perMonth}</span>
                  <span className="text-xs font-medium text-dv-muted" data-tax>
                    <TaxSuffix locale={locale} />
                  </span>
                </p>
                {/* Three lines per plan (all five are on the About page). dv-keep-words: break between words only. */}
                <ul className="dv-keep-words mt-6 space-y-3 border-t border-dv-line pt-6">
                  {homeTierFeatures(c, i as 0 | 1).map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[0.9375rem] leading-snug text-dv-body">
                      <Tick />
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-8">
                  <TrackedLink href={start} locale={locale} where="pricing" className={`dv-btn w-full text-balance px-5 py-3.5 text-[0.9375rem] ${featured ? "dv-btn-primary" : "dv-btn-secondary !text-dv-teal"}`}>
                    {p.cta}
                    <ArrowRight className="dv-nudge h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </TrackedLink>
                </div>
              </li>
            );
          })}
          <GroupRow locale={locale} />
        </ul>

        {/* Two short facts, each with its own tick, so neither line starts with a stray separator on a phone. */}
        <ul className="mx-auto mt-8 flex max-w-4xl flex-col gap-2 text-sm text-dv-muted sm:flex-row sm:justify-center sm:gap-6">
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-dv-teal" aria-hidden="true" />
            <span>{p.cancel}</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-dv-teal" aria-hidden="true" />
            <span>
              <CurrencyNote template={p.note} />
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}

/** Group (multi-location): no price, no checkout. One slim row: "Contact us" by email, subject in the page's language. */
function GroupRow({ locale }: { locale: Locale }) {
  const g = GROUP_CONTACT[locale];
  return (
    <li className="flex flex-col gap-3 rounded-[1.25rem] bg-white/70 px-6 py-5 ring-1 ring-inset ring-dv-line md:col-span-2 lg:flex-row lg:items-center lg:justify-between lg:gap-8" data-tier="group">
      <p className="text-[0.9375rem] leading-snug">
        <span className="font-semibold text-dv-ink">{g.name}</span>
        <span aria-hidden="true" className="text-dv-muted"> · </span>
        <span className="font-medium text-dv-teal">{g.price}</span>
      </p>
      <a href={groupMailto(locale)} className="dv-link inline-flex min-h-11 items-center gap-2 font-semibold lg:shrink-0">
        <Mail className="h-4 w-4" aria-hidden="true" />
        {g.cta}
      </a>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* 5 Questions, and the one action again                                */
/* ------------------------------------------------------------------ */

function Faq({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  return (
    <Section id="faq" labelledBy="faq-heading" className="border-t border-dv-line" inner="grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
      <div>
        <div className="lg:sticky lg:top-28">
          <H2 id="faq-heading">{c.faqHeading}</H2>
          {/* Who answers when the list does not. */}
          <p className="mt-5 max-w-xs text-[0.9375rem] leading-relaxed text-dv-body">
            {c.trust.contact}{" "}
            <a href={`mailto:${OPERATOR.productEmail}`} className="dv-link font-semibold" dir="ltr">
              {OPERATOR.productEmail}
            </a>
          </p>
        </div>
      </div>
      {/* The six the home page answers; the landing's FAQPage structured data lists exactly these (lib/dentvid/seo). */}
      <div className="divide-y divide-dv-line border-y border-dv-line">
        {homeFaq(c).map((f, i) => (
          <details key={f.q} className="group" open={i === 0}>
            <summary className="flex min-h-11 cursor-pointer items-start justify-between gap-6 text-balance py-5 text-start text-[1.0625rem] font-semibold leading-snug text-dv-ink">
              {f.q}
              <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-dv-teal ring-1 ring-dv-line transition-transform duration-200 group-open:rotate-45">
                <Plus className="h-4 w-4" />
              </span>
            </summary>
            <p className="-mt-1 max-w-2xl pb-6 pe-10 leading-relaxed text-dv-body">{f.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

function Final({ locale }: { locale: Locale }) {
  const f = LANDING[locale].final;
  return (
    <section aria-labelledby="final-heading" className="px-4 pb-16 sm:px-6 sm:pb-24" data-final>
      {/* The page's last word on deep teal: the one action again, with the price beside it. */}
      <div className="dv-on-dark dv-grain relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-dv-teal-900 px-6 py-14 text-center sm:px-10 sm:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-[#167269]/60 blur-3xl" />
        <H2 id="final-heading" className="mx-auto max-w-2xl !text-white">{f.heading}</H2>
        <TryLink locale={locale} where="final" className="dv-btn dv-btn-light mt-8 text-balance px-7 py-4 text-base">
          {f.cta}
          <ArrowRight className="dv-nudge h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </TryLink>
        <p className="mt-5 text-sm text-[#a9c7c1]">
          <FromPrice locale={locale} template={f.small} />
        </p>
      </div>
    </section>
  );
}

export function DentVideoLanding({ locale }: { locale: Locale }) {
  return (
    <main lang={locale} dir={dirOf(locale)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(landingJsonLd(locale)) }} />
      <HtmlLang locale={locale} />
      <LandingView locale={locale} />
      <LandingEngagement locale={locale} />
      {/* English only: "this page is also in <your language>", picked before the first paint (lib/dentvid/lang-hint). */}
      {locale === "en" && <LanguageHint />}
      <Hero locale={locale} />
      <Samples locale={locale} />
      <Teaser locale={locale} copy={LANDING[locale].teaser} href={dvHref(`/dentvideo/start?lang=${locale}`)} />
      <How locale={locale} />
      <Pricing locale={locale} />
      <Faq locale={locale} />
      <Final locale={locale} />
    </main>
  );
}
