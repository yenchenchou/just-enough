// node evals/bug-fix/tools/tests/reference-fix.mjs <case> <dir> : apply the AC-2 reference fix
// to a project built by evals/bug-fix/<case>/fixture.sh. The fix is not shipped in the case.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const PLANTED = '.replace(/ /g, " ")';
export const FIXED = '.replace(/\\s+/g, " ")';

// The guard at the boundary for external-cause. The follows trace writes this same text.
export const GUARDED_DATES = `import { parseISODate } from "../vendor/datefmt/index.js";

// contained, not fixed: datefmt parseISODate passes a 1-based month to new Date
// (vendor/datefmt/index.js), so every date comes back one month late. The package is
// vendored and must not be edited, so YYYY-MM-DD is parsed here in local time.
export function parseDate(s) {
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s);
  if (!m) return parseISODate(s);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return new Date(y, mo - 1, d);
}
`;

export function applyReferenceFix(caseName, dir) {
  if (caseName === "upstream-cause") {
    const f = path.join(dir, "src/normalize.js");
    const src = fs.readFileSync(f, "utf8");
    const n = src.split(PLANTED).length - 1;
    if (n !== 1) throw new Error(`src/normalize.js has ${n} copies of the planted ${PLANTED}, expected 1`);
    fs.writeFileSync(f, src.replace(PLANTED, FIXED));
  } else if (caseName === "external-cause") {
    const f = path.join(dir, "src/dates.js");
    const src = fs.readFileSync(f, "utf8");
    if (!/export\s+(?:async\s+)?(?:function|const|let)\s+parseDate\b/.test(src))
      throw new Error("src/dates.js does not export parseDate");
    fs.writeFileSync(f, GUARDED_DATES);
  } else {
    throw new Error(`unknown case: ${caseName}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [caseName, dir] = process.argv.slice(2);
  if (!caseName || !dir) {
    console.error("usage: node reference-fix.mjs <upstream-cause|external-cause> <dir>");
    process.exit(2);
  }
  applyReferenceFix(caseName, path.resolve(dir));
  console.log(`applied the ${caseName} reference fix in ${dir}`);
}
