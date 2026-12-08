import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/content/dentvideo-locales";
import { CAPTION_EDIT_TEXT, type CaptionProblemCode } from "@/content/dentvideo-caption-edit";
import { samplePostTexts } from "./posting-samples";
import {
  CAPTION_EDIT_MAX,
  TR_CAPTION_NOTICE,
  captionBase,
  captionEditProblems,
  captionProblemText,
  cleanCaption,
  hashtagsIn,
  withCaptionEdit,
} from "./caption-edit";

const codes = (text: string, args: Parameters<typeof captionEditProblems>[1] = { field: "instagram" }) => captionEditProblems(text, args).map((p) => p.code);
const ours = samplePostTexts("en");

describe("captionEditProblems: the clinic's text passes the same fixed checks as ours", () => {
  it("our own sample texts pass in every language, for the language's market", () => {
    const country = { en: "GB", de: "DE", es: "ES", tr: "TR", fr: "FR", ja: "JP", ar: "AE", pl: "PL" } as const;
    for (const l of LOCALES) {
      const s = samplePostTexts(l);
      expect(captionEditProblems(s.instagram, { field: "instagram", country: country[l], original: s.instagram }), l).toEqual([]);
      expect(captionEditProblems(s.short, { field: "short", country: country[l], original: s.short }), l).toEqual([]);
      // Also when judged without our text to compare with: nothing in them is a claim.
      expect(captionEditProblems(s.instagram, { field: "instagram", country: country[l] }), l).toEqual([]);
    }
  });

  it("a plain reworded text passes", () => {
    expect(codes("Whitening toothpaste only polishes surface stains.\n\nAsk us at your next check-up.\n\n#dentist #teethwhitening")).toEqual([]);
  });

  it.each<[string, CaptionProblemCode, string]>([
    ["The best dentist in Bristol.", "best", "best dentist"],
    ["Whitening with guaranteed results.", "promise", "guaranteed"],
    ["Completely painless treatment.", "promise", "painless"],
    ["20% off whitening this month.", "price", "20% off"],
    ["See our before and after photos.", "beforeAfter", "before and after"],
    ["Our patients love us: 5-star reviews!", "testimonial", ""],
    ["Book now before it's too late.", "fear", ""],
  ])("refuses %j (%s) and names the phrase", (text, code, phrase) => {
    const found = captionEditProblems(text, { field: "instagram", country: "GB" });
    const p = found.find((x) => x.code === code);
    expect(p, JSON.stringify(found)).toBeTruthy();
    expect(p!.phrase).toBeTruthy();
    if (phrase) expect(p!.phrase!.toLowerCase()).toContain(phrase.split(" ")[0]);
  });

  it("reads hashtags as words: #painless_whitening is a promise", () => {
    expect(codes("Whitening explained.\n\n#painless_whitening")).toContain("promise");
  });

  it("applies the clinic's country: Türkiye refuses steering to book, elsewhere it is a normal invitation", () => {
    const text = "Diş taşı neden oluşur?\n\nRandevu alın, sizi bekliyoruz.";
    expect(codes(text, { field: "instagram", country: "TR" })).toContain("booking");
    expect(codes("Plaque explained. You are welcome to book a check-up with us.", { field: "instagram", country: "GB" })).toEqual([]);
    // Türkiye's wider steering check (week.ts captionProblems): "kliniğimize" sends the viewer to the clinic.
    expect(codes("Diş taşı hakkında bilgi. Sorularınız için kliniğimize gelin.", { field: "instagram", country: "TR" })).toContain("booking");
  });

  it("market packs: a German post addressed to children, a US specialist claim", () => {
    expect(codes("Hallo Kinder, heute geht es ums Zähneputzen.", { field: "instagram", country: "DE" })).toContain("market");
    expect(codes("Our implant specialists explain bone grafts.", { field: "instagram", country: "US" })).toContain("market");
  });

  it("Türkiye: the required sentence in our text must stay, word for word", () => {
    const original = `Diş taşı hakkında.\n\n${TR_CAPTION_NOTICE}\n\n#dishekimi`;
    expect(codes(original, { field: "instagram", country: "TR", original })).toEqual([]);
    const without = "Diş taşı hakkında bilgi.\n\n#dishekimi";
    const p = captionEditProblems(without, { field: "instagram", country: "TR", original });
    expect(p.map((x) => x.code)).toEqual(["notice"]);
    expect(p[0].notice).toBe(TR_CAPTION_NOTICE);
    // Changed by one word is removed too.
    expect(codes(original.replace("önerilir", "iyi olur"), { field: "instagram", country: "TR", original })).toContain("notice");
  });

  it("the Türkiye sentence is the worker's, word for word", () => {
    const worker = fs.readFileSync(path.resolve(__dirname, "../../../../worker/src/dental/mandatory-notice.ts"), "utf8");
    expect(worker).toContain(`"${TR_CAPTION_NOTICE}"`);
  });

  it("limits: 2,200 characters per text, 5 hashtags on Instagram (TikTok text has no tag cap here)", () => {
    expect(codes("a".repeat(CAPTION_EDIT_MAX))).toEqual([]);
    const long = captionEditProblems("a".repeat(CAPTION_EDIT_MAX + 1), { field: "instagram" });
    expect(long).toEqual([{ code: "tooLong", n: 2201, max: 2200 }]);
    const six = "Tips.\n\n#a1 #b #c #d #e #f";
    expect(captionEditProblems(six, { field: "instagram" })).toEqual([{ code: "tooManyTags", n: 6, max: 5 }]);
    expect(codes(six, { field: "short" })).toEqual([]);
    expect(codes("   \n ")).toEqual(["empty"]);
  });

  it("counts hashtags as Instagram does: '#1' and 'C#' are not tags, '#zahnarzt_münchen' is one", () => {
    expect(hashtagsIn("#1 C# #zahnarzt_münchen #歯医者 a#b")).toEqual(["#zahnarzt_münchen", "#歯医者"]);
  });

  it("the clinic's own name and city are not claims (our '📍' line names them)", () => {
    const text = "Flossing explained.\n\n📍 Best Choice Dental · Leeds";
    expect(codes(text, { field: "instagram", country: "GB", names: ["Best Choice Dental", "Leeds"] })).toEqual([]);
    expect(codes(`${text}\n\nThe best clinic in town.`, { field: "instagram", country: "GB", names: ["Best Choice Dental", "Leeds"] })).toContain("best");
  });

  it("a phrase our own text carries may stay, as often as ours has it, but not be added", () => {
    const original = "Call us today if a tooth is knocked out.";
    // Our text already passed our review with it (the model's too): keeping it is not a new claim.
    expect(codes("Call us today if a tooth is knocked out. Keep it in milk.", { field: "instagram", original })).toEqual([]);
    const withBest = "The best way to floss is gently.";
    expect(codes(withBest, { field: "instagram", original: withBest })).toEqual([]);
    expect(codes(`${withBest} The best clinic too.`, { field: "instagram", original: withBest })).toContain("best");
  });

  it("cleanCaption: line ends and stray control characters", () => {
    expect(cleanCaption("  a\r\nb\u0007\tc  ")).toBe("a\nb\tc");
  });
});

describe("withCaptionEdit: the stored edit over our text", () => {
  it("lays each edited field over ours and says which", () => {
    const row = { instagram: "Mine.", short: null, base: captionBase(ours) };
    expect(withCaptionEdit(ours, row)).toEqual({ texts: { instagram: "Mine.", short: ours.short }, edited: ["instagram"] });
  });

  it("an edit of an older version of our text (the video was remade) is ignored", () => {
    const row = { instagram: "Mine.", short: "Mine too.", base: captionBase({ instagram: "old", short: "old" }) };
    expect(withCaptionEdit(ours, row)).toEqual({ texts: ours, edited: [] });
  });

  it("nothing stored, or unusable values, leave ours", () => {
    expect(withCaptionEdit(ours, null)).toEqual({ texts: ours, edited: [] });
    expect(withCaptionEdit(ours, { instagram: 42, short: "   ", base: captionBase(ours) })).toEqual({ texts: ours, edited: [] });
    expect(withCaptionEdit(ours, { instagram: "x".repeat(2201), base: captionBase(ours) }).edited).toEqual([]);
  });

  it("captionBase is short, stable and changes with either text", () => {
    expect(captionBase(ours)).toMatch(/^[0-9a-f]{16}$/);
    expect(captionBase(ours)).toBe(captionBase({ ...ours }));
    expect(captionBase({ ...ours, short: `${ours.short}.` })).not.toBe(captionBase(ours));
  });
});

describe("the clinic's sentences", () => {
  it("every language has every sentence, filled without leftovers", () => {
    const keys = Object.keys(CAPTION_EDIT_TEXT.en.problems) as CaptionProblemCode[];
    for (const l of LOCALES) {
      const t = CAPTION_EDIT_TEXT[l];
      expect(Object.keys(t.problems).sort(), l).toEqual([...keys].sort());
      for (const code of keys) {
        const s = captionProblemText(t.problems, { code, phrase: "PHRASE", n: 9, max: 5, notice: "NOTICE" });
        expect(s, `${l} ${code}`).not.toMatch(/\{\w+\}/);
        if (t.problems[code].includes("{phrase}")) expect(s).toContain("PHRASE");
        // Plain words: no em dash, no semicolon.
        expect(s, `${l} ${code}`).not.toMatch(/[—;]/);
      }
      for (const v of [t.save, t.cancel, t.reset, t.saved, t.help, t.failed, t.unavailable]) expect(v.trim(), l).not.toBe("");
      // Honest (review of PR #349): an edit gets the fixed phrase rules, not our whole review.
      for (const v of [t.saved, t.help]) expect(v, l).not.toMatch(/same checks|dieselben Prüfungen|mismas revisiones|aynı kontroller|mêmes vérifications|同じ確認|الفحوص نفسها|te same kontrole/);
    }
  });

  it("every rule that can stop a text has a sentence that names the phrase", () => {
    for (const code of ["promise", "best", "price", "beforeAfter", "testimonial", "fear", "booking", "market"] as const)
      for (const l of LOCALES) expect(CAPTION_EDIT_TEXT[l].problems[code], `${l} ${code}`).toContain("{phrase}");
  });
});

/* ------------------------------------------------------------ review of PR #349 */

const refused = (text: string, args: Parameters<typeof captionEditProblems>[1]) => captionEditProblems(text, args).length > 0;

describe("review B1: a phrase in our text never pays for a different claim", () => {
  it.each<[string, string, string]>([
    ["GB", "Permanent teeth arrive around age six.", "Our whitening gives permanent results."],
    ["TR", "Kalıcı dişler altı yaş civarında çıkar.", "Tedavimiz kalıcı beyazlık sağlar."],
    ["GB", "Whitening results are not guaranteed.", "Whitening results are guaranteed."],
    ["TR", "Hiçbir tedavi sonucu garanti etmez.", "Sonuç garanti."],
    ["GB", "Rinse before and after meals.", "See our before and after photos."],
    ["GB", "If a tooth is knocked out, call us today.", "Want whiter teeth? Call us today."],
    ["GB", "A crown is cemented to secure it.", "A crown is our cure for cracked teeth."],
    ["GB", "Don't miss out on healthy gums.", "Don't miss out on healthy gums. Book now before it's too late."],
  ])("%s: ours %j, edit %j is refused", (country, original, edit) => {
    expect(refused(edit, { field: "instagram", country, original }), edit).toBe(true);
  });

  it("our own sentence, kept unchanged, may stay; the same words in a new sentence may not", () => {
    // Its neighbours stay too (second review: "Is whitening permanent? Yes, with us." kept our question).
    const original = "Don't miss out on healthy gums.\n\nFloss once a day.\n\nRinse after meals.";
    expect(codes("Don't miss out on healthy gums.\n\nFloss once a day.\n\nRinse well after meals.", { field: "instagram", original })).toEqual([]);
    expect(codes("Don't miss out on healthy gums.\n\nFloss gently once a day.\n\nRinse after meals.", { field: "instagram", original })).toContain("fear");
    expect(codes("Floss once a day. Don't miss out on this offer.", { field: "instagram", original })).toContain("fear");
  });
});

describe("review B2: Turkish capitals do not slip past the rules", () => {
  it.each(["İndirim var.", "İlk ve tek klinik.", "İNDİRİM", "GARANTİ", "AĞRISIZ", "ACISIZ", "ÜCRETSİZ MUAYENE", "EN İYİ KLİNİK", "KALICI BEYAZLIK", "TAKSİT", "HEDİYE", "ÇEKİLİŞ", "BEĞENİN", "BİZE ULAŞIN", "KLİNİĞİMİZE GELİN"])("%j is refused in Türkiye", (text) => {
    expect(refused(text, { field: "instagram", country: "TR" }), text).toBe(true);
  });
});

describe("review S1: the scan reads what the reader sees", () => {
  it.each([
    "Pain free whitening.",
    "The best\ndentist in town.",
    "Pain​less whitening.",
    "Pain­less whitening.",
    "p a i n l e s s whitening",
    "p.a.i.n.l.e.s.s whitening",
    "ｇｕａｒａｎｔｅｅｄ results",
  ])("%j is refused", (text) => {
    expect(refused(text, { field: "instagram", country: "GB" }), text).toBe(true);
  });

  it("a word mixing Latin with Cyrillic or Greek letters is refused", () => {
    // "painless" with a Cyrillic "а", and with a Greek "ο" in "guaranteed".
    expect(codes("pаinless whitening", { field: "instagram", country: "GB" })).toContain("mixedScript");
    expect(codes("guaranteοd smiles", { field: "instagram", country: "GB" })).toContain("mixedScript");
    expect(codes("Зубная паста and toothpaste", { field: "instagram", country: "GB" })).toEqual([]);
  });

  it("Türkiye: words typed without Turkish letters are read too", () => {
    for (const text of ["agrisiz implant", "acisiz tedavi", "ucretsiz muayene", "kesin sonuc"]) expect(refused(text, { field: "instagram", country: "TR" }), text).toBe(true);
  });

  it("stores the text as typed, without invisible format characters (but keeps emoji joins)", () => {
    expect(cleanCaption("a‮b﻿c​d")).toBe("abcd");
    expect(cleanCaption("👨‍⚕️ ok")).toBe("👨‍⚕️ ok");
    expect(cleanCaption("Ｆｕｌｌ")).toBe("Ｆｕｌｌ");
  });
});

describe("review S2: hashtags are read word by word, and run-together claims are caught", () => {
  it.each(["#bestdentist", "#painlessdentistry", "#guaranteedresults", "#BestDentistColumbus", "#PainFree", "#indirimli", "#garantilisonuç", "#topclinic"])("%s is refused", (tag) => {
    expect(refused(`Flossing explained.\n\n#dentist ${tag}`, { field: "instagram", country: "GB" }), tag).toBe(true);
  });

  it("ordinary tags pass", () => {
    expect(codes("Flossing explained.\n\n#dentist #oralhealth #flossing #smile #teeth", { field: "instagram", country: "GB" })).toEqual([]);
  });
});

describe("review S4: the clinic's name never neutralises a claim", () => {
  it("a name is only left out on the 📍 line, and only when the name is not itself a claim", () => {
    expect(codes("Painless whitening explained.", { field: "instagram", country: "GB", names: ["Painless"] })).toContain("promise");
    expect(codes("Flossing.\n\n📍 Painless Dental · Leeds", { field: "instagram", country: "GB", names: ["Painless Dental", "Leeds"] })).toContain("promise");
    expect(codes("Dent guarantees results.", { field: "instagram", country: "GB", names: ["Dent"] })).toContain("promise");
    expect(codes("Free consultation at Free.", { field: "instagram", country: "GB", names: ["Free"] })).toContain("price");
    // A short name is never left out: "Top" is not taken away from "Top Dentist".
    expect(codes("Flossing.\n\n📍 Top Dentist · Leeds", { field: "instagram", country: "GB", names: ["Top", "Leeds"] })).toContain("best");
    // A name that is a claim on its own stays one, even on the 📍 line.
    expect(codes("Flossing.\n\n📍 Number One Dental · Leeds", { field: "instagram", country: "GB", names: ["Number One Dental", "Leeds"] })).toContain("best");
  });

  it("our own 📍 line, kept as it is, stays", () => {
    const original = "Flossing.\n\nRinse.\n\n📍 Best Smiles Studio · Leeds";
    expect(codes("Flossing gently.\n\nRinse.\n\n📍 Best Smiles Studio · Leeds", { field: "instagram", country: "GB", original })).toEqual([]);
  });
});

describe("review S5: Türkiye's rules never fail open", () => {
  const original = `Diş taşı hakkında.\n\n${TR_CAPTION_NOTICE}`;
  it("the notice in our text must stay whatever the country field says", () => {
    for (const country of [undefined, null, "", "GB", "Türkiye"]) expect(codes("Diş taşı hakkında.", { field: "instagram", country, original }), String(country)).toContain("notice");
  });
  it("a Turkish clinic without a country, or with 'Türkiye' / 'Turkey', gets Türkiye's rules", () => {
    expect(codes("Randevu alın.", { field: "instagram", country: null, language: "tr" })).toContain("booking");
    expect(codes("Randevu alın.", { field: "instagram", country: "Türkiye" })).toContain("booking");
    expect(codes("Randevu alın.", { field: "instagram", country: "Turkey" })).toContain("booking");
  });
  it("the notice with different spacing still counts as kept", () => {
    expect(codes(`Diş taşı hakkında.\n\n${TR_CAPTION_NOTICE.replace(". ", ".\n")}`, { field: "instagram", country: "TR", original })).toEqual([]);
  });
});

describe("review S6: fewer false alarms, whole prices", () => {
  it("English 'promote' and German 'Promotion' pass; French 'promo' does not", () => {
    expect(codes("Fluoride helps promote strong enamel.", { field: "instagram", country: "GB" })).toEqual([]);
    expect(codes("Nach seiner Promotion in Zahnmedizin.", { field: "instagram", country: "DE" })).toEqual([]);
    expect(codes("Blanchiment en promo ce mois-ci.", { field: "instagram", country: "FR" })).toContain("price");
  });
  it("a price is named in full", () => {
    const p = captionEditProblems("Implant 15.000 TL.", { field: "instagram", country: "TR" }).find((x) => x.code === "price");
    expect(p?.phrase).toBe("15.000 TL");
  });
});

/* ------------------------------------------------------- second review of PR #349 */

const gb = (text: string, extra: Partial<Parameters<typeof captionEditProblems>[1]> = {}) => captionEditProblems(text, { field: "instagram", country: "GB", ...extra });
const trq = (text: string, extra: Partial<Parameters<typeof captionEditProblems>[1]> = {}) => captionEditProblems(text, { field: "instagram", country: "TR", language: "tr", ...extra });

// The reviewer's cases, with the clinic renamed (demo-names.test.ts retires the name they used).
describe("review 2 B1: the 📍 line is scanned with the names in place", () => {
  const names = ["Harbour Dental Clinic", "Bristol"];
  it.each([
    "📍 The best Harbour Dental Clinic in Bristol",
    "📍 Best in Bristol",
    "📍 Top Harbour Dental Clinic",
    "📍 Leading Bristol Harbour Dental Clinic",
    "📍 pain Bristol less",
    "📍 award Harbour Dental winning",
    "📍 pain Harbour Dental free",
  ])("%j is refused", (text) => {
    expect(gb(text, { names }).length, text).toBeGreaterThan(0);
  });
  it("a plain 📍 line with the name and city passes", () => {
    expect(gb("Flossing.\n\n📍 Harbour Dental Clinic · Bristol", { names })).toEqual([]);
  });
});

describe("review 2 S2: separators, look-alikes and spelled-out words", () => {
  it.each([
    "pain‑free", "pain–free", "pain—free", "pain/free", "pain·free", "risk‑free",
    "The best‑dentist", "the best 🦷 dentist", "the \"best\" dentist", "the *best* dentist", "best⠀dentist", "bestㅤdentist",
    "guaran͏teed", "guaránteed", "ɢᴜᴀʀᴀɴᴛᴇᴇᴅ", "🅶🆄🅰🆁🅰🅽🆃🅴🅴🅳", "Ⓖⓤⓐⓡⓐⓝⓣⓔⓔⓓ", "g̲u̲a̲r̲a̲n̲t̲e̲e̲d̲",
    "gua ran teed", "guar-anteed", "pain less", "g-u-a-r-a-n-t-e-e-d", "g, u, a, r, a, n, t, e, e, d", "G/U/A/R/A/N/T/E/E/D", "p🦷a🦷i🦷n🦷l🦷e🦷s🦷s",
    "gu4ranteed", "pa1nless", "b3st dentist", "1OO% safe", "💯% safe", "💯 safe",
    "painfree", "booknow", "specialoffer", "beforeafter", "before-after", "before / after", "before → after", "100 percent safe", "pa!nless", "painle$$",
    "#best-dentist", "#pain-less", "@bestdentistbristol", "bestdentist.com", "www.painless-dentistry.co.uk",
  ])("%j is refused", (text) => {
    expect(gb(text).length, text).toBeGreaterThan(0);
  });

  it("other languages without their accents, and German written with ue/oe/ae", () => {
    for (const [c, t] of [
      ["DE", "fuer immer"], ["DE", "fuehrende Praxis"], ["DE", "guenstigste Praxis"], ["DE", "Marktfuehrer"],
      ["ES", "exito garantizado"], ["ES", "solucion definitiva"], ["ES", "promocion"], ["FR", "reduction de 20"], ["FR", "temoignages"], ["PL", "znizka"], ["PL", "na cale zycie"],
    ] as const)
      expect(captionEditProblems(t, { field: "instagram", country: c }).length, `${c} ${t}`).toBeGreaterThan(0);
  });

  it("Arabic with tatweel or harakat, Japanese with dots between the characters", () => {
    expect(captionEditProblems("مضـمـون", { field: "instagram", country: "AE" }).length).toBeGreaterThan(0);
    expect(captionEditProblems("بِدُونِ أَلَم", { field: "instagram", country: "AE" }).length).toBeGreaterThan(0);
    for (const t of ["無・痛", "割/引", "完・治", "無 痛 治 療"]) expect(captionEditProblems(t, { field: "instagram", country: "JP" }).length, t).toBeGreaterThan(0);
  });

  it("ordinary text with dashes, slashes and emoji still passes", () => {
    for (const t of [
      "Brush twice a day — morning and night 🦷",
      "Sugar-free gum after meals can help.",
      "Brush before and after meals.",
      "Brush before / after meals.",
      "Whitening results are not guaranteed.",
      "Children's permanent teeth arrive around age six.",
      "Floss / brush / rinse: in that order.",
      "Ask us at your next check-up 😊",
    ])
      expect(gb(t), t).toEqual([]);
  });
});

describe("review 2 S3: Türkiye's wording", () => {
  it.each([
    "%100 başarı", "% 100 başarı", "yüzde yüz başarı",
    "Öncesi-sonrası", "Öncesi/sonrası", "Öncesi & sonrası",
    "Randevu için arayın.", "Randevu için DM.", "Randevu için: 0532 000 00 00", "Sizleri bekliyoruz.", "Muayeneye bekleriz.", "Bize mesaj atın.", "Online randevu",
    "Profildeki linke tıklayın.", "randevu-alın", "Randevu aIın",
    "1500 ₺", "1500 lira", "Muayene ücretsiz.", "ücretsiz ilk muayene", "Uygun fiyat",
    "1 numara", "İzmir'in en iyisi", "eniyi klinik",
    "ömürlük implant", "hayat boyu", "kesin çözüm", "Ağrı yok.",
    "Hastamız çok memnun kaldı.", "Başkaları garanti vermez ama biz veririz.", "Garanti olmaz diyenlere inat.",
    "Paylaşın!", "Kaydedin.", "Takip edin.", "Beğen.",
  ])("%j is refused", (text) => {
    expect(trq(text).length, text).toBeGreaterThan(0);
  });
});

describe("review 2 S4: our sentence may stay only with its neighbours unchanged", () => {
  it.each<[string, string]>([
    ["Is whitening permanent? No, it fades over time.\n\nAsk us at your next check-up.", "Is whitening permanent? Yes, with us.\n\nAsk us at your next check-up."],
    ["Many people ask:\nPainless?\nNot always, but numbing helps.", "Our implants:\nPainless?\nYes!"],
    ["No filling is permanent\nResults vary.", "No filling is permanent\nOurs are though."],
  ])("ours %j, edit %j is refused", (original, edit) => {
    expect(gb(edit, { original }).length, edit).toBeGreaterThan(0);
  });
  it("our text kept whole still passes", () => {
    const original = "Is whitening permanent? No, it fades over time.\n\nAsk us at your next check-up.";
    expect(gb(`${original}\n\n#teeth`, { original })).toEqual([]);
  });
});

describe("review 2 S5: a Turkish-language clinic gets Türkiye's rules whatever the country", () => {
  it("adds Türkiye's rules to the country's", () => {
    expect(codes("Randevu alın.", { field: "instagram", country: "DE", language: "tr" })).toContain("booking");
    expect(codes("Randevu alın.", { field: "instagram", country: "CY", language: "tr" })).toContain("booking");
    // The country's own rules still apply.
    expect(codes("Hallo Kinder, heute geht es ums Zähneputzen.", { field: "instagram", country: "DE", language: "tr" })).toContain("market");
  });
});
