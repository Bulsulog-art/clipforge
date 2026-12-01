import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GENERATE_CREDITS,
  NARRATION_EXTRA_CREDITS,
  NARRATION_MAX_CHARS,
  SOURCE_SECONDS_PER_CREDIT,
  TRANSLATION_CREDITS,
  clipJobCredits,
  generateCredits,
} from "./credit-pricing";

/** The worker's copy charges; this one only displays. They must agree. */
const workerFile = path.resolve(__dirname, "../../../worker/src/credit-pricing.ts");
const worker = fs.readFileSync(workerFile, "utf8");
const workerConst = (name: string): string => {
  const m = worker.match(new RegExp(`export const ${name} = ([^;]+);`));
  if (!m) throw new Error(`${name} not found in worker/src/credit-pricing.ts`);
  return m[1].trim();
};

describe("credit pricing (web copy)", () => {
  it("matches the worker's numbers", () => {
    expect(workerConst("SOURCE_SECONDS_PER_CREDIT").split("*").reduce((a, b) => a * Number(b), 1)).toBe(SOURCE_SECONDS_PER_CREDIT);
    expect(Number(workerConst("GENERATE_CREDITS"))).toBe(GENERATE_CREDITS);
    expect(Number(workerConst("NARRATION_EXTRA_CREDITS"))).toBe(NARRATION_EXTRA_CREDITS);
    expect(Number(workerConst("NARRATION_MAX_CHARS"))).toBe(NARRATION_MAX_CHARS);
    expect(Number(workerConst("TRANSLATION_CREDITS"))).toBe(TRANSLATION_CREDITS);
  });

  it("charges a clips job per started 15 minutes", () => {
    expect(clipJobCredits(60)).toBe(1);
    expect(clipJobCredits(900)).toBe(1);
    expect(clipJobCredits(901)).toBe(2);
    expect(clipJobCredits(5400)).toBe(6);
    expect(clipJobCredits(Number.NaN)).toBe(1);
  });

  it("charges narration on top of the base credit", () => {
    expect(generateCredits(false)).toBe(1);
    expect(generateCredits(true)).toBe(4);
  });
});
