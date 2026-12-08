import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo-locales";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import { samplePostTexts } from "@/lib/dentvid/posting-samples";
import { CaptionTabs } from "./share-kit";
import { EditableCaption } from "./caption-edit-lazy";
import { captionEditOf } from "./review-player";

(globalThis as { React?: typeof React }).React = React;
vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

/** The caption places as the server renders them: "Edit text" only where the clinic may edit, in its language. */
describe("editing the caption in the panel", () => {
  const texts = samplePostTexts("en");

  it("the caption tabs offer 'Edit text' with `edit`, and say so in the note; without it (the email's page) they stay read-only", () => {
    for (const l of LOCALES) {
      const withEdit = renderToStaticMarkup(<CaptionTabs texts={samplePostTexts(l)} locale={l} edit={{ itemId: "i1", edited: [] }} />);
      expect(withEdit, l).toContain("data-caption-edit-open");
      expect(withEdit, l).toContain(PANEL_NOTES[l].editCaption.replace(/'/g, "&#x27;"));
      expect(withEdit, l).not.toContain("<textarea");
      const readOnly = renderToStaticMarkup(<CaptionTabs texts={samplePostTexts(l)} locale={l} />);
      expect(readOnly, l).not.toContain("data-caption-edit-open");
    }
    expect(renderToStaticMarkup(<CaptionTabs texts={texts} locale="en" edit={{ itemId: "i1", edited: [] }} />)).toContain(PANEL_NOTES.en.captionEdit);
    expect(renderToStaticMarkup(<CaptionTabs texts={texts} locale="en" />)).toContain(PANEL_NOTES.en.captionEditPasted.replace(/'/g, "&#x27;"));
  });

  it("an edited text says 'Edited by you'", () => {
    expect(renderToStaticMarkup(<CaptionTabs texts={texts} locale="en" edit={{ itemId: "i1", edited: ["instagram"] }} />)).toContain("Edited by you");
    expect(renderToStaticMarkup(<CaptionTabs texts={texts} locale="en" edit={{ itemId: "i1", edited: ["short"] }} />)).not.toContain("Edited by you");
    expect(renderToStaticMarkup(<EditableCaption locale="tr" text="x" itemId="i1" edited />)).toContain(PANEL_NOTES.tr.captionEdited);
  });

  it("the review's caption before the decision: editable only when the library says so (0041 and a text)", () => {
    expect(captionEditOf({ id: "i1", postEdit: { edited: ["instagram"] } })).toMatchObject({ itemId: "i1", edited: true });
    expect(captionEditOf({ id: "i1" })).toEqual({});
    expect(renderToStaticMarkup(<EditableCaption locale="en" text="Our caption" {...captionEditOf({ id: "i1" })} />)).not.toContain("data-caption-edit-open");
    expect(renderToStaticMarkup(<EditableCaption locale="ar" text="نص" {...captionEditOf({ id: "i1", postEdit: { edited: [] } })} />)).toContain(PANEL_NOTES.ar.editCaption);
  });
});
