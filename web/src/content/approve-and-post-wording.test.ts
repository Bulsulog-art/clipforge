import { describe, expect, it } from "vitest";
import { LANDING } from "./dentvideo";
import { APP_TEXT } from "./dentvideo-app";
import { HELP } from "./help";
import { BILLING_CONFIRM_COPY } from "./dentvideo-billing-confirm";
import { lifecycleText } from "./dentvideo-lifecycle";
import { DV_OPEN_GRAPH, DV_TWITTER } from "@/lib/dentvid/site-share";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * Two English phrasings are out (2026-12-02, before the US Meta campaign):
 * - "patient videos" on its own: a US reader can take it for patient testimonials. Say
 *   "patient-education videos".
 * - "just approve" ("You just approve."): not true, the clinic also posts from its own accounts.
 *   Say "You approve. You post."
 */
const PATIENT_VIDEOS = /(?<![-\w])patient videos\b/i;
const JUST_APPROVE = /\b(just|only) approve\b/i;

const english: [string, string][] = [
  ["landing", JSON.stringify(LANDING.en)],
  ["app", JSON.stringify(APP_TEXT.en)],
  ["help", JSON.stringify(HELP.en)],
  ["billing email", JSON.stringify(BILLING_CONFIRM_COPY.en)],
  ["lifecycle emails", JSON.stringify(lifecycleText("en"))],
  ["share card", JSON.stringify([DV_OPEN_GRAPH, DV_TWITTER])],
  ["llms.txt", llmsTxt()],
  ["llms-full.txt", llmsFullTxt()],
];

describe("English copy: patient-education videos, and the clinic approves and posts", () => {
  it.each(english)("%s: no standalone \"patient videos\", no \"just approve\"", (_name, text) => {
    expect(text).not.toMatch(PATIENT_VIDEOS);
    expect(text).not.toMatch(JUST_APPROVE);
  });

  it("the hero says both steps that are the clinic's", () => {
    expect(LANDING.en.hero.h1).toMatch(/patient-education videos/);
    // Home redesign 2026-12-10: a one-sentence H1 (as every other language's); the two steps close the lead.
    expect(LANDING.en.hero.lead).toMatch(/You approve, then post from your own accounts\.$/);
  });

  it("the patterns catch what they are meant to, and only that", () => {
    expect("A week of patient videos for your clinic").toMatch(PATIENT_VIDEOS);
    expect("You just approve.").toMatch(JUST_APPROVE);
    expect("patient-education videos").not.toMatch(PATIENT_VIDEOS);
    expect("patient education videos").not.toMatch(PATIENT_VIDEOS);
    expect("You approve. You post.").not.toMatch(JUST_APPROVE);
  });
});
