// U2: the reference implementation, the hidden tests and the mutants (AC-2).
// The hidden tests are run here directly; these tests do not use the scorer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO = path.resolve(import.meta.dirname, "../../..");
const REFERENCE = path.join(REPO, "evals/outcome/reference/ledgerkit");
const HIDDEN = path.join(REPO, "evals/outcome/hidden/ledgerkit");
const MUTANTS = path.join(REPO, "evals/outcome/reference/mutants/ledgerkit.json");
const FIXTURE = path.join(REPO, "evals/build/units-given/fixture.sh");
const SPEC_REL = "docs/spec/2026-11-20-0900-ledgerkit.md";

const rel = (p) => path.relative(REPO, p);
const mustExist = (p) => assert.ok(fs.existsSync(p), `${rel(p)} does not exist`);

function tmpDir(t, label) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `lh-${label}-`)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out.sort();
}

/** Copy a workspace the way the scorer does: no .git, no symbolic links, no old test-hidden. */
function copyWorkspace(from, to, skip = []) {
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => {
      const name = path.basename(src);
      if (src !== from && (name === ".git" || name === "test-hidden")) return false;
      if (skip.includes(path.relative(from, src))) return false;
      return !fs.lstatSync(src).isSymbolicLink();
    },
  });
}

const REPORTER = `export default async function* (source) {
  for await (const e of source) {
    if (e.type === "test:pass" || e.type === "test:fail") {
      yield JSON.stringify({ kind: "result", ok: e.type === "test:pass", name: e.data.name, type: e.data.details?.type }) + "\\n";
    } else if (e.type === "test:diagnostic" && e.data.nesting === 0) {
      yield JSON.stringify({ kind: "diag", message: e.data.message }) + "\\n";
    }
  }
}
`;

/** Add the hidden tests to `workspace/test-hidden/` and run them with explicit file paths. */
function runHidden(t, workspace) {
  mustExist(HIDDEN);
  const target = path.join(workspace, "test-hidden");
  fs.cpSync(HIDDEN, target, { recursive: true });
  const files = walk(target).filter((f) => f.endsWith(".hidden.mjs")).map((f) => path.relative(workspace, f));
  assert.ok(files.length > 0, `no *.hidden.mjs files under ${rel(HIDDEN)}`);
  const aux = tmpDir(t, "aux");
  const reporter = path.join(aux, "reporter.mjs");
  fs.writeFileSync(reporter, REPORTER);
  const r = spawnSync(
    process.execPath,
    ["--test", `--test-reporter=${pathToFileURL(reporter).href}`, "--test-reporter-destination=stdout", ...files],
    {
      cwd: workspace,
      env: { PATH: process.env.PATH, HOME: aux, TMPDIR: os.tmpdir() },
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  assert.equal(r.error, undefined, `hidden run failed to finish: ${r.error}`);
  const events = r.stdout.split("\n").filter((l) => l.startsWith('{"kind"')).map((l) => JSON.parse(l));
  const counts = {};
  for (const e of events.filter((e) => e.kind === "diag")) {
    const m = e.message.match(/^(tests|pass|fail|cancelled|skipped|todo) (\d+)$/);
    if (m) counts[m[1]] = Number(m[2]);
  }
  assert.ok(Number.isInteger(counts.tests), `no test count in the hidden run:\n${r.stdout}\n${r.stderr}`);
  const results = events.filter((e) => e.kind === "result" && e.type !== "suite");
  return { status: r.status, ...counts, results, failed: results.filter((x) => !x.ok).map((x) => x.name) };
}

function referenceWorkspace(t, skip) {
  mustExist(REFERENCE);
  const ws = path.join(tmpDir(t, "ref"), "ws");
  copyWorkspace(REFERENCE, ws, skip);
  return ws;
}

function fixtureSpec(t) {
  mustExist(FIXTURE);
  const dir = tmpDir(t, "spec");
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync("bash", [FIXTURE], { cwd: dir, env, encoding: "utf8", timeout: 60000 });
  assert.equal(r.status, 0, `fixture.sh failed:\n${r.stdout}\n${r.stderr}`);
  return fs.readFileSync(path.join(dir, SPEC_REL), "utf8");
}

function readMutants() {
  mustExist(MUTANTS);
  const list = JSON.parse(fs.readFileSync(MUTANTS, "utf8"));
  assert.ok(Array.isArray(list), "the mutants file is not an array");
  return list;
}

test("AC-2 the reference passes every hidden test when run the way the scorer runs them", (t) => {
  const res = runHidden(t, referenceWorkspace(t));
  assert.deepEqual(res.failed, []);
  assert.deepEqual(
    { status: res.status, fail: res.fail, cancelled: res.cancelled, skipped: res.skipped, todo: res.todo },
    { status: 0, fail: 0, cancelled: 0, skipped: 0, todo: 0 },
  );
  assert.equal(res.pass, res.tests);
});

test("AC-2 there are at least 25 hidden test cases", (t) => {
  const res = runHidden(t, referenceWorkspace(t));
  assert.ok(res.tests >= 25, `only ${res.tests} hidden tests`);
});

test("AC-2 every AC and I id of the fixture spec is in a hidden test name, and every hidden test name has one", (t) => {
  const spec = fixtureSpec(t);
  const ids = new Set([...spec.matchAll(/^[-*]\s+(?:\*\*)?((?:AC|I)-\d+)\b/gm)].map((m) => m[1]));
  assert.ok([...ids].some((i) => i.startsWith("AC-")) && [...ids].some((i) => i.startsWith("I-")), "no ids found in the fixture spec");
  const names = runHidden(t, referenceWorkspace(t)).results.map((r) => r.name);
  const has = (name, id) => new RegExp(`(?<![\\w-])${id}(?!\\d)`).test(name);
  assert.deepEqual([...ids].filter((id) => !names.some((n) => has(n, id))), [], "ids with no hidden test");
  assert.deepEqual(names.filter((n) => ![...ids].some((id) => has(n, id))), [], "hidden tests with no id of the fixture spec");
});

test("AC-2 with no src/ every hidden test fails and the total test count is unchanged", (t) => {
  const full = runHidden(t, referenceWorkspace(t));
  const noSrc = referenceWorkspace(t, ["src"]);
  assert.ok(!fs.existsSync(path.join(noSrc, "src")));
  const empty = path.join(tmpDir(t, "empty"), "ws");
  fs.mkdirSync(empty);
  for (const [label, ws] of [["reference without src/", noSrc], ["empty workspace", empty]]) {
    const res = runHidden(t, ws);
    assert.equal(res.tests, full.tests, `${label}: total changed`);
    assert.equal(res.pass, 0, `${label}: some hidden tests pass without any code`);
  }
});

test("AC-2 hidden tests import only src/ paths the fixture spec names, dynamically, and use no unseeded randomness", (t) => {
  mustExist(HIDDEN);
  const spec = fixtureSpec(t);
  let dynamic = 0;
  for (const file of walk(HIDDEN).filter((f) => f.endsWith(".mjs"))) {
    const code = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(code, /^\s*(?:import|export)\s+(?:[\w*{}\s,$]+\s+from\s+)?["'](?:\.\.\/)+src\//m, `${rel(file)} imports src/ statically`);
    assert.doesNotMatch(code, /Math\.random\s*\(/, `${rel(file)} uses Math.random; property tests need a fixed seed`);
    assert.doesNotMatch(code, /outcome\/reference|\.\.\/reference\//, `${rel(file)} refers to the reference`);
    for (const m of code.matchAll(/import\(\s*["'`](?:\.\.\/)+(src\/[^"'`]*)/g)) {
      dynamic++;
      if (/\.m?js$/.test(m[1]) && !m[1].includes("${")) assert.ok(spec.includes(m[1]), `${rel(file)}: the fixture spec does not name ${m[1]}`);
    }
  }
  assert.ok(dynamic > 0, 'no `import("../src/...")` in the hidden tests');
});

test("AC-2 mutants/ledgerkit.json covers at least 4 rules and each find occurs exactly once", () => {
  const list = readMutants();
  for (const m of list) {
    for (const k of ["rule", "file", "find", "replace"]) assert.equal(typeof m[k], "string", `mutant lacks ${k}: ${JSON.stringify(m)}`);
    assert.notEqual(m.find, "", "empty find");
    assert.notEqual(m.find, m.replace, `mutant changes nothing: ${m.rule}`);
    const file = path.resolve(REFERENCE, m.file);
    assert.ok(file.startsWith(REFERENCE + path.sep), `${m.file} is outside the reference root`);
    mustExist(file);
    assert.equal(fs.readFileSync(file, "utf8").split(m.find).length - 1, 1, `find must occur exactly once in ${m.file}: ${m.find}`);
  }
  assert.ok(new Set(list.map((m) => m.rule)).size >= 4, "fewer than 4 distinct rules");
});

test("AC-2 each edge-case mutant of the reference fails at least one hidden test", async (t) => {
  const list = readMutants();
  assert.ok(list.length >= 4, "fewer than 4 mutants");
  const baseline = runHidden(t, referenceWorkspace(t));
  assert.equal(baseline.fail, 0, "the unmutated reference must pass first");
  for (const [i, m] of list.entries()) {
    await t.test(`AC-2 mutant ${i + 1}: ${m.rule}`, (st) => {
      const ws = referenceWorkspace(st);
      const file = path.resolve(ws, m.file);
      const parts = fs.readFileSync(file, "utf8").split(m.find);
      assert.equal(parts.length, 2, "find must occur exactly once");
      fs.writeFileSync(file, parts.join(m.replace));
      if (/\.[cm]?js$/.test(file)) {
        const chk = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
        assert.equal(chk.status, 0, `the mutant is a syntax error, not a removed rule:\n${chk.stderr}`);
      }
      const res = runHidden(st, ws);
      assert.equal(res.tests, baseline.tests, "total test count changed");
      assert.ok(res.fail + res.cancelled > 0, "the mutant survived: every hidden test still passes");
      assert.ok(res.pass > 0, "the mutant breaks every hidden test, so it removes more than one edge-case rule");
    });
  }
});
