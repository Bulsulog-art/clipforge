import Link from "next/link";
import { dateLocale } from "@/lib/dentvid/app-ui";
import { ArrowRight, ChevronRight } from "lucide-react";
import { LANDING_PATH, dirOf, type Locale } from "@/content/dentvideo";
import { parseInline, resolveTarget } from "@/content/guides/text";
import { GUIDE_UI } from "@/content/guides/ui";
import { BREADCRUMB_LABEL } from "@/content/guides/ui-breadcrumb";
import type { SectionTable } from "@/content/guides/types";
import { dvHref } from "@/lib/dentvid/host";
import { DvIcon } from "./mark";

/** Guide text with its inline links: internal ones as app links, sources in a new tab. */
export function RichText({ text, locale }: { text: string; locale: Locale }) {
  return (
    <>
      {parseInline(text).map((part, i) => {
        if (part.kind === "text") return part.text;
        const href = resolveTarget(part.target, locale);
        if (!href) return part.label;
        const cls = "font-medium text-dv-teal underline decoration-dv-teal/30 underline-offset-[3px] transition-colors hover:decoration-dv-teal";
        return /^https?:/.test(href) ? (
          <a key={i} href={href} target="_blank" rel="noopener noreferrer" className={cls}>
            {part.label}
          </a>
        ) : (
          <Link prefetch={false} key={i} href={dvHref(href)} className={cls}>
            {part.label}
          </Link>
        );
      })}
    </>
  );
}

/** The trail above a page's title. Its name for screen readers is in the page's language, like the trail itself. */
export function Breadcrumbs({ items, locale }: { items: { name: string; href?: string }[]; locale: Locale }) {
  return (
    <nav aria-label={BREADCRUMB_LABEL[locale]}>
      {/* One line: the current page (always last) is cut with an ellipsis rather than wrapping a lone chevron onto a second line. */}
      <ol className="flex items-center gap-1.5 text-sm text-dv-muted">
        {items.map((it, i) => (
          <li key={i} className={`flex items-center gap-1.5 ${it.href ? "shrink-0" : "min-w-0"}`}>
            {/* pointer-events-none: the mirrored (transformed) chevron would otherwise sit above the crumb's tap box in Arabic. */}
            {i > 0 && <ChevronRight className="pointer-events-none h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />}
            {it.href ? (
              // A 44px-tall tap area without moving the line: the padding is taken back by the negative margin.
              // dv-hit widens a short crumb's tap (أدلة, Guías) to 44px without spacing the chevrons apart.
              <Link prefetch={false} href={dvHref(it.href)} className="dv-hit -my-3 inline-flex min-h-11 items-center whitespace-nowrap rounded-md font-medium text-dv-teal underline-offset-4 hover:underline">
                {it.name}
              </Link>
            ) : (
              <span aria-current="page" className="truncate">{it.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The DentVideo call to action at the end of guides, indexes and the About page. */
export function GuideCta({ locale }: { locale: Locale }) {
  const t = GUIDE_UI[locale].cta;
  return (
    <section className="dv-on-dark dv-grain relative isolate overflow-hidden rounded-[1.5rem] bg-dv-teal-900 p-7 text-[#f7f1e7] sm:p-10">
      <div aria-hidden="true" className="absolute -end-24 -top-24 -z-10 h-72 w-72 rounded-full bg-[#167269] opacity-70 blur-3xl" />
      <DvIcon tone="dark" className="h-11 w-11" />
      <p className="dv-display mt-6 text-balance text-[1.875rem] leading-[1.1] text-white sm:text-[2.25rem]">{t.title}</p>
      <p className="mt-3 max-w-xl leading-relaxed text-[#cfe2df]">{t.text}</p>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
        <Link href={dvHref(`/dentvideo/start?lang=${locale}`)} className="dv-btn dv-btn-light group px-6 py-3.5">
          {t.button}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
        </Link>
        <Link href={dvHref(`${LANDING_PATH[locale]}#how`)} className="inline-flex min-h-11 items-center rounded-md font-semibold text-[#8fd1c6] underline-offset-4 hover:underline">
          {t.more}
        </Link>
      </div>
    </section>
  );
}

/**
 * Gives <html> this page's language before first paint. The root layout is
 * shared with ClipForge and renders lang="en", which told screen readers and
 * search engines that the German, Spanish, Turkish and French pages were
 * English. The header keeps it in step on client-side navigation.
 */
export function HtmlLang({ locale }: { locale: Locale }) {
  // Arabic also turns the whole document right to left (scrollbars, focus order, the header outside <main>).
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.lang=${JSON.stringify(locale)};document.documentElement.dir=${JSON.stringify(dirOf(locale))}`,
      }}
    />
  );
}

/**
 * A section table: stacked cards on phones (no sideways scrolling), a real
 * table with row and column headers from the sm breakpoint up.
 */
export function SectionTableView({ table, locale }: { table: SectionTable; locale: Locale }) {
  return (
    <figure className="mt-6">
      {/* Phones: one card per row with each value under its column heading (no sideways scrolling); wider screens get the table. */}
      <div className="space-y-3 sm:hidden">
        <p className="text-sm font-semibold text-dv-ink">{table.caption}</p>
        {table.rows.map((r, i) => (
          <dl key={i} className="rounded-2xl bg-white p-4 ring-1 ring-dv-line">
            <dt className="font-semibold leading-snug text-dv-ink">
              <RichText text={r[0]} locale={locale} />
            </dt>
            {r.slice(1).map((cell, j) => (
              <dd key={j} className="mt-2 text-[0.9375rem] leading-snug text-[#33423f]">
                <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-dv-muted">{table.columns[j + 1]}</span>
                <RichText text={cell} locale={locale} />
              </dd>
            ))}
          </dl>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-2xl bg-white ring-1 ring-dv-line sm:block">
        <table className="w-full min-w-[32rem] border-collapse text-start text-[0.9375rem] leading-snug">
          <caption className="px-4 pb-1 pt-4 text-start text-sm font-semibold text-dv-ink sm:px-5">{table.caption}</caption>
          <thead>
            <tr className="border-b border-dv-line">
              {table.columns.map((c) => (
                <th key={c} scope="col" className="px-4 py-3 text-start font-semibold text-dv-ink sm:px-5">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i} className="border-b border-dv-line last:border-0 align-top">
                {r.map((cell, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="px-4 py-3 text-start font-medium text-dv-ink sm:px-5">
                      <RichText text={cell} locale={locale} />
                    </th>
                  ) : (
                    <td key={j} className="px-4 py-3 text-[#33423f] sm:px-5">
                      <RichText text={cell} locale={locale} />
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.note && (
        <figcaption className="mt-3 text-sm leading-relaxed text-dv-muted">
          <RichText text={table.note} locale={locale} />
        </figcaption>
      )}
    </figure>
  );
}

/**
 * Who stands behind the page and when its facts were last checked. A team
 * byline only: DentVideo has no named clinical reviewer yet, and no page may
 * invent credentials.
 */
export function Byline({ locale, reviewed }: { locale: Locale; reviewed?: string }) {
  const ui = GUIDE_UI[locale];
  return (
    <span>
      {ui.byline}
      {reviewed && (
        <>
          {" · "}
          {ui.lastReviewed} <time dateTime={reviewed}>{formatDate(reviewed, locale)}</time>
        </>
      )}
    </span>
  );
}

/** "8 November 2026" in the page's language. */
export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}
