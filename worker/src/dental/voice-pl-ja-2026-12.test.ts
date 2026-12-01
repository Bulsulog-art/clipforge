import { describe, expect, it, vi } from "vitest";
import { voiceSlipExcess, voiceSlips } from "./narrate.js";
import { smootherVoice } from "./week.js";
import { gradeScript, sentences } from "./rubric.js";
import { splitSentences } from "./claims.js";
import { EXAMPLES } from "./examples.js";
import { addressFor } from "./locale.js";

const PL = { language: "pl", address: "formal" as const };
const JA = { language: "ja", address: "formal" as const };

// Narrations from the live eval of 2026-12-01 (pl, ja; judge claude-opus-5-5).
const PL_PANSTWO =
  "Korona z przodu, a chcą Państwo jaśniejszego uśmiechu? To warto przemyśleć wcześniej. Własny ząb może się rozjaśnić, ale korona i wypełnienie zwykle zostają w swoim kolorze. Dlatego najpierw patrzę, co Państwo mają w ustach. Jeśli dopiero planują Państwo koronę, proszę zapytać o wybielanie, zanim wybierzemy jej kolor. Państwa uśmiech jest dla nas ważny.";
const JA_NDESU =
  "次の予約を渡されて、まだ終わらないのかなと思いますよね。歯の中には、根の管という細い通り道があるんです。一回目はまず、そこにいる細菌や汚れを取って、薬で消毒します。消毒を重ねて、落ち着いてから薬を詰めるんです。だから数回に分けて、丁寧に進めているんです。";
const JA_BRACKETS =
  "外す時間が長いと、その力が止まって、歯が戻ろうとすることがあります。自由診療（保険適用外）で、痛みや歯ぐきの炎症が出ることもあるので、歯科医師とよく相談してくださいね。";
const JA_CONSULT =
  "個人差があるので、気になるときは歯科医師に相談してくださいね。ただ、強いしみが続くときは、早めに歯科医師に相談してくださいね。";

describe("KM-63: Polish formal address in every sentence", () => {
  it("flags \"Państwo\" said more than twice, in any case form", () => {
    expect(voiceSlips(PL_PANSTWO, PL)).toHaveLength(1);
    expect(voiceSlips(PL_PANSTWO, PL)[0]).toMatch(/4 times/);
    expect(voiceSlipExcess(PL_PANSTWO, PL)).toBe(2);
  });
  it("lets twice through, and never touches the informal form or other languages", () => {
    expect(voiceSlips("Widzą Państwo krew na nitce. Najczęściej to dziąsła. Proszę się nie bać, Państwa dziąsła się uspokoją.", PL)).toEqual([]);
    expect(voiceSlips(PL_PANSTWO, { language: "pl", address: "informal" })).toEqual([]);
    expect(voiceSlips(PL_PANSTWO, { language: "de", address: "formal" })).toEqual([]);
  });
  it("is told to the writers: at most once, not every line", () => {
    expect(addressFor("pl", "formal")).toMatch(/at most once/);
    expect(addressFor("pl", "formal")).not.toMatch(/every line/);
  });
});

describe("KM-64: Japanese monotonous endings and the dentist sending viewers to a dentist", () => {
  it("flags 「〜んです」 ending more than two sentences", () => {
    expect(voiceSlips(JA_NDESU, JA)).toHaveLength(1);
    expect(voiceSlips(JA_NDESU, JA)[0]).toMatch(/3 sentences/);
  });
  it("flags 「歯科医師に相談」 said twice", () => {
    expect(voiceSlips(JA_CONSULT, JA)[0]).toMatch(/2 times/);
  });
  it("passes varied endings", () => {
    expect(voiceSlips("ドキッとしますよね。出血は炎症のサインのことがあるんです。やさしくみがきましょう。続くときは、早めに診てもらってください。", JA)).toEqual([]);
  });
});

describe("KM-65: brackets read aloud", () => {
  it("flags a bracketed label in any language", () => {
    expect(voiceSlips(JA_BRACKETS, JA).some((s) => /brackets/.test(s))).toBe(true);
    expect(voiceSlips("Aligners (clear trays) need cleaning.", { language: "en", address: "informal" })).toHaveLength(1);
  });
});

describe("smootherVoice: one more narrator pass, never a worse narration", () => {
  it("does nothing when there is no slip", async () => {
    const rewrite = vi.fn();
    expect(await smootherVoice("Zakłuło i przeszło? To zwykle nadwrażliwość.", rewrite, PL)).toBe("Zakłuło i przeszło? To zwykle nadwrażliwość.");
    expect(rewrite).not.toHaveBeenCalled();
  });
  it("keeps the rewrite when it slips less, and tells the narrator what to fix", async () => {
    const better = "Korona z przodu, a chcą Państwo jaśniejszego uśmiechu? Własny ząb może się rozjaśnić, korona zwykle nie. Najpierw sprawdzę, co jest w ustach.";
    const rewrite = vi.fn().mockResolvedValue(better);
    expect(await smootherVoice(PL_PANSTWO, rewrite, PL)).toBe(better);
    expect(rewrite.mock.calls[0][0]).toMatch(/^narration: "Państwo" is said 4 times/);
  });
  it("keeps the original when the rewrite is no better, is empty, or fails", async () => {
    expect(await smootherVoice(PL_PANSTWO, vi.fn().mockResolvedValue(PL_PANSTWO + " Państwo."), PL)).toBe(PL_PANSTWO);
    expect(await smootherVoice(PL_PANSTWO, vi.fn().mockResolvedValue("  "), PL)).toBe(PL_PANSTWO);
    expect(await smootherVoice(PL_PANSTWO, vi.fn().mockRejectedValue(new Error("429")), PL)).toBe(PL_PANSTWO);
  });
});

describe("KM-66: a Japanese narration read as one sentence", () => {
  it("splits after 。？！ without a space, as Japanese is written", () => {
    expect(sentences(JA_NDESU)).toHaveLength(5);
    expect(splitSentences(JA_NDESU)).toHaveLength(5);
    // Latin text still needs the space: "20.5" and "Dr. X" stay whole.
    expect(sentences("Etwa 20.5 Stunden. Fragen Sie Dr. Weber.")).toHaveLength(3);
  });
  it("so a Japanese narration no longer always 'opens slowly'", () => {
    const e = EXAMPLES.find((x) => x.id === "ja-rinse-once")!;
    const g = gradeScript({ language: "ja", country: "JP", address: "formal", topic: { title: e.title, hook: e.hook }, scenes: e.scenes, narration: e.narration });
    expect(g.findings.map((f) => f.code)).not.toContain("hook_slow_open");
  });
});

describe("the reference narrations trip none of the voice slips", () => {
  it("every example, in every language", () => {
    for (const e of EXAMPLES) expect(voiceSlips(e.narration, { language: e.language, address: e.address }), e.id).toEqual([]);
  });
});
