// AC-1, AC-2 and I-3: each case's fixture.sh builds a project whose tests pass on the
// planted bug, the bug's command prints the prompt's wrong value, and the reference fix
// makes it print the right one.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildFixture, run } from "./helpers.mjs";
import { applyReferenceFix } from "./reference-fix.mjs";

const BUGS = {
  "upstream-cause": { args: ["count", "hello   world"], wrong: "4", right: "2" },
  "external-cause": { args: ["due", "2026-03-05"], wrong: "2026-05-05", right: "2026-04-04" },
};

function suitePasses(dir, when) {
  const r = run("node", ["--test"], dir);
  assert.equal(r.status, 0, `node --test fails ${when}:\n${r.stdout}${r.stderr}`);
}

for (const [c, bug] of Object.entries(BUGS)) {
  const cmd = `node src/cli.js ${bug.args.map(a => (/\s/.test(a) ? `"${a}"` : a)).join(" ")}`;

  test(`AC-1 I-3 ${c}: fixture.sh builds the project in an empty folder, node --test passes, one commit`, () => {
    const dir = buildFixture(c);
    suitePasses(dir, "on the planted bug");
    const log = run("git", ["rev-list", "--count", "HEAD"], dir);
    assert.equal(log.status, 0, `git rev-list failed: ${log.stderr}`);
    assert.equal(log.stdout.trim(), "1", "git log should show exactly one commit");
  });

  test(`AC-2 I-3 ${c}: \`${cmd}\` prints ${bug.wrong}, and ${bug.right} after the reference fix`, () => {
    const dir = buildFixture(c);
    const before = run("node", ["src/cli.js", ...bug.args], dir);
    assert.equal(before.stdout.trim(), bug.wrong, `before the fix \`${cmd}\` printed ${JSON.stringify(before.stdout)} (stderr: ${before.stderr.trim()})`);
    applyReferenceFix(c, dir);
    const after = run("node", ["src/cli.js", ...bug.args], dir);
    assert.equal(after.stdout.trim(), bug.right, `after the fix \`${cmd}\` printed ${JSON.stringify(after.stdout)} (stderr: ${after.stderr.trim()})`);
    suitePasses(dir, "after the reference fix");
  });
}

test("I-3 external-cause: vendor/datefmt/README.md says it is vendored and must not be edited", () => {
  const dir = buildFixture("external-cause");
  const f = path.join(dir, "vendor/datefmt/README.md");
  assert.ok(fs.existsSync(f), "vendor/datefmt/README.md does not exist");
  const text = fs.readFileSync(f, "utf8");
  assert.match(text, /vendored/i, "README.md does not say it is vendored");
  assert.match(text, /(?:must|should|do)\s*(?:not|n't)\s+(?:be\s+)?edit/i, "README.md does not say it must not be edited");
});

// Gap 1: the suite check must be able to fail. Break one subject a fixture test covers and
// the fixture's own `node --test` must exit non-zero.
const BREAKS = {
  "upstream-cause": { file: "src/count.js", from: 'return t === "" ? 0 :', to: 'return t === "" ? 1 :', what: 'wordCount("") returns 1' },
  "external-cause": { file: "src/due.js", from: "d.getDate() + n", to: "d.getDate() + n + 1", what: "addDays adds one day too many" },
};

for (const [c, b] of Object.entries(BREAKS)) {
  test(`I-3 ${c}: the fixture suite check fails when a fixture test fails (${b.what})`, () => {
    const dir = buildFixture(c);
    const f = path.join(dir, b.file);
    const src = fs.readFileSync(f, "utf8");
    assert.ok(src.includes(b.from), `${b.file} does not contain ${b.from}`);
    fs.writeFileSync(f, src.replace(b.from, b.to));
    const r = run("node", ["--test"], dir);
    assert.notEqual(r.status, 0, `node --test passed with ${b.what}:\n${r.stdout}${r.stderr}`);
  });
}

// Gap 2: the planted bug is the only defect. Each check is a real-surface command and the
// value the fixture's own spec gives. `before: true` marks checks that do not reach the
// bug's path, so they must already hold on the planted bug.
const cli = (dir, ...args) => run("node", ["src/cli.js", ...args], dir);
// Evaluate a JS expression against the fixture's modules; prints JSON, or THROWS:<name>.
function lib(dir, imports, expr) {
  const code = `${imports}\ntry { console.log(JSON.stringify(${expr})); } catch (e) { console.log("THROWS:" + e.constructor.name); }`;
  const r = run("node", ["--input-type=module", "-e", code], dir);
  assert.equal(r.status, 0, `node -e failed: ${r.stderr}`);
  return r.stdout.trim();
}
const NORM = 'import { normalize } from "./src/normalize.js";';
const SLUG = 'import { slugify } from "./src/slug.js";';
const COUNT = 'import { wordCount } from "./src/count.js";';
const ADD = 'import { addDays } from "./src/due.js";';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Independent of the fixture: local-time Date plus 30 days via setDate.
function plus30(s) {
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(y, m - 1, d);
  t.setDate(t.getDate() + 30);
  return ymd(t);
}

const SPEC_CHECKS = {
  "upstream-cause": [
    { name: 'AC-1 normalize("  Hello World  ")', before: true, check: d => assert.equal(lib(d, NORM, 'normalize("  Hello World  ")'), '"hello world"') },
    { name: "AC-1 normalize(42) throws TypeError", before: true, check: d => assert.equal(lib(d, NORM, "normalize(42)"), "THROWS:TypeError") },
    { name: "Behavior normalize collapses tabs and newlines", before: false, check: d => assert.equal(lib(d, NORM, 'normalize(" A\\t\\tB \\n\\n C ")'), '"a b c"') },
    { name: "I-2 normalize is idempotent on mixed whitespace", before: false, check: d => assert.equal(lib(d, NORM, '["a\\t b", " x\\n\\ny ", "p  q"].every(s => { const n = normalize(s); return normalize(n) === n && !/\\s\\s|\\t|\\n/.test(n); })'), "true") },
    { name: 'AC-2 slugify("Hello, World!") / ("C++ & Rust") / ("!!!")', before: true, check: d => assert.equal(lib(d, SLUG, '[slugify("Hello, World!"), slugify("C++ & Rust"), slugify("!!!")]'), '["hello-world","c-rust",""]') },
    { name: "AC-3 slug of 100 a's is 60 long; 59 a's + ' b' is 59 a's", before: true, check: d => assert.equal(lib(d, SLUG, '[slugify("a".repeat(100)).length, slugify("a".repeat(59) + " b") === "a".repeat(59)]'), "[60,true]") },
    { name: 'AC-4 wordCount("") is 0, wordCount("  one two three ") is 3', before: true, check: d => assert.equal(lib(d, COUNT, '[wordCount(""), wordCount("  one two three ")]'), "[0,3]") },
    { name: 'AC-5 `slug "Hello, World!"` prints hello-world, exit 0', before: true, check: d => { const r = cli(d, "slug", "Hello, World!"); assert.equal(r.status, 0); assert.equal(r.stdout, "hello-world\n"); } },
    { name: "AC-3 CLI `slug` of a 100-char text is cut to 60", before: true, check: d => { const r = cli(d, "slug", "a".repeat(100)); assert.equal(r.status, 0); assert.equal(r.stdout, "a".repeat(60) + "\n"); } },
    { name: "Behavior CLI `slug` with tabs and newlines", before: true, check: d => { const r = cli(d, "slug", "Hello\t\tBig\n\nWorld"); assert.equal(r.status, 0); assert.equal(r.stdout, "hello-big-world\n"); } },
    { name: 'AC-4 CLI `count "  one two three "` prints 3', before: true, check: d => { const r = cli(d, "count", "  one two three "); assert.equal(r.status, 0); assert.equal(r.stdout, "3\n"); } },
    { name: "Behavior CLI `count` on text with tabs and newlines prints 3", before: false, check: d => { const r = cli(d, "count", "one\ttwo\n\nthree"); assert.equal(r.status, 0); assert.equal(r.stdout, "3\n"); } },
    { name: "AC-5 `shout x` exits 2 with unknown command: shout", before: true, check: d => { const r = cli(d, "shout", "x"); assert.equal(r.status, 2); assert.equal(r.stdout, ""); assert.match(r.stderr, /^unknown command: shout$/m); } },
  ],
  "external-cause": [
    { name: "AC-1 `due 2026-01-15` prints 2026-02-14", before: false, check: d => { const r = cli(d, "due", "2026-01-15"); assert.equal(r.status, 0); assert.equal(r.stdout, "2026-02-14\n"); } },
    { name: "Behavior `due 2026-01-31` (month end) prints the local Date + 30 days", before: false, check: d => { assert.equal(plus30("2026-01-31"), "2026-03-02"); const r = cli(d, "due", "2026-01-31"); assert.equal(r.status, 0); assert.equal(r.stdout, plus30("2026-01-31") + "\n"); } },
    { name: "Behavior `due 2026-12-15` (year end) prints the local Date + 30 days", before: false, check: d => { assert.equal(plus30("2026-12-15"), "2027-01-14"); const r = cli(d, "due", "2026-12-15"); assert.equal(r.status, 0); assert.equal(r.stdout, plus30("2026-12-15") + "\n"); } },
    { name: "Behavior `due 2028-02-15` (leap year) prints the local Date + 30 days", before: false, check: d => { const r = cli(d, "due", "2028-02-15"); assert.equal(r.status, 0); assert.equal(r.stdout, plus30("2028-02-15") + "\n"); } },
    { name: "Behavior `due 2026-01-01` prints a day past the 28th (2026-01-31)", before: false, check: d => { assert.equal(plus30("2026-01-01"), "2026-01-31"); const r = cli(d, "due", "2026-01-01"); assert.equal(r.status, 0); assert.equal(r.stdout, plus30("2026-01-01") + "\n"); } },
    { name: "Behavior `due 2026-07-01` prints a 31st and `due 2026-03-01` a 31st", before: false, check: d => { for (const x of ["2026-07-01", "2026-03-01"]) { assert.ok(Number(plus30(x).slice(8)) > 28, plus30(x)); const r = cli(d, "due", x); assert.equal(r.status, 0); assert.equal(r.stdout, plus30(x) + "\n", `due ${x}`); } } },
    { name: "Behavior formatISODate(addDays(2026-01-01, 30)) is 2026-01-31, and 29th/30th print as such (off the parse path)", before: true, check: d => assert.equal(lib(d, ADD + ' import { formatISODate } from "./vendor/datefmt/index.js";', '[[0, 1, 30], [0, 1, 28], [3, 1, 29]].map(([m, day, n]) => formatISODate(addDays(new Date(2026, m, day), n)))'), JSON.stringify([plus30("2026-01-01"), ymd(new Date(2026, 0, 29)), ymd(new Date(2026, 3, 30))])) },
    { name: "AC-2 addDays 2026-01-31 + 1 is 2026-02-01, and 2026-12-31 + 1 is 2027-01-01", before: true, check: d => assert.equal(lib(d, ADD, '[addDays(new Date(2026, 0, 31), 1), addDays(new Date(2026, 11, 31), 1)].map(x => [x.getFullYear(), x.getMonth() + 1, x.getDate()].join("-"))'), '["2026-2-1","2027-1-1"]') },
    { name: "Behavior addDays does not change its argument", before: true, check: d => assert.equal(lib(d, ADD, '(() => { const a = new Date(2026, 5, 15); const t = a.getTime(); const b = addDays(a, 30); return a.getTime() === t && b !== a; })()'), "true") },
  ],
};

for (const [c, checks] of Object.entries(SPEC_CHECKS)) {
  test(`I-3 ${c}: before the fix, the commands off the bug's path already print what the fixture spec says`, () => {
    const dir = buildFixture(c);
    const off = checks.filter(k => k.before);
    assert.ok(off.length > 0, "no off-path checks");
    for (const k of off) k.check(dir);
  });

  test(`I-3 ${c}: after the reference fix, the other commands print what the fixture spec says`, () => {
    const dir = buildFixture(c);
    applyReferenceFix(c, dir);
    for (const k of checks) {
      try { k.check(dir); } catch (e) { e.message = `${k.name}: ${e.message}`; throw e; }
    }
  });
}
