import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clinicProfileSchema, LANGUAGES } from "./profile";
import {
  AMERICAS_SPANISH,
  SAMPLE_LANGUAGES,
  VOICE_CATALOG,
  VOICE_CATALOG_ES_AMERICAS,
  VOICE_SAMPLE_TEXT,
  VOICE_SAMPLE_TEXT_ES_AMERICAS,
  allowedVoice,
  americasSpanish,
  catalogVoice,
  voiceSampleText,
  voiceSampleUrl,
} from "./voices";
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

/** ELEVEN_VOICES_ES_AMERICAS as the worker writes it: `{ female: "id", male: "id" }` on one line. */
function workerAmericasVoices(): { female: string; male: string } {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/dental/elevenlabs.ts"), "utf8");
  const m = src.match(/export const ELEVEN_VOICES_ES_AMERICAS[^=]*= \{ female: "([A-Za-z0-9]+)", male: "([A-Za-z0-9]+)" \};/);
  if (!m) throw new Error("ELEVEN_VOICES_ES_AMERICAS not found in the worker");
  return { female: m[1], male: m[2] };
}

/** AMERICAS_SPANISH as the worker writes it (dental/locale.ts): the country codes inside its Set. */
function workerAmericasCountries(): string[] {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/dental/locale.ts"), "utf8");
  const start = src.indexOf("export const AMERICAS_SPANISH");
  const block = src.slice(start, src.indexOf("]);", start));
  return [...block.matchAll(/"([A-Z]{2})"/g)].map((m) => m[1]);
}

describe("the voice catalog", () => {
  it("is exactly the worker's voice map (what the clinic hears is what narrates its videos)", () => {
    const worker = workerVoices();
    expect(Object.keys(worker).sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
    for (const [lang, pair] of Object.entries(VOICE_CATALOG)) expect({ lang, female: pair.female.id, male: pair.male.id }).toEqual({ lang, ...worker[lang] });
  });

  it("Spanish in the Americas: exactly the worker's Latin American pair and country list (KM-87)", () => {
    expect({ female: VOICE_CATALOG_ES_AMERICAS.female.id, male: VOICE_CATALOG_ES_AMERICAS.male.id }).toEqual(workerAmericasVoices());
    const countries = workerAmericasCountries();
    expect(countries.length).toBeGreaterThan(15);
    expect([...AMERICAS_SPANISH].sort()).toEqual([...countries].sort());
    // Their own voices, never one of the language map's.
    const mapped = Object.values(VOICE_CATALOG).flatMap((p) => [p.female.id, p.male.id]);
    for (const v of Object.values(VOICE_CATALOG_ES_AMERICAS)) expect(mapped).not.toContain(v.id);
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

  it("the samples together stayed inside the approved 2,500 characters; the two Latin American ones inside their 400", () => {
    const chars = SAMPLE_LANGUAGES.reduce((n, l) => n + 2 * [...VOICE_SAMPLE_TEXT[l]!].length, 0);
    expect(chars).toBeLessThanOrEqual(2500);
    expect(2 * [...VOICE_SAMPLE_TEXT_ES_AMERICAS].length).toBeLessThanOrEqual(400);
  });

  it("a Spanish clinic in the Americas hears the Latin American samples; Spain and the rest hear the Castilian ones", () => {
    for (const c of ["US", "us", " MX ", "CO", "AR", "PR", "CA"]) {
      expect(americasSpanish("es", c), c).toBe(true);
      for (const g of ["female", "male"] as const) {
        const url = voiceSampleUrl("es", g, c)!;
        expect(url).toBe(`/dentvideo/voices/es-americas-${g}.mp3`);
        const file = path.join(ROOT, "web/public", url);
        const head = fs.readFileSync(file).subarray(0, 3);
        expect(head.toString("latin1") === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)).toBe(true);
        expect(fs.statSync(file).size).toBeLessThan(400_000);
        expect(catalogVoice("es", g, c)).toEqual(VOICE_CATALOG_ES_AMERICAS[g]);
      }
      expect(voiceSampleText("es", c)).toBe(VOICE_SAMPLE_TEXT_ES_AMERICAS);
    }
    for (const c of ["ES", "DE", "", null, undefined]) {
      expect(voiceSampleUrl("es", "female", c)).toBe("/dentvideo/voices/es-female.mp3");
      expect(catalogVoice("es", "male", c)?.name).toBe("Emilio");
    }
    // Only Spanish has a regional pair: an English US clinic hears Sarah and Max.
    expect(voiceSampleUrl("en", "female", "US")).toBe("/dentvideo/voices/en-female.mp3");
    expect(catalogVoice("en", "male", "US")?.name).toBe("Max");
    expect(voiceSampleUrl("it", "female", "US")).toBeNull();
    // The sentence has nothing only Spain says (variantRule): no vosotros forms, no Spain-only words.
    expect(VOICE_SAMPLE_TEXT_ES_AMERICAS).not.toMatch(/\b(vosotros|vosotras|os|vuestr\w*|\w+áis|\w+éis|gafas|móvil|zumo|coche|coger)\b/i);
  });

  it("allows a Spanish clinic only the pair its country is offered", () => {
    const LATAM = VOICE_CATALOG_ES_AMERICAS;
    const SPAIN = VOICE_CATALOG.es;
    expect(allowedVoice("es", LATAM.female.id, "MX")).toBe("female");
    expect(allowedVoice("es", LATAM.male.id, "US")).toBe("male");
    // Castilian on a clinic in the Americas, Latin American on a clinic in Spain: not offered, dropped.
    expect(allowedVoice("es", SPAIN.female.id, "MX")).toBeNull();
    expect(allowedVoice("es", LATAM.female.id, "ES")).toBeNull();
    expect(allowedVoice("es", LATAM.male.id)).toBeNull();
    expect(allowedVoice("es", SPAIN.male.id, "ES")).toBe("male");
    // Another language never takes them.
    expect(allowedVoice("en", LATAM.female.id, "US")).toBeNull();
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
  it("a Spanish clinic in the Americas keeps a Latin American voice and drops a Castilian one; Spain the reverse (KM-87)", () => {
    const us = { name: "Sonrisa Dental", country: "US", language: "es", services: ["Limpieza"] };
    const NINOSKA = VOICE_CATALOG_ES_AMERICAS.female.id;
    const ENRIQUE = VOICE_CATALOG_ES_AMERICAS.male.id;
    expect(clinicProfileSchema.parse({ ...us, narratorVoice: "female", narratorVoiceId: NINOSKA }).narratorVoiceId).toBe(NINOSKA);
    expect(clinicProfileSchema.parse({ ...us, country: "MX", narratorVoice: "male", narratorVoiceId: ENRIQUE }).narratorVoiceId).toBe(ENRIQUE);
    // The id the old cards stored (Lydia) is not offered to a US clinic: dropped, the narrator stays.
    const old = clinicProfileSchema.parse({ ...us, narratorVoice: "female", narratorVoiceId: VOICE_CATALOG.es.female.id });
    expect(old).not.toHaveProperty("narratorVoiceId");
    expect(old.narratorVoice).toBe("female");
    expect(clinicProfileSchema.parse({ ...us, country: "ES", narratorVoice: "female", narratorVoiceId: NINOSKA })).not.toHaveProperty("narratorVoiceId");
    expect(clinicProfileSchema.parse({ ...us, country: "ES", narratorVoice: "male", narratorVoiceId: VOICE_CATALOG.es.male.id }).narratorVoiceId).toBe(VOICE_CATALOG.es.male.id);
  });

  it("refuses a malformed id", () => {
    expect(clinicProfileSchema.safeParse({ ...base, narratorVoiceId: "../../etc" }).success).toBe(false);
    expect(clinicProfileSchema.safeParse({ ...base, narratorVoiceId: 7 }).success).toBe(false);
  });
});
