import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The worker image compiles `src/` alone (Dockerfile: `COPY src ./src`, then `tsc -p .`, whose
 * include is src/**, tests too). A static import that leaves src/ type-checks here, where the whole
 * repo is on disk, and breaks the image build: on 2026-12-04 the logo invariant test imported
 * `../../test-fixtures/logo/thumb.js` and the worker deploy failed with TS2307 (production kept the
 * previous image). Files read at run time (fs, a dynamic import of a computed path) are not imports
 * and stay allowed, and so is an import right under a `@ts-expect-error` / `@ts-ignore` line (tsc
 * reports nothing for it, here or in the image: the ElevenLabs script test).
 */
const SRC = path.dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.(ts|tsx|mts|cts)$/.test(e.name) ? [p] : [];
  });
}

/**
 * Relative module specifiers tsc resolves: `from "…"`, `import "…"`, `import("…")` with a literal.
 * One under a `// @ts-expect-error` or `// @ts-ignore` line is left out: tsc reports nothing for it.
 */
export function relativeImports(code: string): string[] {
  const out: string[] = [];
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']*)\1/g;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    const lines = code.slice(0, m.index).split("\n");
    // The statement's first line, then the line above it.
    let i = lines.length - 1;
    while (i > 0 && !/^\s*(import|export|const|let|await)\b/.test(lines[i])) i--;
    if (/^\s*\/\/\s*@ts-(expect-error|ignore)\b/.test(lines[i - 1] ?? "")) continue;
    out.push(m[2]);
  }
  return out;
}

describe("the worker image's build context", () => {
  it("reads the import forms tsc follows (and nothing else)", () => {
    expect(relativeImports(`import { a } from "../x.js";\nimport "./y.js";\nconst z = await import("../../t/z.js");\nexport * from './w.js';`)).toEqual(["../x.js", "./y.js", "../../t/z.js", "./w.js"]);
    expect(relativeImports(`fs.readFileSync(path.join(dir, "../../test-fixtures/a.jpg")); import x from "zod";`)).toEqual([]);
    expect(relativeImports(`// @ts-expect-error plain .mjs\nimport { run } from "../../scripts/a.mjs";\nimport { b } from "../../t/b.js";`)).toEqual(["../../t/b.js"]);
    expect(relativeImports(`// @ts-expect-error plain .mjs\nimport {\n  run,\n} from "../../scripts/a.mjs";`)).toEqual([]);
  });

  it("no file under src/ imports anything outside src/ (the image copies src/ only)", () => {
    const self = fileURLToPath(import.meta.url);
    const outside = sources(SRC).filter((f) => f !== self).flatMap((file) =>
      relativeImports(fs.readFileSync(file, "utf8"))
        .filter((spec) => {
          const rel = path.relative(SRC, path.resolve(path.dirname(file), spec));
          return rel.startsWith("..") || path.isAbsolute(rel);
        })
        .map((spec) => `${path.relative(SRC, file)} -> ${spec}`),
    );
    expect(outside).toEqual([]);
  });
});
