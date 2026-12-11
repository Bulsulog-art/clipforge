import { Check, Minus } from "lucide-react";

/**
 * The type and list marks shared by the home page (landing.tsx) and the detail sections it used to carry, now on the
 * About page (landing-details.tsx). Server components, no client code.
 */

/** Section heading in the display serif: H2 only (cards and prices stay in the sans). */
export function H2({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <h2 id={id} className={`dv-display dv-h2 text-balance text-dv-ink ${className}`}>
      {children}
    </h2>
  );
}

/** A section's shell: one idea per section, the same rhythm everywhere. */
export function Section({ id, labelledBy, className = "", inner = "", children }: { id?: string; labelledBy?: string; className?: string; inner?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`scroll-mt-20 ${className}`}>
      <div className={`mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20 lg:py-24 ${inner}`}>{children}</div>
    </section>
  );
}

export function Tick({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`mt-[0.2rem] flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full bg-dv-teal-50 text-dv-teal ring-1 ring-inset ring-dv-teal/20 ${className}`}>
      <Check className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

export function Dash({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`mt-[0.2rem] flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full bg-[#f1ece4] text-dv-muted ring-1 ring-inset ring-dv-line ${className}`}>
      <Minus className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}
