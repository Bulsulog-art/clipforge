import Link from "next/link";
import { ArrowUpRight, Check, Minus, Plus } from "lucide-react";
import { LANDING, guidePath, guidesFor, type Locale } from "@/content/dentvideo";
import { landingSamples, sampleSrc } from "@/content/dentvideo-samples";
import { OPERATOR } from "@/content/guides/operator";
import { LEGAL_NAV, legalPath } from "@/content/legal/nav";
import { LEGAL_KINDS } from "@/content/legal/types";
import { RULES_GUIDE_LINKS } from "@/content/landing/rules-guides";
import { dvHref } from "@/lib/dentvid/host";
import { PhoneFrame } from "./phone";
import { PriceRegion, TierPrice } from "./price";
import { Dash, H2, Section, Tick } from "./landing-parts";

/**
 * The detail the home page carried until the redesign of 2026-12-10 (scratchpad DENTVIDEO-TASARIM.md): what arrives
 * every Monday, what changes, approval, the advertising rules (what we check and what we can't), the comparison, what
 * each plan includes and does not, who it is for, and who is behind DentVideo. The owner judged a 16-section home
 * page "not professional, not simple"; none of this was wrong, so it moved here, whole and in every language, to the
 * About page (components/dentvid/about.tsx), which the home page's trust line links to (#rules).
 *
 * The same copy as before (content/landing/<locale>.ts), the same server components; no client code.
 */

const SHOT_W = 540;
const SHOT_H = 960;
const shotSrc = (locale: Locale, name: "review") => `/dentvideo/landing/${locale}/${name}.webp`;

/** A real screen of the app, in the phone frame. Sized, lazy, never part of the first paint. */
function Screen({ locale, name, alt, className = "" }: { locale: Locale; name: "review"; alt: string; className?: string }) {
  return (
    <PhoneFrame className={className} tightShadow>
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size WebP; next/image would add a client hop for nothing */}
      <img src={shotSrc(locale, name)} alt={alt} width={SHOT_W} height={SHOT_H} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full bg-white object-cover object-top" />
    </PhoneFrame>
  );
}

function Monday({ locale }: { locale: Locale }) {
  const m = LANDING[locale].monday;
  const week = landingSamples(locale);
  // A current-style sample other than the hero's where there is one (the older text-only ones come last).
  const current = week.filter((v) => !v.legacy);
  const shown = current[1] ?? current[0] ?? week[1];
  return (
    <Section id="monday" labelledBy="monday-heading" className="border-t border-dv-line">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
        <div>
          <H2 id="monday-heading">{m.heading}</H2>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-dv-body">{m.lead}</p>
          {shown && (
            // The week as a small fanned stack: the sample in front, two of the others behind it (desktop only).
            <div className="relative mt-14 hidden h-[27rem] w-[19rem] lg:block">
              {week
                .filter((v) => v.slug !== shown.slug)
                .slice(0, 2)
                .map((v, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- the samples' own posters (540 × 960 JPEG), decoration
                  <img
                    key={v.slug}
                    src={sampleSrc(locale, v.slug, "jpg")}
                    alt=""
                    width={540}
                    height={960}
                    loading="lazy"
                    decoding="async"
                    className={`absolute top-6 w-[11rem] rounded-[1.5rem] object-cover opacity-90 shadow-[0_0_0_1px_rgba(20,33,31,0.08),0_24px_40px_-24px_rgba(8,46,45,0.5)] ${i === 0 ? "left-0 -rotate-6" : "right-0 rotate-6"}`}
                  />
                ))}
              <div className="absolute left-1/2 top-0 w-[13rem] -translate-x-1/2">
                <PhoneFrame tightShadow>
                  {/* eslint-disable-next-line @next/next/no-img-element -- the sample's own poster (540 × 960 JPEG) */}
                  <img src={sampleSrc(locale, shown.slug, "jpg")} alt={shown.name} width={540} height={960} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                </PhoneFrame>
              </div>
            </div>
          )}
        </div>
        <div>
          <ol className="divide-y divide-dv-line border-y border-dv-line">
            {m.items.map((it) => (
              <li key={it.title} className="flex gap-3.5 py-3 sm:gap-4 sm:py-5">
                <Tick />
                <p className="text-[0.9375rem] leading-relaxed text-dv-body sm:text-[1.0625rem]">
                  <strong className="font-semibold text-dv-ink">{it.title}</strong> {it.text}
                </p>
              </li>
            ))}
          </ol>
          {week.length > 0 && (
            <div className="mt-8 max-sm:hidden">
              <p className="text-sm text-dv-muted">{m.exampleLabel}</p>
              <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                {week.map((v) => (
                  <li key={v.slug} className="rounded-lg bg-white px-3 py-1.5 font-medium text-dv-ink ring-1 ring-dv-line">
                    {v.topic}
                  </li>
                ))}
                <li className="rounded-lg border border-dashed border-dv-edge px-3 py-1.5 font-medium text-dv-muted">{m.more}</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

function Value({ locale }: { locale: Locale }) {
  const v = LANDING[locale].value;
  return (
    <Section id="value" labelledBy="value-heading">
      <H2 id="value-heading" className="max-w-3xl">{v.heading}</H2>
      {/* A small bento: four equal cards, then the honest ROI line across the full width on deep teal. */}
      <div className="mt-8 grid gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:mt-14">
        {v.items.map((it, i) => (
          <div key={it.title} className="dv-card flex gap-4 p-5 sm:flex-col sm:gap-5 sm:p-8">
            <span aria-hidden="true" className="dv-index">{i + 1}</span>
            <div className="min-w-0">
              <h3 className="text-balance text-lg font-semibold leading-snug tracking-tight text-dv-ink">{it.title}</h3>
              <p className="mt-2 max-w-[34rem] leading-relaxed text-dv-body">{it.text}</p>
            </div>
          </div>
        ))}
        {/* The ROI line: honest, no figures. */}
        <figure className="dv-on-dark dv-grain relative overflow-hidden rounded-[1.25rem] bg-dv-teal-900 px-6 py-8 sm:col-span-2 sm:px-10 sm:py-11">
          <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-32 -z-10 h-80 w-80 rounded-full bg-[#167269]/50 blur-3xl" />
          <blockquote className="dv-display max-w-3xl text-balance text-[1.5rem] leading-[1.2] text-white sm:text-[2rem]">{v.roi}</blockquote>
          <figcaption className="mt-4 max-w-2xl text-sm leading-relaxed text-[#b9d3ce]">{v.roiNote}</figcaption>
        </figure>
      </div>
    </Section>
  );
}

function Control({ locale }: { locale: Locale }) {
  const c = LANDING[locale].control;
  return (
    <Section id="control" labelledBy="control-heading" className="bg-dv-sand" inner="grid gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-center lg:gap-20">
      <div className="order-2 max-sm:hidden lg:order-none">
        <Screen locale={locale} name="review" alt={LANDING[locale].how.shots[2]} className="mx-auto w-[11.5rem] sm:w-[15rem] lg:w-[17rem]" />
      </div>
      <div>
        <H2 id="control-heading">{c.heading}</H2>
        <p className="mt-4 text-[1.0625rem] font-medium text-dv-teal">{c.lead}</p>
        <ul className="mt-6 grid gap-x-10 gap-y-3 sm:mt-8 sm:grid-cols-2 sm:gap-y-6">
          {c.points.map((p) => (
            <li key={p.title} className="flex gap-3">
              <Tick />
              {/* Phones: the six statements, read at a glance; the detail from sm up (and in the FAQ). */}
              <p className="leading-relaxed text-dv-body">
                <strong className="font-semibold text-dv-ink">{p.title}</strong> <span className="max-sm:hidden">{p.text}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

function Rules({ locale }: { locale: Locale }) {
  const r = LANDING[locale].rules;
  const links = RULES_GUIDE_LINKS[locale] ?? [];
  return (
    <section id="rules" aria-labelledby="rules-heading" className="dv-on-dark dv-grain relative scroll-mt-20 overflow-hidden bg-dv-teal-900 text-[#f7f1e7]" data-rules>
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[28rem] w-[56rem] -translate-x-1/2 rounded-full bg-[#167269]/40 blur-3xl" />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-24 lg:py-28">
        <H2 id="rules-heading" className="max-w-3xl !text-white">{r.heading}</H2>
        <p className="mt-5 max-w-3xl text-[1.0625rem] leading-relaxed text-[#d5e6e2]">{r.lead}</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-5 lg:mt-14">
          <div className="rounded-[1.25rem] bg-white/[0.06] p-6 ring-1 ring-inset ring-white/10 sm:p-8">
            <h3 className="text-sm font-semibold uppercase tracking-[0.1em] text-[#8fd1c6]">{r.doesHeading}</h3>
            <ul className="mt-4 space-y-4 sm:mt-5 sm:space-y-5">
              {r.does.map((d) => (
                <li key={d} className="flex gap-3 text-[0.9375rem] leading-relaxed text-[#e8f1ef] sm:text-base">
                  <span aria-hidden="true" className="mt-[0.2rem] flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full bg-[#8fd1c6] text-dv-teal-900">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {d}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[1.25rem] p-6 ring-1 ring-inset ring-white/10 sm:p-8">
            <h3 className="text-sm font-semibold uppercase tracking-[0.1em] text-[#8fd1c6]">{r.doesNotHeading}</h3>
            <ul className="mt-4 space-y-4 sm:mt-5 sm:space-y-5">
              {r.doesNot.map((d) => (
                <li key={d} className="flex gap-3 text-[0.9375rem] leading-relaxed text-[#e8f1ef] sm:text-base">
                  <span aria-hidden="true" className="mt-[0.2rem] flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full ring-1 ring-inset ring-white/40 text-white/80">
                    <Minus className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {d}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-8 text-[0.9375rem] leading-relaxed text-[#d5e6e2] lg:mt-10">{r.close}</p>
        {links.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1" data-rules-guides>
            {links.map((l) => {
              const g = guidesFor(locale).find((x) => x.slug === l.slug);
              if (!g) return null;
              return (
                <li key={l.slug}>
                  <Link prefetch={false} href={dvHref(guidePath(g))} className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-white underline decoration-white/40 underline-offset-[3px] hover:decoration-white">
                    {l.label}
                    <ArrowUpRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function Fit({ locale }: { locale: Locale }) {
  const f = LANDING[locale].fit;
  return (
    <Section id="fit" labelledBy="fit-heading">
      <H2 id="fit-heading" className="max-w-3xl">{f.heading}</H2>
      <div className="mt-10 grid gap-10 md:grid-cols-2 lg:mt-12 lg:gap-16">
        <div>
          <h3 className="text-balance text-lg font-semibold text-dv-ink">{f.yesHeading}</h3>
          <ul className="mt-4 space-y-3.5">
            {f.yes.map((y) => (
              <li key={y} className="flex gap-3 leading-relaxed text-dv-body">
                <Tick />
                {y}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-balance text-lg font-semibold text-dv-ink">{f.noHeading}</h3>
          <ul className="mt-4 space-y-3.5">
            {f.no.map((n) => (
              <li key={n} className="flex gap-3 leading-relaxed text-dv-body">
                <Dash />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/** "{starter} or {practice} a month", with both list prices in the visitor's currency. */
function TwoPrices({ locale, template }: { locale: Locale; template: string }) {
  const parts = template.split(/(\{starter\}|\{practice\})/);
  return (
    <>
      {parts.map((p, i) =>
        p === "{starter}" ? (
          <span key={i} dir="ltr">
            <TierPrice locale={locale} tier="starter" />
          </span>
        ) : p === "{practice}" ? (
          <span key={i} dir="ltr">
            <TierPrice locale={locale} tier="practice" />
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

function Compare({ locale }: { locale: Locale }) {
  const { compare: c } = LANDING[locale];
  const [us, ...others] = c.columns;
  const rows = [
    ...c.rows.map((r) => ({ label: r.label, ours: r.values[0] as React.ReactNode, rest: [r.values[1], r.values[2]] })),
    { label: c.cost.label, ours: <TwoPrices locale={locale} template={c.cost.ours} />, rest: [c.cost.agency, c.cost.diy] },
  ];
  return (
    <Section id="compare" labelledBy="compare-heading" className="border-t border-dv-line">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <H2 id="compare-heading">{c.heading}</H2>
        <p className="max-w-xl text-[1.0625rem] leading-relaxed text-dv-body">{c.text}</p>
      </div>

      {/* md and up: a real table, DentVideo's column tinted. */}
      <div className="dv-card mt-10 hidden overflow-hidden md:block lg:mt-14">
        <table className="w-full table-fixed border-collapse text-start">
          <caption className="sr-only">{c.heading}</caption>
          <colgroup>
            <col className="w-[20%]" />
            <col className="w-[30%]" />
            <col className="w-[25%]" />
            <col className="w-[25%]" />
          </colgroup>
          <thead>
            <tr>
              <td className="p-0" />
              <th scope="col" className="bg-dv-teal px-6 py-5 text-start text-base font-semibold tracking-tight text-white">{us}</th>
              {others.map((col) => (
                <th key={col} scope="col" className="px-6 py-5 text-start text-base font-semibold tracking-tight text-dv-ink">{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-dv-line">
                <th scope="row" className="px-6 py-5 text-start align-top text-sm font-semibold text-dv-ink">{r.label}</th>
                <td className="bg-dv-teal-50 px-6 py-5 align-top text-[0.9375rem] font-medium leading-snug text-dv-ink">{r.ours}</td>
                <td className="px-6 py-5 align-top text-[0.9375rem] leading-snug text-dv-body">{r.rest[0]}</td>
                <td className="px-6 py-5 align-top text-[0.9375rem] leading-snug text-dv-body">{r.rest[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: one card per row, DentVideo first, the row label kept as text. */}
      <ul className="mt-8 space-y-5 md:hidden">
        {rows.map((r) => (
          <li key={r.label} className="border-t border-dv-line pt-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-dv-muted">{r.label}</p>
            <p className="mt-1.5 flex gap-2 text-[0.9375rem] font-semibold leading-snug text-dv-ink">
              <Tick />
              <span>
                <span className="text-dv-teal">{us}: </span>
                {r.ours}
              </span>
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-3 ps-7">
              {others.map((col, i) => (
                <div key={col}>
                  <dt className="text-xs font-semibold text-dv-muted">{col}</dt>
                  <dd className="mt-0.5 text-sm leading-snug text-dv-body">{r.rest[i]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-dv-muted">{c.source}</p>
    </Section>
  );
}

function Scope({ locale }: { locale: Locale }) {
  const s = LANDING[locale].scope;
  return (
    <div className="dv-card mt-12 p-6 sm:p-8 lg:mt-16" data-scope>
      {/* Balanced, and Japanese broken at phrase boundaries: no lone "もの" on a second line. */}
      <h3 className="text-balance text-xl font-semibold tracking-tight text-dv-ink [word-break:auto-phrase]">{s.heading}</h3>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.08em] text-dv-teal">{s.includedHeading}</p>
          <ul className="mt-3 space-y-2.5">
            {s.included.map((x) => (
              <li key={x} className="flex gap-3 leading-snug text-dv-body">
                <Tick />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.08em] text-dv-muted">{s.excludedHeading}</p>
          <ul className="mt-3 space-y-2.5">
            {s.excluded.map((x) => (
              <li key={x} className="flex gap-3 leading-snug text-dv-body">
                <Dash />
                {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Risk reversal from facts that already exist: no guarantee, refund or satisfaction offer (owner decision).
 * The objections at the price, answered from the product: no filming, checked then approved, decline
 * with a note (dentvid_items.approval_note, shown to the team), monthly with no setup fee.
 */
function Before({ locale }: { locale: Locale }) {
  const b = LANDING[locale].before;
  return (
    <div className="rounded-[1.25rem] bg-white/70 p-6 ring-1 ring-inset ring-dv-line sm:p-8" data-before>
      <h3 className="text-lg font-semibold text-dv-ink">{b.heading}</h3>
      <ul className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">
        {b.items.map((it) => (
          <li key={it.title} className="flex gap-3 leading-relaxed text-dv-body">
            <Tick />
            <p>
              <strong className="font-semibold text-dv-ink">{it.title}</strong> {it.text}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Who runs DentVideo, who takes the money, what happens to the data, how to
 * leave, then patient data, the DPA and AI disclosure — facts from the legal
 * pages only, with links to them. No testimonials, logos or ratings: there are
 * none yet, and invented ones are banned.
 */
function Trust({ locale }: { locale: Locale }) {
  const t = LANDING[locale].trust;
  const nav = LEGAL_NAV[locale];
  return (
    <Section id="trust" labelledBy="trust-heading" className="border-t border-dv-line">
      <H2 id="trust-heading">{t.heading}</H2>
      <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-[0.9375rem] text-dv-body">
        <span>
          {t.contact}{" "}
          <a href={`mailto:${OPERATOR.productEmail}`} className="dv-link font-semibold" dir="ltr">
            {OPERATOR.productEmail}
          </a>
        </span>
      </p>
      <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {t.items.map((it) => (
          <li key={it.title} className="border-t border-dv-teal/40 pt-5">
            <h3 className="font-semibold tracking-tight text-dv-ink">{it.title}</h3>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-dv-body">{it.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-10 rounded-[1.25rem] bg-dv-sand p-6 ring-1 ring-inset ring-dv-line sm:p-8" data-trust-data>
        <ul className="grid gap-8 md:grid-cols-3">
          {t.data.map((d) => (
            <li key={d.title}>
              <h3 className="font-semibold tracking-tight text-dv-ink">{d.title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-dv-body">{d.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <Link prefetch={false} href={dvHref(legalPath("dpa", locale))} className="dv-link inline-flex min-h-11 items-center gap-1.5 font-semibold">
            {t.dpaLink}
            <ArrowUpRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </p>
      </div>
      <nav aria-label={t.legal} className="mt-6">
        <p className="flex flex-wrap items-center gap-x-4 text-sm lg:gap-y-2">
          <span className="font-medium text-dv-muted">{t.legal}:</span>
          {LEGAL_KINDS.map((k) => (
            <Link prefetch={false} key={k} href={dvHref(legalPath(k, locale))} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md font-medium text-dv-teal underline-offset-4 hover:underline lg:min-h-0 lg:min-w-0">
              {nav.nav[k]}
            </Link>
          ))}
        </p>
      </nav>
    </Section>
  );
}

/**
 * What each plan includes, in full (the home page's cards show three lines each), what a week does and does not
 * include, the facts before deciding, and why it costs more than a design app. Prices stay on the home page.
 */
function Plans({ locale }: { locale: Locale }) {
  const c = LANDING[locale];
  const p = c.pricing;
  return (
    <Section id="plans" labelledBy="plans-heading" className="border-t border-dv-line bg-dv-sand">
      <H2 id="plans-heading" className="max-w-3xl">{c.scope.heading}</H2>
      <p className="mt-5 max-w-3xl text-[1.0625rem] leading-relaxed text-dv-body">{p.text}</p>
      <ul className="mt-10 grid gap-5 md:grid-cols-2">
        {p.tiers.map((tier) => (
          <li key={tier.name} className="dv-card p-6 sm:p-8">
            <h3 className="text-lg font-semibold text-dv-ink">{tier.name}</h3>
            <p className="mt-1 text-sm leading-relaxed text-dv-muted">{tier.blurb}</p>
            {tier.note && (
              <p className="mt-3 text-sm leading-relaxed text-dv-muted">
                {tier.note.before}
                <Link prefetch={false} href={dvHref(guidePath({ slug: tier.note.guide }))} className="font-medium text-dv-teal underline decoration-dv-teal/30 underline-offset-[3px] hover:decoration-dv-teal">
                  {tier.note.link}
                </Link>
                {tier.note.after}
              </p>
            )}
            <ul className="dv-keep-words mt-5 space-y-3 border-t border-dv-line pt-5">
              {tier.features.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-[0.9375rem] leading-snug text-dv-body">
                  <Tick />
                  {f}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <Scope locale={locale} />
      <div className="mt-6 grid gap-6">
        <Before locale={locale} />
        <details className="group h-fit rounded-[1.25rem] bg-white/70 ring-1 ring-inset ring-dv-line" data-pricing-why>
          <summary className="flex min-h-11 cursor-pointer items-start justify-between gap-6 text-balance p-6 text-lg font-semibold leading-snug text-dv-ink sm:p-8">
            {c.pricingWhy.q}
            <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-dv-teal ring-1 ring-dv-line transition-transform duration-200 group-open:rotate-45">
              <Plus className="h-4 w-4" />
            </span>
          </summary>
          <p className="-mt-2 px-6 pb-6 leading-relaxed text-dv-body sm:px-8 sm:pb-8">{c.pricingWhy.a}</p>
        </details>
      </div>
    </Section>
  );
}

/** On the About page, under its own facts: the home page's former detail, in the order a careful dentist asks it. */
export function LandingDetails({ locale }: { locale: Locale }) {
  return (
    <div data-landing-details>
      {/* The comparison's cost row: EUR / TL instead of USD where that is what Dodo charges the visitor. */}
      <PriceRegion locale={locale} />
      <Monday locale={locale} />
      <Value locale={locale} />
      <Control locale={locale} />
      <Rules locale={locale} />
      <Compare locale={locale} />
      <Plans locale={locale} />
      <Fit locale={locale} />
      <Trust locale={locale} />
    </div>
  );
}
