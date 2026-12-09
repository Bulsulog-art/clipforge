"use client";

import type { RetentionText } from "@/content/dentvideo-retention";
import { useRetentionText } from "./retention-text";
import { splitServices } from "@/lib/dentvid/service-hints";

/**
 * Under the services field in Settings, while fewer than three are listed.
 *
 * Videos are only ever made about the services listed (the strategist's
 * service filter), so a clinic with one or two gets the same subjects again
 * and again and reads it as "the topics repeat". The hint says why and what
 * to do about it. It is not an error: one service is a valid list and saves.
 * Not shown in the sign-up wizard, where the field is being filled in for the
 * first time.
 */
export const SERVICES_HINT_BELOW = 3;

/** The sentence for the list as typed; null with none (the field's own "required" speaks) or with three or more. */
export function servicesHintFor(t: RetentionText["services"], services: string): string | null {
  const n = splitServices(services).length;
  if (n <= 0 || n >= SERVICES_HINT_BELOW) return null;
  return n === 1 ? t.one : t.two;
}

export function ServicesHint({ services }: { services: string }) {
  const t = useRetentionText();
  const hint = t ? servicesHintFor(t.services, services) : null;
  if (!hint) return null;
  return (
    <p role="note" data-services-hint className="mt-3 rounded-xl bg-[#fdf1dc] px-4 py-3 text-sm leading-relaxed text-[#7a4b00]">
      {hint}
    </p>
  );
}
