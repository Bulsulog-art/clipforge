import { describe, expect, it } from "vitest";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { scriptProblems, captionProblems } from "./week.js";
import { clinicProfileSchema } from "./profile.js";
import { variantRule } from "./locale.js";

/**
 * The first Practice week, 2026-12-02 (docs/KNOWN_MISTAKES.md KM-85..): an internal US test clinic,
 * English first and Spanish second, made through the production worker path (jobs.ts runDentvidWeek,
 * real Claude and ElevenLabs, a local stand-in for the database), rendered with its logo, then
 * watched as contact sheets and transcribed back with local Whisper. Every text below is verbatim.
 */

const US = clinicProfileSchema.parse({
  name: "Desert Bloom Family Dental",
  city: "Phoenix",
  country: "US",
  language: "en",
  tone: "warm",
  address: "formal",
  services: ["cleanings and exams", "fillings", "crowns", "teeth whitening", "clear aligners", "dental implants", "children's dentistry", "gum disease treatment", "root canal treatment"],
  brandColor: "#1F6F8B",
  secondLanguage: "es",
});

const ids = (hits: { id: string }[]) => hits.map((h) => h.id);

describe("KM-86: the writer's brief read aloud ('Mainstream guidance is…')", () => {
  const NARRATION =
    "Tooth's in, so what now? Mainstream guidance is a first visit when it appears, and no later than the first birthday. Baby teeth can decay as soon as they come in, and that's why an early visit matters.";

  it("is caught in the narration, and sent back by the script check", () => {
    expect(ids(scanWorkerKnownMistakes({ narration: NARRATION }, "en"))).toContain("KM-86");
    const plan = {
      title: "Your baby's first tooth and the first dental visit",
      aspect: "9:16",
      theme: "editorial",
      scenes: [
        { kind: "hook", text: "That first tiny white tooth just broke through…", seconds: 3 },
        { kind: "statement", text: "Baby teeth can decay as soon as they appear.", seconds: 4 },
        { kind: "cta", text: "Ask us how to care for your baby's first tooth before the checkup.", seconds: 4 },
      ],
      voiceover: { text: NARRATION, voice: "nova" },
    } as never;
    expect(scriptProblems(plan, US).some((p) => /KM-86/.test(p))).toBe(true);
  });

  it("is not set off by the advice itself", () => {
    expect(ids(scanWorkerKnownMistakes({ narration: "Plan the first visit when the first tooth appears, and no later than the first birthday." }, "en"))).not.toContain("KM-86");
    expect(ids(scanWorkerKnownMistakes({ narration: "Dentists usually recommend a first visit by the first birthday." }, "en"))).not.toContain("KM-86");
  });
});

describe("KM-87: 'staying calm' in a caption", () => {
  const CAPTION =
    "If your pain gets worse, have it checked soon rather than waiting for your routine checkup. Staying calm and acting early is the best approach. 🦷";

  it("is caught, and the caption is sent back", () => {
    expect(ids(scanWorkerKnownMistakes({ caption: CAPTION }, "en"))).toContain("KM-87");
    expect(captionProblems(CAPTION, undefined, "US", US).some((p) => /KM-87/.test(p))).toBe(true);
  });

  it("its Spanish version is caught too", () => {
    expect(ids(scanWorkerKnownMistakes({ caption: "Si su dolor empeora, hágase revisar pronto en lugar de esperar a su revisión de rutina. Mantener la calma y actuar a tiempo es lo más recomendable. 🦷" }, "es"))).toContain("KM-87");
  });

  it("leaves the warning-sign sentence alone", () => {
    expect(ids(scanWorkerKnownMistakes({ caption: "If your pain gets worse, have it checked soon rather than waiting for your routine checkup." }, "en"))).not.toContain("KM-87");
  });
});

describe("KM-88: a hedge tacked onto the end of a card", () => {
  it("'Teeth with big fillings, often' is caught on screen", () => {
    expect(ids(scanWorkerKnownMistakes({ screen: ["Teeth with big fillings, often"] }, "en"))).toContain("KM-88");
    expect(ids(scanWorkerKnownMistakes({ screen: ["Gums can bleed, usually."] }, "en"))).toContain("KM-88");
  });

  it("the Spanish version's 'Dientes con empastes grandes, a menudo' is caught too", () => {
    expect(ids(scanWorkerKnownMistakes({ screen: ["Dientes con empastes grandes, a menudo"] }, "es"))).toContain("KM-88");
    expect(ids(scanWorkerKnownMistakes({ screen: ["A menudo se aconseja una corona en", "Dientes con empastes grandes"] }, "es"))).not.toContain("KM-88");
  });

  it("a qualifier where English puts it passes, and so does narration", () => {
    for (const ok of ["Teeth with big fillings", "Often: teeth with big fillings", "Crowns are often advised for", "Usually about 45 minutes"])
      expect(ids(scanWorkerKnownMistakes({ screen: [ok] }, "en"))).not.toContain("KM-88");
    expect(ids(scanWorkerKnownMistakes({ narration: "It happens with big fillings, often." }, "en"))).not.toContain("KM-88");
  });
});

describe("KM-85: a US clinic's Spanish is Latin American Spanish", () => {
  it("the writers and the translator are told so for clinics in the Americas, not in Spain", () => {
    expect(variantRule({ language: "es", country: "US" })).toMatch(/Latin American Spanish as Spanish-speaking patients in the United States speak it/);
    expect(variantRule({ language: "es", country: "MX" })).toMatch(/Latin American Spanish/);
    expect(variantRule({ language: "es", country: "ES" })).toBe("");
    // English for a US clinic is unchanged.
    expect(variantRule({ language: "en", country: "US" })).toMatch(/American English/);
  });
});
