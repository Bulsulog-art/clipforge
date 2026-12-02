import { describe, expect, it } from "vitest";
import { LOCALES } from "./dentvideo";
import { APP_TEXT } from "./dentvideo-app";
import { POSTING_TEXT } from "./dentvideo-posting";
import { IN_APP_NAMES, IN_APP_TEXT } from "./dentvideo-in-app";
import { HELP } from "./help";

/** Native-reader findings of the 2026-12-02 UI sweep, each pinned so it cannot come back. */
describe("UI sweep 2026-12-02: wording a native reader would point at", () => {
  it("the post dialog names each platform one way: the caption tabs match the platform list beside them", () => {
    for (const l of LOCALES) {
      const p = APP_TEXT[l].library.post.platforms;
      const tabs = POSTING_TEXT[l];
      expect(tabs.instagram, l).toBe(p.instagram);
      expect(tabs.short.startsWith(p.tiktok), l).toBe(true);
    }
    // The help answer quotes the tab by its label.
    expect(JSON.stringify(HELP.ar)).toContain(`«${POSTING_TEXT.ar.short}»`);
  });

  it("French elides before a vowel: no « de Instagram »", () => {
    for (const app of Object.values(IN_APP_NAMES)) {
      const body = IN_APP_TEXT.fr.body.replace("{app}", app);
      expect(body).not.toMatch(/\bde [AEIOUaeiou]/);
    }
  });

  it("Polish speaks to the clinic as Państwo in sentences, as the rest of the app does", () => {
    const t = IN_APP_TEXT.pl;
    // The app's own menu item, quoted („Otwórz w przeglądarce”), is the browser's wording, not ours.
    for (const s of [t.title, t.ios, t.android, t.copyFailed].map((x) => x.replace(/„[^”]*”/g, ""))) {
      expect(s).not.toMatch(/(^|[\s,.])(otwórz|stuknij|skopiuj|wklej|przytrzymaj|napisz)(?=[\s,.]|$)/iu);
    }
  });
});
