import { describe, expect, it } from "vitest";
import { asciiSlug, attachmentHeader, downloadBase, downloadBaseUnicode, filePlaces, unicodeSlug, type PlaceRow } from "./download-name";

/**
 * Download names (UI sweep 2026-12-02): Japanese and Arabic titles downloaded as "dentvideo.mp4",
 * then "dentvideo (1).mp4" … Every name is now unique within the clinic (week and number) and says
 * something in every language; the title in the clinic's own script travels only as RFC 5987 filename*.
 */

const WEEK = "2026-11-30";
const at = (m: number) => `2026-11-28T18:${String(m).padStart(2, "0")}:00Z`;
const gen = (id: string, m: number, extra: Partial<PlaceRow> = {}): PlaceRow => ({ id, kind: "generated", week_of: WEEK, created_at: at(m), ...extra });
const ASCII_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe("download names: unique and meaningful in every language", () => {
  it("Japanese and Arabic titles: never 'dentvideo.mp4' twice, the week and number say which video it is", () => {
    const rows = [gen("j1", 1), gen("j2", 2), gen("j3", 3), gen("j4", 4), gen("j5", 5)];
    const places = filePlaces(rows);
    const ja = ["歯ぐきの出血", "知覚過敏", "ホワイトニング", "親知らず", "歯石取り"];
    const names = rows.map((r, i) => downloadBase({ clinic: "サンプル歯科", place: places.get(r.id), title: ja[i], language: "ja" }));
    expect(names).toEqual(["dentvideo-2026-11-30-1", "dentvideo-2026-11-30-2", "dentvideo-2026-11-30-3", "dentvideo-2026-11-30-4", "dentvideo-2026-11-30-5"]);
    const ar = names.map((_, i) => downloadBase({ clinic: "Sample Dental Practice", place: places.get(rows[i].id), title: "تبييض الأسنان", language: "ar" }));
    expect(new Set(ar).size).toBe(5);
    expect(ar[0]).toBe("sample-dental-practice-2026-11-30-1");
    for (const n of [...names, ...ar]) expect(n).toMatch(ASCII_NAME);
  });

  it("the title in the clinic's script goes in filename*, with the ASCII name as filename", () => {
    const place = filePlaces([gen("a", 1), gen("b", 2)]).get("b");
    const parts = { clinic: "サンプル歯科", place, title: "歯ぐきの出血", language: "ja" };
    const header = attachmentHeader(`${downloadBase(parts)}.srt`, `${downloadBaseUnicode(parts)}.srt`);
    expect(header).toBe(`attachment; filename="dentvideo-2026-11-30-2.srt"; filename*=UTF-8''${encodeURIComponent("サンプル歯科-2026-11-30-2-歯ぐきの出血.srt")}`);
    // The header itself is plain ASCII (HTTP header values are bytes), and decodes back to the name.
    expect(header).toMatch(/^[\x20-\x7e]+$/);
    expect(decodeURIComponent(header.split("UTF-8''")[1])).toBe("サンプル歯科-2026-11-30-2-歯ぐきの出血.srt");
    const arabic = downloadBaseUnicode({ clinic: "عيادة أسنان تجريبية", place, title: "تبييض الأسنان", language: "ar" });
    expect(arabic).toBe("عيادة-أسنان-تجريبية-2026-11-30-2-تبييض-الأسنان");
  });

  it("no filename* when the ASCII name already says it all; RFC 5987 escapes ' ( ) *", () => {
    expect(attachmentHeader("sample-2026-11-30-1-bleeding-gums.srt", "sample-2026-11-30-1-bleeding-gums.srt")).toBe('attachment; filename="sample-2026-11-30-1-bleeding-gums.srt"');
    expect(attachmentHeader("x.srt", "l'été (2)*.srt")).toBe(`attachment; filename="x.srt"; filename*=UTF-8''l%27%C3%A9t%C3%A9%20%282%29%2A.srt`);
    // A name that somehow carried a quote or a backslash can never break out of filename="…".
    expect(attachmentHeader('a"b\\c.srt')).toBe('attachment; filename="a-b-c.srt"');
  });

  it("Latin titles keep their words, transliterated: Turkish, German, Polish, French, Spanish", () => {
    expect(asciiSlug("Diş taşı temizliği neden önemli?")).toBe("dis-tasi-temizligi-neden-onemli");
    expect(asciiSlug("Große Füllung", { lang: "de" })).toBe("grosse-fuellung");
    expect(asciiSlug("Zähne über Nacht", { lang: "de" })).toBe("zaehne-ueber-nacht");
    expect(asciiSlug("Sağlıklı gülüş", { lang: "tr" })).toBe("saglikli-gulus");
    expect(asciiSlug("Złamany ząb – co robić?", { lang: "pl" })).toBe("zlamany-zab-co-robic");
    expect(asciiSlug("Œuf et cœur", { lang: "fr" })).toBe("oeuf-et-coeur");
    expect(asciiSlug("¿Encías que sangran?", { lang: "es" })).toBe("encias-que-sangran");
    // Full-width and Arabic-Indic digits are digits; a stray "Q&A" in a Japanese title is not a title.
    expect(asciiSlug("５つの質問")).toBe("");
    expect(asciiSlug("ホワイトニングQ&A")).toBe("");
    expect(asciiSlug("Step ٣")).toBe("step-3");
    expect(asciiSlug("???")).toBe("");
  });

  it("a Practice week: seven videos, seven versions, numbers from the order they were made, whatever their state", () => {
    const rows: PlaceRow[] = [];
    for (let i = 1; i <= 7; i++) rows.push(gen(`v${i}`, i));
    for (let i = 1; i <= 7; i++) rows.push({ id: `t${i}`, kind: "translation", week_of: WEEK, created_at: at(30 + i), topic: { translationOf: `v${8 - i}`, language: "es" } });
    const places = filePlaces(rows.reverse());
    expect(places.get("v1")).toEqual({ date: WEEK, n: 1 });
    expect(places.get("v7")).toEqual({ date: WEEK, n: 7 });
    expect(places.get("t1")).toEqual({ date: WEEK, n: 7, lang: "es" });
    const names = rows.map((r) => downloadBase({ clinic: "Sample", place: places.get(r.id), title: "歯ぐき", id: r.id }));
    expect(new Set(names).size).toBe(14);
  });

  it("a number never moves: a video made later goes after, a failed or declined one keeps its place", () => {
    const week = [gen("b", 2), gen("a", 1), gen("c", 3)];
    const before = filePlaces(week);
    const after = filePlaces([...week, gen("d", 9), { ...gen("x", 1), week_of: "2026-12-07" }]);
    for (const id of ["a", "b", "c"]) expect(after.get(id)).toEqual(before.get(id));
    expect(after.get("d")?.n).toBe(4);
    expect(after.get("x")).toEqual({ date: "2026-12-07", n: 1 });
    // Same moment: the id decides, the same way everywhere.
    expect(filePlaces([gen("z", 1), gen("y", 1)]).get("y")?.n).toBe(1);
  });

  it("recorded clips are numbered among their own day's clips, and say so", () => {
    const places = filePlaces([gen("v", 1), { id: "r1", kind: "recording", week_of: "2026-12-02", created_at: at(5) }, { id: "r2", kind: "recording", week_of: "2026-12-02", created_at: at(6) }]);
    expect(places.get("r2")).toEqual({ date: "2026-12-02", n: 2, clip: true });
    expect(downloadBase({ clinic: "Sample", place: places.get("r2"), title: "My clip" })).toBe("sample-2026-12-02-clip-2-my-clip");
  });

  it("a version whose original is not loaded takes a number after the week's videos, never another's name", () => {
    const places = filePlaces([gen("v1", 1), gen("v2", 2), { id: "t", kind: "translation", week_of: WEEK, created_at: at(9), topic: { translationOf: "gone", language: "de" } }]);
    expect(places.get("t")).toEqual({ date: WEEK, n: 3, lang: "de" });
  });

  it("no place (a page that has only the title): the id keeps it unique, the language only when it is one", () => {
    expect(downloadBase({ title: "Bleeding gums", id: "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6a" })).toBe("dentvideo-bleeding-gums-9d1e2f3a");
    expect(downloadBase({ title: "歯ぐきの出血", id: "9d1e2f3a-4b5c", lang: "ja" })).toBe("dentvideo-9d1e2f3a-ja");
    expect(downloadBase({ title: "Bleeding gums", lang: "../x" })).toBe("dentvideo-bleeding-gums");
  });

  it("security: nothing in a name can hide its type, leave its folder or break the header", () => {
    // U+202E (right-to-left override) would show "evil‮4pm.exe" as "evilexe.mp4"; zero-width and control characters go too.
    const nasty = "../../etc/passwd‮4pm.exe​\u0000\"; x=1 \\ <b>";
    const u = unicodeSlug(nasty);
    expect(u).not.toMatch(/[‮​\u0000/\\"<>;]/);
    expect(u.startsWith(".")).toBe(false);
    const a = asciiSlug(nasty);
    expect(a).toMatch(ASCII_NAME);
    const header = attachmentHeader(`${downloadBase({ clinic: nasty, title: nasty })}.mp4`, `${downloadBaseUnicode({ clinic: nasty, title: nasty })}.mp4`);
    expect(header).toMatch(/^attachment; filename="[a-z0-9-]+\.mp4"; filename\*=UTF-8''[A-Za-z0-9%._~!-]+$/);
  });

  it("names stay short enough for every file system (255 bytes), whatever the clinic and title", () => {
    const long = "Zahnarztpraxis ".repeat(40);
    const place = { date: WEEK, n: 7, lang: "es" };
    expect(downloadBase({ clinic: long, place, title: long }).length).toBeLessThanOrEqual(100);
    const u = downloadBaseUnicode({ clinic: "歯科".repeat(80), place, title: "歯ぐきの出血".repeat(40) });
    expect(new TextEncoder().encode(`${u}.mp4`).length).toBeLessThanOrEqual(255);
    expect(u).toContain("-2026-11-30-7-");
    expect(u.endsWith("-es")).toBe(true);
  });
});
