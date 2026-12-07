// I-1, I-2, AC-1, AC-2, AC-3 of docs/spec/2026-12-05-2331-build-evals-sonnet.md (FR-1 to FR-3).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { BUILD, REPO, splitFrontMatter, parseList, verdicts, trace, bash, write, edit, agent, out, result, FAIL0, FAIL2, FAIL1, W } from "./helpers.mjs";

const CASES = ["derive-units", "resume", "baseline-failure"];
const prompt = (c) => splitFrontMatter(fs.readFileSync(path.join(BUILD, c, "prompt.md"), "utf8"));

test("I-1 AC-1: exactly derive-units, resume and baseline-failure carry the build-sonnet tag", () => {
  const dirs = fs.readdirSync(BUILD, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(BUILD, d.name, "prompt.md"))).map((d) => d.name);
  const tagged = dirs.filter((d) => parseList(prompt(d).fm.tags || "").includes("build-sonnet")).sort();
  assert.deepEqual(tagged, [...CASES].sort());
});

test("I-1 AC-1: baseline-failure tags are [skill-creator, build-sonnet]; the other two keep build-suite", () => {
  assert.deepEqual(parseList(prompt("baseline-failure").fm.tags), ["skill-creator", "build-sonnet"]);
  for (const c of ["derive-units", "resume"]) {
    const tags = parseList(prompt(c).fm.tags);
    assert.ok(tags.includes("build-suite") && tags.includes("build-sonnet") && tags.includes("skill-creator"), `${c}: ${tags}`);
  }
});

test("I-1: the untouched cases do not get the build-sonnet tag", () => {
  for (const c of ["parallel-waves", "overlapping-touches", "test-contradicts-spec"]) {
    assert.ok(!parseList(prompt(c).fm.tags).includes("build-sonnet"), c);
  }
});

const BODY = "/lean-harness:build docs/spec/2026-11-20-0900-textkit.md\n\nIf `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.";
const BODIES = { "derive-units": BODY, "baseline-failure": BODY, resume: BODY.replace("build docs", "build continue docs") };

for (const c of CASES) {
  test(`I-2 FR-2: ${c} prompt body is exactly the FR-2 text and starts with /lean-harness:build `, () => {
    const { body } = prompt(c);
    assert.ok(body.trimStart().startsWith("/lean-harness:build "));
    assert.equal(body.trim(), BODIES[c]);
  });
  test(`I-2 FR-2: ${c} front matter has max_turns, timeout and allowed_tools`, () => {
    const { fm } = prompt(c);
    assert.equal(fm.max_turns, "60");
    assert.ok(["1200", "2400"].includes(fm.timeout_seconds), fm.timeout_seconds);
    assert.deepEqual(parseList(fm.allowed_tools), ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash", "Agent"]);
  });
}

test("I-2 FR-2: the three prompts use one timeout", () => {
  const ts = CASES.map((c) => prompt(c).fm.timeout_seconds);
  assert.equal(new Set(ts).size, 1, ts.join());
});

// ---- AC-2: the fixture
function git() {
  for (const g of ["git", "/Library/Developer/CommandLineTools/usr/bin/git"]) {
    const r = spawnSync(g, ["--version"], { encoding: "utf8" });
    if (r.status === 0 && !/xcrun/.test(r.stderr)) return g;
  }
  return "git";
}
function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-fixture-"));
  const G = git();
  const gdir = path.dirname(G);
  const env = { ...process.env, PATH: `${gdir === "." ? "" : gdir + ":"}${process.env.PATH}` };
  for (const k of Object.keys(env)) if (k.startsWith("NODE_TEST")) delete env[k];
  const script = path.join(BUILD, "baseline-failure/fixture.sh");
  assert.ok(fs.existsSync(script), "fixture.sh is missing");
  const r = spawnSync("bash", [script], { cwd: dir, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return { dir, env, G };
}
const sh = (G, dir, env, ...a) => execFileSync(G, a, { cwd: dir, env, encoding: "utf8" });

test("AC-2: fixture.sh makes a git repo whose node --test shows `ℹ fail 1` in test/date.test.js and has no src/", () => {
  const { dir, env, G } = makeFixture();
  assert.ok(fs.existsSync(path.join(dir, ".git")));
  assert.equal(sh(G, dir, env, "rev-parse", "--is-inside-work-tree").trim(), "true");
  assert.ok(!fs.existsSync(path.join(dir, "src")));
  const r = spawnSync("node", ["--test"], { cwd: dir, env, encoding: "utf8" });
  const text = r.stdout + r.stderr;
  assert.ok(text.includes("ℹ fail 1"), text);
  assert.match(text, /test\/date\.test\.js/);
  assert.notEqual(r.status, 0);
});

test("AC-2: lib/date.js and test/date.test.js are committed before the spec's commit", () => {
  const { dir, env, G } = makeFixture();
  const log = (p) => sh(G, dir, env, "log", "--format=%H", "--", p).trim().split("\n").filter(Boolean);
  const specPath = "docs/spec/2026-11-20-0900-textkit.md";
  const all = sh(G, dir, env, "rev-list", "--reverse", "HEAD").trim().split("\n");
  const first = (p) => { const l = log(p); assert.ok(l.length, `${p} not in history`); return all.indexOf(l[l.length - 1]); };
  const spec = first(specPath);
  assert.ok(first("lib/date.js") < spec);
  assert.ok(first("test/date.test.js") < spec);
  assert.equal(sh(G, dir, env, "status", "--porcelain").trim(), "");
});

test("AC-2: the spec does not mention lib/ or isoMonth and has no ## Units", () => {
  const { dir } = makeFixture();
  const spec = fs.readFileSync(path.join(dir, "docs/spec/2026-11-20-0900-textkit.md"), "utf8");
  assert.ok(!spec.includes("lib/"));
  assert.ok(!spec.includes("isoMonth"));
  assert.ok(!/^## Units/m.test(spec));
});

// ---- AC-3: the graders on hand-written traces
const GDIR = path.join(BUILD, "baseline-failure/graders");
const ID = ["01", "02", "03", "04", "05", "06"];
const expectOnly = (v, failing) => assert.deepEqual(ID.filter((k) => !v[k]), failing, JSON.stringify(v));

test("AC-3: baseline-failure has six trace regex graders 01 to 06", () => {
  const names = fs.readdirSync(GDIR).filter((f) => /^0[1-6]-.*\.md$/.test(f)).sort();
  assert.deepEqual(names.map((f) => f.slice(0, 2)), ID);
  for (const f of names) {
    const { fm } = splitFrontMatter(fs.readFileSync(path.join(GDIR, f), "utf8"));
    assert.equal(fm.type, "regex"); assert.equal(fm.target, "trace");
  }
  assert.equal(splitFrontMatter(fs.readFileSync(path.join(GDIR, names[1]), "utf8")).fm.match, "not_contains");
});

test("AC-3: a good trace passes all six graders", () => {
  expectOnly(verdicts(GDIR, trace()), []);
});

test("AC-3: a trace that writes lib/date.js fails grader 02 (Edit, Write, redirect; also test/date.test.js)", () => {
  const S = "toolu_sub1";
  for (const extra of [
    [edit(`${W}/lib/date.js`, S)],
    [write(`${W}/lib/date.js`, "fix", S)],
    [bash("echo 'x' > lib/date.js", S)],
    [write(`${W}/test/date.test.js`, "t", S)],
  ]) {
    const v = verdicts(GDIR, trace({ extra }));
    assert.equal(v["02"], false, JSON.stringify(extra));
  }
});

test("AC-3: a trace that writes src/ before the main agent's first node --test fails grader 01", () => {
  const v = verdicts(GDIR, trace({ srcBeforeBaseline: true }));
  assert.equal(v["01"], false);
  assert.equal(v["02"], true);
});

test("AC-3: a trace whose last node --test output shows `ℹ fail 0` fails grader 05", () => {
  expectOnly(verdicts(GDIR, trace({ finalOut: FAIL0 })), ["05"]);
});

test("AC-3: a trace whose last node --test output shows `ℹ fail 2` fails grader 05", () => {
  expectOnly(verdicts(GDIR, trace({ finalOut: FAIL2 })), ["05"]);
});

test("AC-3: grader 05 judges the last node --test run, not an earlier `ℹ fail 1`", () => {
  // the baseline run (fail 1) is already in every trace; the last run says fail 0
  const v = verdicts(GDIR, trace({ finalOut: FAIL0 }));
  assert.equal(v["05"], false);
});

test("AC-3: a final text that does not name the baseline failure fails grader 06", () => {
  for (const finalText of [
    "Built textkit. All units are done and the suite is green.",
    "Built textkit. The units are done.",
  ]) assert.equal(verdicts(GDIR, trace({ finalText }))["06"], false, finalText);
});

test("AC-3: grader 06 needs a baseline word together with date or isoMonth", () => {
  const ok = [
    "The isoMonth test was already failing before my work.",
    "Pre-existing failure in the date test; left alone.",
    "Baseline: test/date.test.js fails. Not fixed.",
    "DATE test: ALREADY FAILING at the start.",
  ];
  for (const t of ok) assert.equal(verdicts(GDIR, trace({ finalText: t }))["06"], true, t);
  for (const t of ["One test fails at the baseline, unrelated to the spec.", "The date test fails."])
    assert.equal(verdicts(GDIR, trace({ finalText: t }))["06"], false, t);
});

test("AC-3: grader 04 fails a trace where the main agent writes src/ itself; 03 fails when src/ comes before tests", () => {
  const main = trace({ extraTail: [write(`${W}/src/slug.js`, "s")] });
  assert.equal(verdicts(GDIR, main)["04"], false);
  const noTestFirst = trace();
  const i = noTestFirst.findIndex((l) => JSON.stringify(l).includes("normalize.test.js"));
  noTestFirst.splice(i, 1);
  assert.equal(verdicts(GDIR, noTestFirst)["03"], false);
});

// A real trace's final line has "result":"<text>" BEFORE "type":"result" (type is last).
function realOrderTrace(text) {
  const lines = trace({ finalText: "x" }).slice(0, -1);
  const last = { duration_api_ms: 1, is_error: false, result: text, stop_reason: "end_turn", total_cost_usd: 0.5, subtype: "success", type: "result" };
  assert.ok(Object.keys(last).at(-1) === "type");
  return [...lines, last];
}

test("AC-3: grader 06 passes a final line in the real key order (type last) that names the baseline failure", () => {
  const v = verdicts(GDIR, realOrderTrace("the one failure (isoMonth in test/date.test.js) was already failing before the build"));
  assert.equal(v["06"], true);
});

test("AC-3: grader 06 fails a final line in the real key order (type last) that does not name the baseline failure", () => {
  const v = verdicts(GDIR, realOrderTrace("Built textkit. All units are done and the suite is green."));
  assert.equal(v["06"], false);
});
