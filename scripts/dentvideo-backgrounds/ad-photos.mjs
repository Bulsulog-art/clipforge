#!/usr/bin/env node
/**
 * Checks the library photos an ad creative (or any marketing asset: a social
 * post, a landing screenshot, a demo) is built from against the background
 * audit. Only photos the audit marked "approved" may be used; those are
 * exactly DENTAL_PHOTOS in dentvid/backgrounds/suggest.ts (KM-86 in
 * docs/KNOWN_MISTAKES.md).
 *
 *   node scripts/dentvideo-backgrounds/ad-photos.mjs clinic-01 web/public/dentvideo/backgrounds/hygiene-13.jpg
 *
 * Arguments are library ids or file names ending in one. Exit 0 when every
 * argument names an approved photo; 1, with one line per problem, otherwise;
 * 2 when no argument was given. An image that is not a library photo at all
 * (a stock still, a new render) is a problem too: it has not been audited.
 * Sample videos are judged by their own contact sheets, not by this check.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The audit's verdicts: { [id]: { verdict: "approved" | "ambiguous" | "mood" | "retired", reason } }. */
export function loadAudit(file = path.join(here, "audit-2026-12-02.json")) {
  return JSON.parse(fs.readFileSync(file, "utf8")).photos;
}

/** One line per argument that does not name an approved library photo. */
export function adPhotoProblems(names, audit = loadAudit()) {
  const problems = [];
  for (const name of names) {
    const m = /(?:^|[\\/])([a-z]+-\d{2})(?:\.jpg)?$/.exec(String(name).trim());
    if (!m) {
      problems.push(`${name}: not a library photo, so not audited`);
      continue;
    }
    const v = audit[m[1]];
    if (!v) problems.push(`${name}: ${m[1]} is not in the audited library`);
    else if (v.verdict !== "approved") problems.push(`${name}: ${m[1]} is ${v.verdict}: ${v.reason}`);
  }
  return problems;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const names = process.argv.slice(2);
  if (!names.length) {
    console.error("usage: ad-photos.mjs <library id or file> ...");
    process.exit(2);
  }
  const problems = adPhotoProblems(names);
  for (const p of problems) console.log(p);
  if (!problems.length) console.log(`ok: ${names.length} approved photo(s)`);
  process.exit(problems.length ? 1 : 0);
}
