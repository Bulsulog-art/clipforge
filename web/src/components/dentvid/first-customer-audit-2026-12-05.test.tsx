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
import { ReviewPanel } from "./review-player";
import { PostNow } from "./post-now";
import type { LibraryItem } from "./library";
import { HELP } from "@/content/help";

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
    // The WhatsApp tab opens on a tap (no markup to render on the server): the panel's wiring is read from the source.
    expect(src("review-player.tsx")).toContain('tab === "whatsapp" ? whatsappSteps(p.tips.whatsapp, country, notes) : p.tips[tab]');
    expect(src("review-player.tsx")).toMatch(/changing=\{changing\}\s+country=\{country\}/);
  });
});

describe("findings 2 and 9: the week in one sitting and the AI label, where a video is shared", () => {
  /** Menu items we could not read on Instagram's or TikTok's own help pages: never named. */
  const UNVERIFIED = ["Advanced settings", "Schedule this post", "More options", "“AI-generated content”", "Gelişmiş ayarlar", "Bu gönderiyi planla", "Diğer seçenekler"];
  const approved: LibraryItem = { id: "a1", kind: "generated", status: "ready", approval: "approved", title: "Bleeding gums", week_of: "2026-11-30", caption: "Two minutes, twice a day.", hashtags: ["dentist"], reasons: [], videoUrl: "/v.mp4", thumbUrl: "/v.jpg", checked: { picture: true } };
  const noop = async () => true;
  const sheet = (l: (typeof LOCALES)[number], slot?: string, notes = true) => {
    const panel = <ReviewPanel locale={l} item={approved} queue={[approved]} index={0} onIndex={() => {}} decide={noop} posted={false} onPosted={() => {}} country="DE" slot={slot} />;
    return decode(renderToStaticMarkup(notes ? <PostingNotesProvider notes={POSTING_NOTES[l]}>{panel}</PostingNotesProvider> : panel));
  };
  const postPage = (l: (typeof LOCALES)[number], slot?: string) =>
    decode(
      renderToStaticMarkup(
        <PostingNotesProvider notes={POSTING_NOTES[l]}>
          <PostNow token="t" appUrl="/app" ttlDays={14} view={{ state: "ready", locale: l, item: { id: "00000000-0000-4000-8000-000000000001", title: "T", videoUrl: "/v.mp4", approval: "approved", posted: false, texts: null, ...(slot ? { slot } : {}) } }} />
        </PostingNotesProvider>,
      ),
    );

  it("every language has both lines; the condition comes before the advice, and no menu item we could not check is named", () => {
    for (const l of LOCALES) {
      const n = POSTING_NOTES[l];
      expect(n.batch.length, l).toBeGreaterThan(60);
      expect(n.aiLabel.length, l).toBeGreaterThan(30);
      expect(n.batch, l).toMatch(/Instagram|إنستغرام/);
      const a = HELP[l].articles;
      for (const text of [n.batch, n.aiLabel, a.share.a, a.instagram.a, a["tiktok-shorts"].a]) for (const unverified of UNVERIFIED) expect(text, `${l} ${unverified}`).not.toContain(unverified);
    }
    expect(POSTING_NOTES.en.batch).toBe("Short on time? If Instagram or TikTok offers scheduling for your account, you can upload the whole week's videos in one sitting: set each one to the day and time we suggest, and they go out by themselves through the week.");
    expect(POSTING_NOTES.tr.batch).toBe("Vaktiniz az mı? Instagram ya da TikTok hesabınızda planlama seçeneği varsa haftanın videolarını tek oturuşta yükleyebilirsiniz: her videoyu önerdiğimiz gün ve saate ayarlayın; hafta boyunca kendiliğinden yayımlanır.");
    // Scheduling is offered only "if" the platform has it: the sentence never opens on the instruction to upload.
    expect(POSTING_NOTES.en.batch.indexOf("If Instagram")).toBeLessThan(POSTING_NOTES.en.batch.indexOf("upload"));
    expect(POSTING_NOTES.tr.batch.indexOf("varsa")).toBeLessThan(POSTING_NOTES.tr.batch.indexOf("yükleyebilirsiniz"));
    expect(postingNotes("it")).toBe(POSTING_NOTES.en);
  });

  it("the AI label line says what is synthetic: the voice, and some of the background images", () => {
    expect(POSTING_NOTES.en.aiLabel).toBe("The narration is a synthetic voice, and some background images are AI-generated. Where the platform requires an AI label, turn it on before you share.");
    expect(POSTING_NOTES.tr.aiLabel).toBe("Seslendirme sentetik bir sestir, arka plan görsellerinin bir kısmı da yapay zekâ ile üretilmiştir. Platform yapay zekâ etiketi istiyorsa paylaşmadan önce etiketi açın.");
    for (const l of LOCALES) expect(POSTING_NOTES[l].aiLabel, l).toMatch(/AI|KI|IA|yapay zekâ|الذكاء الاصطناعي/);
  });

  it("without the page's notes nothing shows; “the day and time we suggest” shows only next to a suggested time", () => {
    const notes = (slot: boolean) => decode(renderToStaticMarkup(<PostingNotesProvider notes={POSTING_NOTES.tr}><PostingNotes slot={slot} /></PostingNotesProvider>));
    expect(notes(true)).toContain(POSTING_NOTES.tr.batch);
    expect(notes(true)).toContain(POSTING_NOTES.tr.aiLabel);
    expect(notes(false)).not.toContain(POSTING_NOTES.tr.batch);
    expect(notes(false)).toContain(POSTING_NOTES.tr.aiLabel);
    expect(renderToStaticMarkup(<PostingNotes slot />)).toBe("");
  });

  it("the app's share sheet shows them under the suggested time, in every language", () => {
    for (const l of LOCALES) {
      const withSlot = sheet(l, "Tue 12:30");
      expect(withSlot, l).toContain(POSTING_NOTES[l].batch);
      expect(withSlot, l).toContain(POSTING_NOTES[l].aiLabel);
      expect(withSlot.indexOf("Tue 12:30"), l).toBeLessThan(withSlot.indexOf(POSTING_NOTES[l].batch));
      const noSlot = sheet(l);
      expect(noSlot, l).not.toContain(POSTING_NOTES[l].batch);
      expect(noSlot, l).toContain(POSTING_NOTES[l].aiLabel);
    }
    expect(sheet("en", "Tue 12:30", false)).not.toContain("data-posting-notes");
  });

  it("the email's /post page shows them too, and the page hands its own language's notes over", () => {
    expect(postPage("tr", "Sal 12:30")).toContain(POSTING_NOTES.tr.batch);
    expect(postPage("tr")).not.toContain(POSTING_NOTES.tr.batch);
    expect(postPage("tr")).toContain(POSTING_NOTES.tr.aiLabel);
    // Server pages (async, with a database): which notes they pass is read from the source.
    expect(src("app-screens.tsx")).toContain("<PostingNotesProvider notes={postingNotes(locale)}>");
    expect(src("../../app/dentvideo/post/page.tsx")).toContain("<PostingNotesProvider notes={postingNotes(view.locale)}>");
  });

  it("the help center carries both lines", () => {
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
    // Where the images come from: some are stock photos, some are generated (worker backgrounds library); neither shows people.
    expect(all("en")).toContain("Some are stock photos and some are AI-generated images.");
    expect(all("tr")).toContain("Bir kısmı stok fotoğraf, bir kısmı yapay zekâ ile üretilmiş görseldir.");
    for (const l of LOCALES) expect(all(l), l).toMatch(/AI-generated|KI-generierte|generadas con IA|générées par IA|AI生成|مولَّدة بالذكاء الاصطناعي|wygenerowane przez AI|yapay zekâ ile üretilmiş/);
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

  it("the handle and the closing line are promised from next week (the running week read the profile when it started)", () => {
    expect(FIRST_WEEK_TEXT.en.whileYouWait.items[0]).toBe("Add your Instagram or TikTok handle: it appears from next week's videos on.");
    expect(FIRST_WEEK_TEXT.tr.whileYouWait.items[0]).toBe("Instagram ya da TikTok kullanıcı adınızı ekleyin; gelecek haftanın videolarından itibaren yer alır.");
    for (const l of LOCALES) {
      const [handle, closing] = FIRST_WEEK_TEXT[l].whileYouWait.items;
      for (const text of [handle, closing]) expect(text, l).toMatch(/next week|nächsten Woche|próxima semana|gelecek haftanın|semaine prochaine|来週|الأسبوع القادم|przyszłego tygodnia/);
    }
    // The week job loads the clinic once, before it writes anything, and makes every video from that copy.
    const jobs = fs.readFileSync(path.join(__dirname, "../../../../worker/src/dentvid/jobs.ts"), "utf8");
    const make = jobs.slice(jobs.indexOf("async function makeWeek("), jobs.indexOf("async function", jobs.indexOf("async function makeWeek(") + 10));
    expect(make.match(/await loadClinic\(/g)).toHaveLength(1);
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
