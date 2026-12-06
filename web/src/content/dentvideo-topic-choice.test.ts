import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "./dentvideo";
import { MARKET_HARD_RULES } from "@/lib/dentvid/hard-rules";
import { AUTO_MODE_TOPICS, AVOID_MAX, IDEA_GROUPS, IDEA_TEXT, OWN_MODE_TOPICS, TOPIC_CHOICE_TEXT, TOPIC_IDEAS, ideaText, topicChoiceText } from "./dentvideo-topic-choice";
import { PENDING_TOPICS_MAX, TOPIC_MAX } from "./dentvideo-requests";
import { checkTopic } from "@/lib/dentvid/clinic-requests";

/**
 * "Who chooses the topics?" and the list of topic ideas, in all eight
 * languages. The ideas are ordinary topic requests once picked, so each one
 * must itself pass the check a typed topic passes, in every market.
 */

const keys = (o: unknown, at = ""): string[] =>
  o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, at ? `${at}.${k}` : k)) : [at];
const strings = (o: unknown): string[] => (o && typeof o === "object" ? Object.values(o as Record<string, unknown>).flatMap(strings) : [String(o)]);

describe("topic choice text", () => {
  it("has the same keys in every language, none empty", () => {
    const en = keys(TOPIC_CHOICE_TEXT.en).sort();
    for (const l of LOCALES) {
      expect(keys(TOPIC_CHOICE_TEXT[l]).sort(), l).toEqual(en);
      for (const s of strings(TOPIC_CHOICE_TEXT[l])) expect(s.trim().length, l).toBeGreaterThan(0);
    }
  });

  it("is translated: no language repeats the English sentences", () => {
    const en = strings(TOPIC_CHOICE_TEXT.en);
    for (const l of LOCALES.filter((x) => x !== "en")) {
      const same = strings(TOPIC_CHOICE_TEXT[l]).filter((s, i) => s === en[i] && s.length > 12);
      expect(same, l).toEqual([]);
    }
  });

  it("states the real limits (3 when DentVideo chooses, 5 when the clinic does, 5 phrases)", () => {
    expect([AUTO_MODE_TOPICS, OWN_MODE_TOPICS, AVOID_MAX]).toEqual([3, 5, 5]);
    // A clinic that chooses can never have more waiting than one week plans.
    expect(OWN_MODE_TOPICS).toBeLessThanOrEqual(PENDING_TOPICS_MAX);
    for (const l of LOCALES) {
      const t = TOPIC_CHOICE_TEXT[l];
      expect(t.mode.auto.hint, l).toMatch(/3|٣/);
      expect(t.mode.own.hint, l).toMatch(/5|٥/);
      expect(t.avoid.errors.tooMany, l).toMatch(/5|٥/);
    }
  });

  it("promises nothing: no guarantee or outcome words in any language", () => {
    const banned = /guarante|garanti|garantie|garantiz|gwaranc|保証|ضمان|best|#1|number one|en iyi/i;
    for (const l of LOCALES) for (const s of strings(TOPIC_CHOICE_TEXT[l])) expect(s, l).not.toMatch(banned);
  });

  it("falls back to English for an unknown language", () => {
    expect(topicChoiceText("xx")).toBe(TOPIC_CHOICE_TEXT.en);
    expect(topicChoiceText(null)).toBe(TOPIC_CHOICE_TEXT.en);
    expect(topicChoiceText("ja")).toBe(TOPIC_CHOICE_TEXT.ja);
  });
});

describe("topic ideas", () => {
  it("every idea has a unique id, a known group and a sentence in every language", () => {
    const ids = TOPIC_IDEAS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of TOPIC_IDEAS) expect(IDEA_GROUPS).toContain(i.group);
    for (const l of LOCALES) {
      expect(Object.keys(IDEA_TEXT[l]).sort(), l).toEqual([...ids].sort());
      for (const id of ids) {
        const s = IDEA_TEXT[l][id];
        expect(s.length, `${l} ${id}`).toBeGreaterThanOrEqual(3);
        expect(s.length, `${l} ${id}`).toBeLessThanOrEqual(TOPIC_MAX);
        if (l !== "en") expect(s, `${l} ${id}`).not.toBe(IDEA_TEXT.en[id]);
      }
    }
  });

  it("every idea passes the check a typed topic passes, in every market's rules", () => {
    const countries = [undefined, "US", "TR", "DE", ...Object.keys(MARKET_HARD_RULES)];
    for (const l of LOCALES) {
      for (const i of TOPIC_IDEAS) {
        for (const country of countries) {
          const c = checkTopic(IDEA_TEXT[l][i.id], country);
          expect(c, `${l} ${i.id} ${country}`).toEqual({ ok: true, text: IDEA_TEXT[l][i.id] });
        }
      }
    }
  });

  it("ideaText resolves known ids only", () => {
    expect(ideaText("cleaning-how-often", "tr")).toBe(IDEA_TEXT.tr["cleaning-how-often"]);
    expect(ideaText("cleaning-how-often", "xx")).toBe(IDEA_TEXT.en["cleaning-how-often"]);
    for (const bad of ["nope", "", "__proto__", "constructor", "toString", 7, null, undefined, {}]) expect(ideaText(bad, "en")).toBeNull();
  });
});

describe("client bundle", () => {
  it("the topic choice components import types only from the content and lib modules (the text arrives as props)", () => {
    const src = readFileSync(path.join(__dirname, "..", "components", "dentvid", "topic-choice.tsx"), "utf8");
    const imports = src.match(/^import .*$/gm) ?? [];
    for (const line of imports.filter((l) => /dentvideo-topic-choice|lib\/dentvid\/topic-prefs|content\/dentvideo/.test(l))) expect(line).toMatch(/^import type /);
    const requests = readFileSync(path.join(__dirname, "..", "components", "dentvid", "clinic-requests.tsx"), "utf8");
    expect(requests).not.toMatch(/^import (?!type ).*dentvideo-topic-choice/m);
    expect(requests).not.toMatch(/^import (?!type ).*lib\/dentvid\/topic-prefs/m);
  });
});
