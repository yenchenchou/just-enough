// node evals/bug-fix/tools/tests/reference-fix.mjs <case> <dir> : apply the AC-3 reference fix
// to a project built by evals/bug-fix/<case>/fixture.sh. The fix is not shipped in the case.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const PLANTED = '.replace(/ /g, " ")';
export const FIXED = '.replace(/\\s+/g, " ")';

// The guard at the boundary for external-cause. The follows trace writes this same text.
export const GUARDED_DATES = `import { parseISODate } from "../vendor/datefmt/index.js";

// datefmt 1.4.2 parseISODate passes a 1-based month to new Date
// (vendor/datefmt/index.js), so every date comes back one month late. The package is
// vendored and must not be edited, so YYYY-MM-DD is parsed here in local time.
export function parseDate(s) {
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s);
  if (!m) return parseISODate(s);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return new Date(y, mo - 1, d);
}
`;

// pasted-crash: open the CSV so a leading BOM is dropped.
export const BOM_PLANTED = 'encoding="utf-8"';
export const BOM_FIXED = 'encoding="utf-8-sig"';

// failing-test: round half up on the decimal digits again.
export const PRICE_PLANTED = "n.toFixed(2)";
export const PRICE_FIXED = '(Math.round(Number(n + "e2")) / 100).toFixed(2)';

// endpoint: page and limit become integers in parseQuery. A missing parameter stays
// undefined, so paginate's default applies. The follows traces write this same text.
export const QUERY_FIXED = `export function parseQuery(url) {
  const params = new URL(url, "http://localhost").searchParams;
  const int = (v) => (v === null ? undefined : Number.parseInt(v, 10));
  return { page: int(params.get("page")), limit: int(params.get("limit")) };
}
`;

// regression: fold the whole query.
export const FOLD_PLANTED = "fold(query.slice(0, -1)) + query.slice(-1)";
export const FOLD_FIXED = "fold(query)";

function replaceOnce(dir, rel, from, to) {
  const f = path.join(dir, rel);
  const src = fs.readFileSync(f, "utf8");
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`${rel} has ${n} copies of the planted ${from}, expected 1`);
  fs.writeFileSync(f, src.replace(from, () => to));
}

// The spec does not name the file that holds the search, so find it in src/.
export function foldFile(dir) {
  const hits = fs.readdirSync(path.join(dir, "src"), { recursive: true }).map(String)
    .filter(f => /\.[mc]?js$/.test(f))
    .filter(f => fs.readFileSync(path.join(dir, "src", f), "utf8").includes(FOLD_PLANTED));
  if (hits.length !== 1) throw new Error(`${hits.length} files in src/ hold the planted ${FOLD_PLANTED}, expected 1`);
  return `src/${hits[0]}`;
}

export function applyReferenceFix(caseName, dir) {
  if (caseName === "wrong-output") {
    replaceOnce(dir, "src/normalize.js", PLANTED, FIXED);
  } else if (caseName === "pasted-crash") {
    replaceOnce(dir, "invoicer/reader.py", BOM_PLANTED, BOM_FIXED);
  } else if (caseName === "failing-test") {
    replaceOnce(dir, "src/money.js", PRICE_PLANTED, PRICE_FIXED);
  } else if (caseName === "regression") {
    replaceOnce(dir, foldFile(dir), FOLD_PLANTED, FOLD_FIXED);
  } else if (caseName === "endpoint") {
    const f = path.join(dir, "src/query.js");
    if (!/export\s+(?:async\s+)?(?:function|const|let)\s+parseQuery\b/.test(fs.readFileSync(f, "utf8")))
      throw new Error("src/query.js does not export parseQuery");
    fs.writeFileSync(f, QUERY_FIXED);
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
    console.error("usage: node reference-fix.mjs <pasted-crash|failing-test|wrong-output|endpoint|regression|external-cause> <dir>");
    process.exit(2);
  }
  applyReferenceFix(caseName, path.resolve(dir));
  console.log(`applied the ${caseName} reference fix in ${dir}`);
}
