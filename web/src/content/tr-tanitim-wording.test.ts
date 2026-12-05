import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Turkish app, email and help text never calls the product's own videos, or
 * the rules they are checked against, "reklam" (advertising).
 *
 * For a dentist in Türkiye "reklam" is the forbidden thing: the regulation
 * allows "bilgilendirme" and "tanıtım" within limits and bans "reklam". The
 * landing says "Tanıtım değil, bilgilendirme" and "sağlık tanıtım kuralları";
 * the app, the welcome email and the help center said "sağlık reklamı
 * kuralları", as if the videos were adverts (first-customer audit, 2026-12-05).
 *
 * What is read: every Turkish string literal in the app's and the emails' copy
 * modules (web/src/content/dentvideo*.ts and the email builders in
 * web/src/lib/dentvid), and the whole Turkish help center. A literal is
 * Turkish when it sits under a property or a variable named `tr`, or in a
 * file that is Turkish only.
 *
 * "reklam" stays where the text really means advertising, listed below with
 * the reason. Not read: the public guides and comparison pages (they explain
 * the ban by its name), the free checker's own page, the legal texts and the
 * consent prompts (they are about our own ads on Google and Meta).
 */

const CONTENT = __dirname;
const LIB = path.join(CONTENT, "../lib/dentvid");

/** The checker's page is about the ban itself ("reklam yasağı kontrol aracı"). */
const NOT_READ = new Set(["dentvideo-checker.ts", "dentvideo-checker-extra.ts"]);

const files = [
  ...readdirSync(CONTENT)
    .filter((f) => /^dentvideo.*\.ts$/.test(f) && !/\.test\.ts$/.test(f) && !NOT_READ.has(f))
    .map((f) => path.join(CONTENT, f)),
  path.join(CONTENT, "help/tr.ts"),
  ...readdirSync(LIB)
    .filter((f) => /(email|notice|message)/.test(f) && /\.ts$/.test(f) && !/\.test\.ts$/.test(f))
    .map((f) => path.join(LIB, f)),
];

/** Phrases that really are about advertising. Each is removed before the check, so "reklam" next to one is still caught. */
const REAL_ADVERTISING: { text: RegExp; why: string }[] = [
  { text: /reklam yasağı/giu, why: "The name of the ban itself." },
  { text: /reklam kontrol aracı/giu, why: "The free checker's name: it tests a post against the ban." },
];

const TURKISH_ONLY = /(^|[/\\-])tr\.ts$/;

type Finding = { file: string; text: string };

/** Every Turkish string literal in a file that still says "reklam" once the real-advertising phrases are taken out. */
export function reklamFindings(file: string, source: string): Finding[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const out: Finding[] = [];
  const check = (text: string) => {
    const rest = REAL_ADVERTISING.reduce((t, a) => t.replace(a.text, ""), text);
    if (/reklam/iu.test(rest)) out.push({ file: path.basename(file), text });
  };
  const named = (n: ts.Node, name: string) =>
    ((ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n)) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === name) || false;
  const visit = (node: ts.Node, turkish: boolean) => {
    const here = turkish || named(node, "tr");
    if (here) {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) check(node.text);
      else if (ts.isTemplateExpression(node)) check([node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" "));
    }
    ts.forEachChild(node, (c) => visit(c, here));
  };
  visit(sf, TURKISH_ONLY.test(file));
  return out;
}

describe("Turkish app, email and help text: the videos and their rules are never called advertising", () => {
  it("reads the app's copy, the email builders and the Turkish help center", () => {
    const names = files.map((f) => path.basename(f));
    for (const f of ["dentvideo-app.ts", "dentvideo-lifecycle.ts", "dentvideo-lifecycle-sequence.ts", "dentvideo-country.ts", "dentvideo-requests.ts", "dentvideo-checked.ts", "tr.ts", "email.ts"]) {
      expect(names, f).toContain(f);
    }
  });

  it('no Turkish string says "reklam" for our rules, our checks or our videos', () => {
    const found = files.flatMap((f) => reklamFindings(f, readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });

  it("says “tanıtım kuralları” where the audit found “reklamı kuralları”", () => {
    const read = (f: string) => readFileSync(path.join(CONTENT, f), "utf8");
    expect(read("dentvideo-country.ts")).toContain("Senaryolar şu ülkenin sağlık tanıtım kurallarına göre denetlenir: {country}.");
    expect(read("dentvideo-lifecycle.ts")).toContain("klinik doğruluk ve sağlık tanıtım kuralları açısından");
    expect(read("dentvideo-checked.ts")).toContain('ads: "tanıtım kuralları"');
    expect(read("help/tr.ts")).toContain("ülkenizin sağlık tanıtım kuralları dahil");
  });

  it("the check itself catches the old wording, in a table and in a Turkish-only file, and keeps the ban's name", () => {
    const table = 'export const T = { en: { rules: "advertising rules" }, tr: { rules: "Senaryolar sağlık reklamı kurallarına göre denetlenir." }, pl: { rules: "zasady reklamy" } };';
    expect(reklamFindings("x.ts", table).map((f) => f.text)).toEqual(["Senaryolar sağlık reklamı kurallarına göre denetlenir."]);
    expect(reklamFindings("help/tr.ts", 'export const a = { q: "aynı klinik ve reklam kontrollerinden geçer" };')).toHaveLength(1);
    expect(reklamFindings("x.ts", "const tr = { hello: (c: string) => `Reklam kurallarına uygun, ${c}` };")).toHaveLength(1);
    expect(reklamFindings("x.ts", 'export const T = { tr: { a: "Kurallar için diş hekimi reklam yasağı rehberine bakın.", b: "Ücretsiz reklam kontrol aracımız" } };')).toEqual([]);
    // The ban's name does not excuse another "reklam" in the same sentence.
    expect(reklamFindings("x.ts", 'export const T = { tr: { a: "Reklam yasağı var; videolarımız reklam kurallarına uyar." } };')).toHaveLength(1);
  });
});
