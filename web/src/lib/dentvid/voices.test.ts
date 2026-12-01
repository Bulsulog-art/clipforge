import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clinicProfileSchema, LANGUAGES } from "./profile";
import { SAMPLE_LANGUAGES, VOICE_CATALOG, VOICE_SAMPLE_TEXT, allowedVoice, catalogVoice, voiceSampleUrl } from "./voices";
import { LOCALES } from "@/content/dentvideo";

const ROOT = path.resolve(__dirname, "../../../..");

/** ELEVEN_VOICES as the worker writes it: `xx: { female: "id", male: "id" }` or the SARAH/MAX constants. */
function workerVoices(): Record<string, { female: string; male: string }> {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/dental/elevenlabs.ts"), "utf8");
  const consts = Object.fromEntries([...src.matchAll(/^const (\w+) = "([A-Za-z0-9]+)";/gm)].map((m) => [m[1], m[2]]));
  const block = src.slice(src.indexOf("export const ELEVEN_VOICES"), src.indexOf("};", src.indexOf("export const ELEVEN_VOICES")));
  const val = (v: string) => (v.startsWith('"') ? v.slice(1, -1) : consts[v]);
  const out: Record<string, { female: string; male: string }> = {};
  for (const m of block.matchAll(/^\s+(\w\w): \{ female: ("[A-Za-z0-9]+"|\w+), male: ("[A-Za-z0-9]+"|\w+) \},/gm)) out[m[1]] = { female: val(m[2]), male: val(m[3]) };
  return out;
}

describe("the voice catalog", () => {
  it("is exactly the worker's voice map (what the clinic hears is what narrates its videos)", () => {
    const worker = workerVoices();
    expect(Object.keys(worker).sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
    for (const [lang, pair] of Object.entries(VOICE_CATALOG)) expect({ lang, female: pair.female.id, male: pair.male.id }).toEqual({ lang, ...worker[lang] });
  });

  it("has a female and a male sample for each of the 8 site languages, as static files (nothing generated on page load)", () => {
    expect([...SAMPLE_LANGUAGES].sort()).toEqual([...LOCALES].sort());
    for (const lang of SAMPLE_LANGUAGES) {
      for (const g of ["female", "male"] as const) {
        const url = voiceSampleUrl(lang, g)!;
        expect(url).toBe(`/dentvideo/voices/${lang}-${g}.mp3`);
        const file = path.join(ROOT, "web/public", url);
        const head = fs.readFileSync(file).subarray(0, 3);
        // An MP3: an ID3 tag or a frame sync.
        expect(head.toString("latin1") === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)).toBe(true);
        expect(fs.statSync(file).size).toBeLessThan(400_000);
      }
      expect(VOICE_SAMPLE_TEXT[lang]!.length).toBeGreaterThan(20);
    }
    // Italian and Portuguese: no native voice and no sample yet.
    expect(voiceSampleUrl("it", "female")).toBeNull();
    expect(voiceSampleUrl("pt", "male")).toBeNull();
  });

  it("the samples together stayed inside the approved 2,500 characters", () => {
    const chars = SAMPLE_LANGUAGES.reduce((n, l) => n + 2 * [...VOICE_SAMPLE_TEXT[l]!].length, 0);
    expect(chars).toBeLessThanOrEqual(2500);
  });

  it("allows only a language's own two voices", () => {
    const tr = VOICE_CATALOG.tr;
    expect(allowedVoice("tr", tr.female.id)).toBe("female");
    expect(allowedVoice("tr", tr.male.id)).toBe("male");
    expect(allowedVoice("tr", VOICE_CATALOG.de.male.id)).toBeNull();
    expect(allowedVoice("tr", "EST9Ui6982FZPSi7gCHi")).toBeNull();
    expect(allowedVoice("xx", tr.male.id)).toBeNull();
    expect(allowedVoice("tr", undefined)).toBeNull();
    expect(catalogVoice("de", "male")?.name).toBe("Helmut");
  });
});

describe("profile.narratorVoiceId", () => {
  const base = { name: "Gülüş Dental", country: "TR", language: "tr", services: ["İmplant"] };
  const CAVIT = VOICE_CATALOG.tr.male.id;
  it("keeps the language's voice when it matches the narrator", () => {
    expect(clinicProfileSchema.parse({ ...base, narratorVoice: "male", narratorVoiceId: CAVIT })).toMatchObject({ narratorVoice: "male", narratorVoiceId: CAVIT });
    expect(clinicProfileSchema.parse({ ...base, narratorVoiceId: VOICE_CATALOG.tr.female.id }).narratorVoiceId).toBe(VOICE_CATALOG.tr.female.id);
  });
  it("drops another language's voice, a narrator mismatch, and an unknown voice (the save goes on)", () => {
    expect(clinicProfileSchema.parse({ ...base, narratorVoice: "male", narratorVoiceId: VOICE_CATALOG.de.male.id })).not.toHaveProperty("narratorVoiceId");
    expect(clinicProfileSchema.parse({ ...base, narratorVoice: "female", narratorVoiceId: CAVIT })).not.toHaveProperty("narratorVoiceId");
    expect(clinicProfileSchema.parse({ ...base, narratorVoiceId: "RemovedVoice0000" })).not.toHaveProperty("narratorVoiceId");
  });
  it("refuses a malformed id", () => {
    expect(clinicProfileSchema.safeParse({ ...base, narratorVoiceId: "../../etc" }).success).toBe(false);
    expect(clinicProfileSchema.safeParse({ ...base, narratorVoiceId: 7 }).success).toBe(false);
  });
});
