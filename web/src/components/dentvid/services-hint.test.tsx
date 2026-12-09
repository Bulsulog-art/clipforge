import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ServicesHint, servicesHintFor } from "./services-hint";
import { LOCALES } from "@/content/dentvideo-locales";
import { RETENTION_TEXT } from "@/content/dentvideo-retention";
import { SERVICE_HINTS } from "@/lib/dentvid/service-hints";

import { RetentionTextProvider } from "./retention-text";
import { retentionUi } from "@/content/dentvideo-retention";
import type { Locale } from "@/content/dentvideo-locales";

(globalThis as { React?: typeof React }).React = React;

/** As the server page does: the words in one language, handed to the client components. */
const render = (el: React.ReactElement, l: Locale = "en") => renderToStaticMarkup(<RetentionTextProvider text={retentionUi(l)}>{el}</RetentionTextProvider>);

describe("the hint under the services field", () => {
  it("one or two services: says why the subjects repeat; none, or three and more: nothing", () => {
    expect(servicesHintFor(RETENTION_TEXT.en.services, "")).toBeNull();
    expect(servicesHintFor(RETENTION_TEXT.en.services, "  ,  ")).toBeNull();
    expect(servicesHintFor(RETENTION_TEXT.en.services, "Implants")).toBe(RETENTION_TEXT.en.services.one);
    expect(servicesHintFor(RETENTION_TEXT.en.services, "Implants, Whitening")).toBe(RETENTION_TEXT.en.services.two);
    expect(servicesHintFor(RETENTION_TEXT.en.services, "Implants, Whitening, Braces")).toBeNull();
    expect(servicesHintFor(RETENTION_TEXT.en.services, "Implants, Whitening, Braces, Check-ups")).toBeNull();
  });

  it("the example list of every language is long enough to show no hint", () => {
    for (const l of LOCALES) expect(servicesHintFor(RETENTION_TEXT[l].services, SERVICE_HINTS[l]), l).toBeNull();
  });

  it("is a note, not an error, and renders nothing when there is nothing to say", () => {
    const html = render(<ServicesHint services="Implants" />);
    expect(html).toContain('role="note"');
    expect(html).toContain("data-services-hint");
    expect(html).not.toMatch(/role="alert"|aria-invalid/);
    expect(render(<ServicesHint services="A, B, C" />)).toBe("");
    // Without the words (the sign-up wizard, where no provider is mounted): nothing.
    expect(renderToStaticMarkup(<ServicesHint services="Implants" />)).toBe("");
  });

  it("every language has both sentences, translated, with no promise", () => {
    for (const l of LOCALES) {
      const t = RETENTION_TEXT[l].services;
      expect(t.one.length, l).toBeGreaterThan(40);
      expect(t.two.length, l).toBeGreaterThan(40);
      expect(t.one, l).not.toBe(t.two);
      if (l !== "en") expect(t.one, l).not.toBe(RETENTION_TEXT.en.services.one);
      expect(`${t.one} ${t.two}`, l).not.toMatch(/%|guarantee|garant|保証|ضمان|gwaranc/i);
    }
  });
});
