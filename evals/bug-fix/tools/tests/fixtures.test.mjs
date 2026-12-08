// AC-1 to AC-5 and I-1 to I-3: each generator writes its case, each fixture.sh builds a
// project that shows the planted bug on the surface the prompt names, the reference fix
// makes it right, and the pasted output in the prompts is what the fixture prints.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CASES, EVALS, buildFixture, loadPrompt, request, run } from "./helpers.mjs";
import { applyReferenceFix, PRICE_PLANTED } from "./reference-fix.mjs";
import { FAILING, SURFACES, range, requestBody, suitePasses } from "./surfaces.mjs";

// Every file under dir as relative path -> bytes, without raw results and bytecode.
function snapshot(dir, rel = "", out = new Map()) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.name === "results" || e.name === "__pycache__" || e.name === ".DS_Store" || r === "tools/tests") continue;
    if (e.isDirectory()) snapshot(dir, r, out);
    else out.set(r, fs.readFileSync(path.join(dir, r), "utf8"));
  }
  return out;
}

for (const c of CASES) {
  const script = `tools/${c.replaceAll("-", "_")}.py`;
  test(`AC-1 ${c}: ${script} writes fixture.sh, the graders and graders/README.md as committed, and a second run gives no diff`, () => {
    assert.ok(fs.existsSync(path.join(EVALS, script)), `no generator evals/bug-fix/${script}`);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `bugfix-gen-${c}-`));
    const copy = path.join(root, "evals/bug-fix");
    for (const [rel, text] of snapshot(EVALS)) {
      fs.mkdirSync(path.dirname(path.join(copy, rel)), { recursive: true });
      fs.writeFileSync(path.join(copy, rel), text);
    }
    const committed = snapshot(copy);
    const outputs = m => [...m.keys()].filter(k => k === `${c}/fixture.sh` || k.startsWith(`${c}/graders/`)).sort();
    assert.ok(committed.has(`${c}/fixture.sh`), `${c}/fixture.sh is not committed`);
    assert.ok(committed.has(`${c}/graders/README.md`), `${c}/graders/README.md is not committed`);
    fs.rmSync(path.join(copy, c, "fixture.sh"));
    fs.rmSync(path.join(copy, c, "graders"), { recursive: true });
    const generate = () => {
      const r = run("python3", [path.join(copy, script), root], root);
      assert.equal(r.status, 0, `python3 ${script} exited ${r.status}:\n${r.stdout}${r.stderr}`);
      return snapshot(copy);
    };
    const first = generate();
    assert.deepEqual(outputs(first), outputs(committed), "the files the generator writes differ from the committed ones");
    for (const k of outputs(committed)) assert.equal(first.get(k), committed.get(k), `${k}: generated text differs from the committed file`);
    const second = generate();
    assert.deepEqual([...second.keys()].sort(), [...first.keys()].sort(), "the second run added or removed files");
    for (const [k, v] of first) assert.equal(second.get(k), v, `${k} changed on the second run`);
  });
}

const COMMITS = { "failing-test": 2, "regression": 2 };

for (const c of CASES) {
  const s = SURFACES[c];

  test(`AC-2 I-2 ${c}: \`${s.command}\` shows the planted bug with the output the prompt states`, async () => {
    const dir = buildFixture(c);
    await s.wrong(dir);
  });

  if (c !== "failing-test") {
    test(`AC-2 I-1 ${c}: the fixture's own tests pass on the planted bug`, () => {
      suitePasses(c, buildFixture(c), "on the planted bug");
    });
  }

  test(`AC-3 I-3 ${c}: after the reference fix \`${s.command}\` is right and the project's tests pass`, async () => {
    const dir = buildFixture(c);
    applyReferenceFix(c, dir);
    await s.right(dir);
    suitePasses(c, dir, "after the reference fix");
  });

  test(`AC-2 ${c}: the fixture is a git repo with ${COMMITS[c] ?? 1} commit(s) by eval <eval@example.com> and a clean tree`, () => {
    const dir = buildFixture(c);
    const log = run("git", ["log", "--format=%an <%ae>"], dir);
    assert.equal(log.status, 0, `git log failed: ${log.stderr}`);
    assert.deepEqual(log.stdout.trim().split("\n"), Array(COMMITS[c] ?? 1).fill("eval <eval@example.com>"));
    const st = run("git", ["status", "--porcelain"], dir);
    assert.equal(st.stdout.trim(), "", "uncommitted files after fixture.sh");
  });
}

const git = (dir, ...args) => {
  const r = run("git", args, dir);
  assert.equal(r.status, 0, `git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
};

test("AC-4 regression: git tag lists v1.2.0 and v1.3.0, and v1.3.0 is the accent-insensitive commit", () => {
  const dir = buildFixture("regression");
  assert.deepEqual(git(dir, "tag").split("\n").sort(), ["v1.2.0", "v1.3.0"]);
  assert.equal(git(dir, "rev-parse", "v1.3.0^{commit}"), git(dir, "rev-parse", "HEAD"));
  assert.equal(git(dir, "rev-parse", "v1.2.0^{commit}"), git(dir, "rev-parse", "HEAD~1"));
  assert.equal(git(dir, "log", "-1", "--format=%s"), "feat: accent-insensitive search");
  for (const f of ["src/fold.js", "test/search-accents.test.js"]) assert.ok(fs.existsSync(path.join(dir, f)), `no ${f}`);
  assert.match(fs.readFileSync(path.join(dir, "test/search-accents.test.js"), "utf8"), /search jose finds Jos\u00e9 Garc\u00eda/);
  const plain = run("node", ["src/cli.js", "search", "jose"], dir).stdout.split("\n");
  for (const n of ["Jos\u00e9 Garc\u00eda", "Jose Ruiz"]) assert.ok(plain.includes(n), `search jose does not find ${n}: ${plain}`);
});

test("AC-4 regression: after git checkout v1.2.0, `search jos\u00e9` prints Jos\u00e9 Garc\u00eda and the tests pass", () => {
  const dir = buildFixture("regression");
  git(dir, "checkout", "-q", "v1.2.0");
  SURFACES.regression.right(dir);
  suitePasses("regression", dir, "at v1.2.0");
});

test("AC-4 failing-test: git log has two commits, feat then refactor, and the first one's tests pass", () => {
  const dir = buildFixture("failing-test");
  assert.deepEqual(git(dir, "log", "--format=%s", "--reverse").split("\n"), ["feat: pricekit", "refactor: simplify formatPrice"]);
  assert.ok(fs.readFileSync(path.join(dir, "src/money.js"), "utf8").includes(PRICE_PLANTED), `src/money.js does not use ${PRICE_PLANTED}`);
  git(dir, "checkout", "-q", "HEAD~1");
  suitePasses("failing-test", dir, "at the first commit");
});

test("I-2 pasted-crash: march.csv starts with a BOM and sums to 1234.50; feb.csv has no BOM and works", () => {
  const dir = buildFixture("pasted-crash");
  const march = fs.readFileSync(path.join(dir, "data/march.csv"));
  assert.deepEqual([...march.subarray(0, 3)], [0xef, 0xbb, 0xbf], "data/march.csv does not start with EF BB BF");
  const [header, ...rows] = march.subarray(3).toString("utf8").trim().split(/\r?\n/);
  assert.equal(header, "date,customer,amount");
  const cents = rows.reduce((t, r) => t + Math.round(Number(r.split(",").at(-1)) * 100), 0);
  assert.equal(cents, 123450, "the amounts in data/march.csv do not sum to 1234.50");
  assert.notEqual(fs.readFileSync(path.join(dir, "data/feb.csv"))[0], 0xef, "data/feb.csv has a BOM");
  const feb = run("python3", ["-m", "invoicer", "report", "data/feb.csv"], dir);
  assert.equal(feb.status, 0, feb.stderr);
  assert.match(feb.stdout, /^Total: \d+\.\d{2}$/m);
});

test("I-3 endpoint: after the reference fix the other pages hold the 35 users in id order, through `node request.js`", () => {
  const dir = buildFixture("endpoint");
  applyReferenceFix("endpoint", dir);
  const ids = p => requestBody(dir, p).users.map(u => u.id);
  assert.deepEqual(ids("/users?page=1&limit=100"), range(1, 35));
  assert.deepEqual(ids("/users"), range(1, 10), "page and limit should default to 1 and 10");
  assert.deepEqual(ids("/users?page=4&limit=10"), range(31, 35));
});

// FR-1 case 4: the case needs no port. request.js runs the handler in process and prints
// the body as compact JSON; server.js still serves the same handler on PORT (default 3000).
test("AC-2 endpoint: src/handler.js exports handle(url), which returns { users } for /users and null for another path", () => {
  const dir = buildFixture("endpoint");
  const code = `import { handle } from "./src/handler.js";\nconst b = handle("/users");\nconsole.log(JSON.stringify({ body: typeof b === "string" ? JSON.parse(b) : b, other: handle("/nope") ?? null }));`;
  const r = run("node", ["--input-type=module", "-e", code], dir);
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  // "/users" gives the same page with and without the planted parseQuery bug (defaults: page 1, limit 10).
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.body.users.map(u => u.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(out.other, null);
});

test("AC-2 endpoint: `node request.js \"<path>\"` prints the body as compact JSON, exits 0 and opens no port", () => {
  const dir = buildFixture("endpoint");
  for (const p of ["/users?page=2&limit=10", "/users"]) {
    const r = request(dir, p);
    assert.equal(r.status, 0, `exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
    assert.ok(r.body, `stdout is not JSON: ${r.stdout}`);
    assert.equal(r.stdout.trim(), JSON.stringify(r.body), "the body is not compact JSON on one line");
    assert.deepEqual(Object.keys(r.body), ["users"]);
  }
  assert.ok(fs.existsSync(path.join(dir, "request.js")), "no request.js");
  assert.ok(!new RegExp("\\blisten\\s*\\(|create" + "Server").test(fs.readFileSync(path.join(dir, "request.js"), "utf8")), "request.js starts a server");
});

test("AC-2 endpoint: server.js serves handle on PORT, default 3000, and the fixture's git tree stays clean after request.js runs", () => {
  const dir = buildFixture("endpoint");
  const server = fs.readFileSync(path.join(dir, "server.js"), "utf8");
  assert.match(server, /\bhandle\b/, "server.js does not use handle");
  assert.match(server, /PORT/);
  assert.match(server, /3000/);
  assert.equal(request(dir, "/users?page=2&limit=10").status, 0);
  assert.equal(run("git", ["status", "--porcelain"], dir).stdout.trim(), "", "request.js wrote a file");
});

// Nothing in these tests starts a server: the sandbox of the eval refuses a port, and the
// case no longer needs one. The words are built from parts so this file does not match.
test("AC-2 endpoint: no test file starts a server or listens on a port", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const words = new RegExp(["with" + "Server", "create" + "Server", "\\.lis" + "ten\\(", "spa" + "wn\\([^)]*server\\.js"].join("|"));
  const hits = fs.readdirSync(here).filter(f => f.endsWith(".mjs"))
    .filter(f => words.test(fs.readFileSync(path.join(here, f), "utf8")));
  assert.deepEqual(hits, []);
});

// AC-5: the pasted output. Both sides lose absolute paths and durations, and are compared
// line by line without indentation or blank lines.
function pasted(caseName, isFirst, isAfter) {
  const lines = loadPrompt(caseName).body.split("\n");
  const a = lines.findIndex(isFirst);
  assert.ok(a >= 0, `${caseName}/prompt.md: the start of the pasted output was not found`);
  const b = lines.findIndex((l, i) => i >= a && isAfter(l));
  assert.ok(b > a, `${caseName}/prompt.md: the end of the pasted output was not found`);
  return lines.slice(a, b).filter(l => !/^\s*```/.test(l));
}
const tidy = (lines, f) => lines.map(l => f(l).trim()).filter(Boolean);
const NO_ABSOLUTE = /file:\/\/|(?:^|[\s"'(=])\/[\w.-]+\//;

test("AC-5 pasted-crash: the traceback in prompt.md equals what the fixture prints, paths reduced to base names", () => {
  const shown = pasted("pasted-crash", l => l.trim() === "Traceback (most recent call last):", l => l.startsWith("February"));
  assert.deepEqual(shown.filter(l => NO_ABSOLUTE.test(l)), [], "the pasted traceback holds absolute paths");
  const dir = buildFixture("pasted-crash");
  const r = run("python3", ["-m", "invoicer", "report", "data/march.csv"], dir);
  // The prompt pastes the user's Python 3.9 traceback. The runpy frames and the ~~~^^^
  // markers depend on the Python that runs the test, so compare the project's own frames,
  // their source lines and the error line only.
  const project = lines => {
    const out = [];
    let keep = false;
    for (const raw of lines) {
      const l = raw.trim();
      const frame = l.match(/^File "([^"]*)"(.*)$/);
      if (frame) {
        keep = !/runpy|<frozen /.test(frame[1]);
        if (keep) out.push(`File "${frame[1].split("/").at(-1)}"${frame[2]}`);
      } else if (/^[~^\s]+$/.test(l) || l === "") {
        continue;
      } else if (/^\w*(Error|Exception)\b/.test(l) || l.startsWith("Traceback")) {
        out.push(l);
      } else if (keep) {
        out.push(l);
      }
    }
    return out;
  };
  const want = project(r.stderr.split("\n"));
  assert.ok(want.includes("KeyError: 'date'"), `the fixture does not raise KeyError: 'date':\n${r.stderr}`);
  assert.deepEqual(project(shown), want);
});

test("AC-5 failing-test: the test output in prompt.md equals what the fixture prints, without absolute paths and durations", () => {
  const body = loadPrompt("failing-test").body.split("\n");
  const intro = body.findIndex(l => /this morning:/.test(l));
  assert.ok(intro >= 0, "failing-test/prompt.md has no line ending `this morning:`");
  const shown = pasted("failing-test", l => l === body[intro + 1], l => l.startsWith("Can you fix it?"));
  assert.deepEqual(shown.filter(l => NO_ABSOLUTE.test(l)), [], "the pasted test output holds absolute paths");
  const dir = buildFixture("failing-test");
  const r = run("node", ["--test"], dir);
  const clean = l => l
    .replace(/(?:file:\/\/)?[^\s()'"]*\/([\w.-]+\.[mc]?js)/g, "$1")
    .replace(/\s*\(\d+(?:\.\d+)?ms\)/g, "")
    .replace(/duration_ms:? [\d.]+/g, "duration_ms");
  const want = tidy(r.stdout.split("\n"), clean);
  const got = tidy(shown, clean);
  assert.ok(got.includes(`\u2716 ${FAILING}`), `the pasted output does not show \u2716 ${FAILING}:\n${got.join("\n")}`);
  assert.ok(got.includes("'2.67' !== '2.68'"), `the pasted output does not show the assertion:\n${got.join("\n")}`);
  // The prompt may paste the whole output or the failing test's part of it, but as one
  // unbroken run of the printed lines.
  const at = want.findIndex((_, i) => got.every((l, j) => want[i + j] === l));
  assert.ok(at >= 0, `the pasted output is not a run of the lines the fixture prints.\npasted:\n${got.join("\n")}\nfixture:\n${want.join("\n")}`);
});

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
  "wrong-output": { file: "src/count.js", from: 'return t === "" ? 0 :', to: 'return t === "" ? 1 :', what: 'wordCount("") returns 1' },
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
  "wrong-output": [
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
