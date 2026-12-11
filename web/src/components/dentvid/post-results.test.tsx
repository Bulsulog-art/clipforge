import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PostResultsRow, resultsSummary, sendResults } from "./post-results";
import { LOCALES } from "@/content/dentvideo-locales";
import { RETENTION_TEXT } from "@/content/dentvideo-retention";

import { RetentionTextProvider } from "./retention-text";
import { retentionUi } from "@/content/dentvideo-retention";
import type { Locale } from "@/content/dentvideo-locales";

(globalThis as { React?: typeof React }).React = React;

/** As the server page does: the words in one language, handed to the client components. */
const render = (el: React.ReactElement, l: Locale = "en") => renderToStaticMarkup(<RetentionTextProvider text={retentionUi(l)}>{el}</RetentionTextProvider>);

const ID = "00000000-0000-4000-8000-000000000011";

describe("a posted video's own numbers on its card", () => {
  it("none yet: offers 'Add results', with both fields empty and numeric", () => {
    const html = render(<PostResultsRow itemId={ID} locale="en" initial={null} />);
    expect(html).toContain("Add results");
    expect(html).toContain("We do not read them from your accounts.");
    expect(html.match(/inputMode="numeric"|inputmode="numeric"/g)).toHaveLength(2);
    expect(html).not.toContain("Remove results");
  });

  it("saved: the summary shows exactly what was typed, and 'Remove results' is offered", () => {
    const html = render(<PostResultsRow itemId={ID} locale="en" initial={{ views: 12000, mentions: 3 }} />);
    expect(html).toContain("Views you entered: 12,000 · Patients who mentioned it: 3");
    expect(html).toContain('value="12000"');
    expect(html).toContain("Remove results");
    expect(resultsSummary("en", RETENTION_TEXT.en.results, { views: 5, mentions: null })).toBe("Views you entered: 5");
    expect(resultsSummary("de", RETENTION_TEXT.de.results, { views: 12000, mentions: null })).toBe("Von Ihnen eingetragene Aufrufe: 12.000");
    // Arabic keeps Western digits, like prices.
    expect(resultsSummary("ar", RETENTION_TEXT.ar.results, { views: 1200, mentions: null })).toContain("1,200");
  });

  it("every language renders with its own words and no unfilled placeholder", () => {
    for (const l of LOCALES) {
      const html = render(<PostResultsRow itemId={ID} locale={l} initial={{ views: 10, mentions: 1 }} />, l);
      expect(html, l).toContain(RETENTION_TEXT[l].results.save);
      expect(html, l).not.toMatch(/\{\w+\}/);
    }
  });

  it("a save is a PUT of the two fields to the video's own results; a removal is a DELETE", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const ok = (async (url: string, init?: RequestInit) => (calls.push({ url, init }), new Response(JSON.stringify({ ok: true, results: { views: 7, mentions: null } }), { status: 200 }))) as unknown as typeof fetch;
    expect(await sendResults(ID, { views: "7", mentions: "" }, ok)).toEqual({ ok: true, results: { views: 7, mentions: null }, error: undefined });
    await sendResults(ID, null, ok);
    expect(calls[0].url).toBe(`/api/dentvideo/items/${ID}/results`);
    expect(calls[0].init?.method).toBe("PUT");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ views: "7", mentions: "" });
    expect(calls[1].init?.method).toBe("DELETE");
  });

  it("a refusal carries the server's sentence; a network failure is null, never 'saved'", async () => {
    const refused = (async () => new Response(JSON.stringify({ error: "Tick the video as posted first.", code: "not_posted" }), { status: 409 })) as unknown as typeof fetch;
    expect(await sendResults(ID, { views: "7", mentions: "" }, refused)).toEqual({ ok: false, results: undefined, error: "Tick the video as posted first." });
    const down = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await sendResults(ID, { views: "7", mentions: "" }, down)).toBeNull();
    const html500 = (async () => new Response("<html>502</html>", { status: 502 })) as unknown as typeof fetch;
    expect(await sendResults(ID, { views: "7", mentions: "" }, html500)).toEqual({ ok: false, results: undefined, error: undefined });
  });
});
