import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { LOCALES } from "@/content/dentvideo-locales";
import { appText } from "@/content/dentvideo-app";
import { POSTING_NOTES, postingNotes } from "@/content/dentvideo-posting-notes";
import { FIRST_WEEK_TEXT } from "@/content/dentvideo-first-week";
import { BILLING_CONFIRM_COPY } from "@/content/dentvideo-billing-confirm";
import { GUIDE_SAMPLE_UI } from "@/content/guides/ui-sample";
import { en } from "@/content/landing/en";
import { de } from "@/content/landing/de";
import { es } from "@/content/landing/es";
import { tr } from "@/content/landing/tr";
import { fr } from "@/content/landing/fr";
import { ja } from "@/content/landing/ja";
import { ar } from "@/content/landing/ar";
import { pl } from "@/content/landing/pl";
import { trSteering, closingLineReasons } from "@/lib/dentvid/closing-line";
import { cancelledEmail } from "@/lib/dentvid/billing-confirm-email";
import { FirstWeek } from "./first-week";
import { PostingNotes, PostingNotesProvider, whatsappSteps } from "./posting-notes";

(globalThis as { React?: typeof React }).React = React;

/**
 * The first-customer audit of 2026-12-05 (scratchpad fable-audit/BULGULAR.md),
 * the findings fixed within the agreed direction. One block per finding.
 */

const decode = (h: string) => h.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const src = (f: string) => fs.readFileSync(path.join(__dirname, f), "utf8");
const LANDING = { en, de, es, tr, fr, ja, ar, pl };

describe("finding 6: the WhatsApp Status steps never suggest what Türkiye's rules forbid", () => {
  it("the Turkish steps pass the product's own Türkiye closing rule (the old one said “bize yazın”)", () => {
    expect(trSteering("“Sorularınız için bize yazın.” gibi kısa bir not ekleyip gönderin.")).toBeTruthy();
    for (const step of appText("tr").library.post.tips.whatsapp) expect(trSteering(step), step).toBeUndefined();
    expect(closingLineReasons(POSTING_NOTES.tr.whatsappInformOnly, "TR")).not.toContain("booking");
  });

  it("a clinic in Türkiye gets the inform-only last step in every app language; elsewhere the steps are unchanged", () => {
    for (const l of LOCALES) {
      const steps = appText(l).library.post.tips.whatsapp;
      const inTr = whatsappSteps(steps, "tr", POSTING_NOTES[l]);
      expect(inTr, l).toEqual([steps[0], steps[1], POSTING_NOTES[l].whatsappInformOnly]);
      expect(whatsappSteps(steps, "DE", POSTING_NOTES[l]), l).toBe(steps);
      expect(whatsappSteps(steps, null, POSTING_NOTES[l]), l).toBe(steps);
      // Without the notes (a screen that was not given them) the suggestion is dropped, not shown.
      expect(whatsappSteps(steps, "TR", null), l).toEqual([steps[0], steps[1]]);
    }
    expect(src("review-player.tsx")).toContain('tab === "whatsapp" ? whatsappSteps(p.tips.whatsapp, country, notes) : p.tips[tab]');
    expect(src("review-player.tsx")).toMatch(/changing=\{changing\}\s+country=\{country\}/);
  });
});

describe("findings 2 and 9: the week in one sitting and the AI label, where a video is shared", () => {
  it("every language has both lines, and neither names a menu item we could not check", () => {
    for (const l of LOCALES) {
      const n = POSTING_NOTES[l];
      expect(n.batch.length, l).toBeGreaterThan(60);
      expect(n.aiLabel.length, l).toBeGreaterThan(30);
      expect(n.batch, l).toMatch(/Instagram|إنستغرام/);
      for (const unverified of ["Advanced settings", "Schedule this post", "Gelişmiş ayarlar", "Bu gönderiyi planla"]) expect(n.batch, l).not.toContain(unverified);
    }
    expect(postingNotes("it")).toBe(POSTING_NOTES.en);
  });

  it("shows under the share button with the page's notes, and nothing without them", () => {
    const html = decode(
      renderToStaticMarkup(
        <PostingNotesProvider notes={POSTING_NOTES.tr}>
          <PostingNotes />
        </PostingNotesProvider>,
      ),
    );
    expect(html).toContain("Haftanın videolarını tek oturuşta yükleyin.");
    expect(html).toContain("Platform yapay zekâ etiketi istiyorsa paylaşmadan önce etiketi açın.");
    expect(renderToStaticMarkup(<PostingNotes />)).toBe("");
  });

  it("the app's share sheet, the email's /post page and the help center all carry them", async () => {
    expect(src("review-player.tsx")).toMatch(/<SlotLine[^\n]*\n\s*<PostingNotes className="mt-3" \/>/);
    expect(src("post-now.tsx")).toContain('<PostingNotes className="mt-3" />');
    expect(src("app-screens.tsx")).toContain("<PostingNotesProvider notes={postingNotes(locale)}>");
    expect(src("../../app/dentvideo/post/page.tsx")).toContain("<PostingNotesProvider notes={postingNotes(view.locale)}>");
    const { HELP } = await import("@/content/help");
    for (const l of LOCALES) {
      const a = HELP[l].articles;
      expect(a.share.a, l).toContain(POSTING_NOTES[l].batch);
      for (const id of ["share", "instagram", "tiktok-shorts"] as const) expect(a[id].a, `${l} ${id}`).toContain(POSTING_NOTES[l].aiLabel);
    }
  });
});

describe("findings 7 and 8: what the samples and the background photos are", () => {
  const UNEDITED = /unedited|no human editing|exactly as they came out|unbearbeitet|nachbearbeitet|sin editar|edición humana|tal como salieron|sans (aucune )?retouche|non retouchée|telles qu'elles sont sorties|未編集|無編集|手を加えていません|دون (أي )?تعديل|كما خرجت|bez (żadnych ręcznych )?poprawek|bez obróbki|bez edycji|düzenlenmeden|hiçbir düzenleme/i;

  it("no language says the samples are unedited; each says we chose them", () => {
    for (const l of LOCALES) {
      const s = LANDING[l].samples;
      expect(`${s.heading} ${s.text} ${s.badge}`, l).not.toMatch(UNEDITED);
      expect(s.badge, l).not.toContain("·");
      expect(GUIDE_SAMPLE_UI[l].note, l).not.toMatch(UNEDITED);
    }
    expect(en.samples.text).toContain("We chose these three as examples and picked their background photos ourselves.");
    expect(tr.samples.text).toContain("Bu üçünü örnek olarak biz seçtik, arka plan fotoğraflarını da biz belirledik.");
    for (const f of ["../../content/solutions/ui.ts", "../../content/dentvideo-examples.ts"]) expect(src(f), f).not.toMatch(UNEDITED);
  });

  it("the FAQ no longer says the photos never show a clinic (the first sample opens on a treatment room)", () => {
    const all = (l: keyof typeof LANDING) => JSON.stringify(LANDING[l]);
    expect(all("en")).not.toContain("never people, clinics or treatments");
    expect(all("tr")).not.toContain("klinik ya da tedavi sahnesi kullanılmaz");
    expect(all("en")).toContain("an empty treatment room");
    expect(all("tr")).toContain("boş bir muayene odası");
    for (const [l, old] of [["de", "nie Menschen, Praxen"], ["es", "nunca personas, clínicas"], ["fr", "jamais de personnes, de cabinets"], ["ja", "人物、医院、治療の場面は使いません"], ["ar", "ولا عيادات ولا علاجات"], ["pl", "nigdy ludzi, gabinety"]] as const) {
      expect(all(l), l).not.toContain(old);
    }
  });
});

describe("findings 3 and 10: the preview says how to hear it, and a clinic can read its own name", () => {
  const player = src("live-preview-player.tsx");
  it("a muted preview's sound button carries its words, not only an icon", () => {
    expect(player).toContain('data-sound-hint={muted ? "" : undefined}');
    expect(player).toContain('{muted ? <span aria-hidden="true">{text.unmute}</span> : null}');
    for (const l of LOCALES) expect(appText(l).preview.unmute.length, l).toBeGreaterThan(3);
  });

  it("the no-logo name chip is drawn 1.6 times larger in the preview only: about 12 px on a 390 px phone", () => {
    expect(player).toContain("clinicNameScale: 1.6");
    const video = src("../../remotion/Video.tsx");
    expect(video).toContain("grow = 1 }");
    expect(video).toContain("const scale = (width / 1080) * grow;");
    // The phone frame is 300 px wide with a 9 px bezel on each side: 282 px of video for 1080.
    expect((30 * 1.6 * 282) / 1080).toBeGreaterThanOrEqual(12);
  });
});

describe("finding 11: the first-week card gives the waiting hour something to do", () => {
  const card = (l: (typeof LOCALES)[number], paid: boolean) => decode(renderToStaticMarkup(<FirstWeek locale={l} lines={FIRST_WEEK_TEXT[l]} paid={paid} />));

  it("once the plan is active: three things and the way to Settings, in every language", () => {
    for (const l of LOCALES) {
      const h = card(l, true);
      const w = FIRST_WEEK_TEXT[l].whileYouWait;
      expect(h, l).toContain(w.title);
      for (const item of w.items) expect(h, l).toContain(item);
      expect(h, l).toContain('href="/dentvideo/app/settings"');
    }
  });

  it("not while the payment is still being confirmed (Settings is not open yet)", () => {
    expect(card("en", false)).not.toContain('data-testid="first-week-meanwhile"');
  });
});

describe("finding 14: the cancellation email asks why, once, as plain text", () => {
  it("in every language, after the “changed your mind” panel", () => {
    for (const l of LOCALES) {
      const why = BILLING_CONFIRM_COPY[l].cancelled.why;
      const msg = cancelledEmail({ language: l, clinicName: "Örnek Diş Kliniği", endsAt: new Date("2026-12-31T12:00:00Z"), timeZone: "Europe/Istanbul", appUrl: "https://dentvideo.com/app" });
      expect(msg.text, l).toContain(why);
      expect(msg.html, l).not.toMatch(/<form|<input|<textarea/);
    }
    expect(BILLING_CONFIRM_COPY.tr.cancelled.why).toBe("Tek bir ricamız var: sizi en çok ne vazgeçirdi? Bu e-postayı tek cümleyle yanıtlarsanız okuruz.");
  });
});
