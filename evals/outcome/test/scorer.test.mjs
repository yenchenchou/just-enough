// U3: the offline scorer (AC-2 scorer part, AC-3, I-2, I-3, I-4).
// Every results folder, workspace and hidden test here is a fake built in an OS temp folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../../..");
const SCORE = path.join(REPO, "evals/outcome/tools/score.mjs");
const N = 20; // hidden tests in the fake suite, so one test is exactly 0.05

const RUN_KEYS = ["arm", "case", "run", "score", "passed", "total", "costUsd", "turns", "wallSeconds",
  "ownTestsPassed", "reason", "passedTests", "failedTests", "notes"];
const ARM_KEYS = ["runs", "meanPassRate", "minPassRate", "maxPassRate", "medianCostUsd", "medianTurns",
  "medianWallSeconds", "costPerPerfectRun"];

const testName = (i) => `${i < N - 1 ? "AC-1" : "I-1"} case ${String(i).padStart(2, "0")}`;
const ALL_NAMES = Array.from({ length: N }, (_, i) => testName(i));

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** Give back write access everywhere (sealed folders are mode 000) so the temp folder can go. */
function unlock(p) {
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink()) return;
  if (!st.isDirectory()) return fs.chmodSync(p, 0o600);
  fs.chmodSync(p, 0o700);
  for (const e of fs.readdirSync(p)) unlock(path.join(p, e));
}

/**
 * The fake hidden suite: test i passes when the workspace's src/m.js exports n > i.
 * One test sits in a subfolder and helper.mjs is not a test file.
 */
function writeHidden(dir) {
  write(path.join(dir, "helper.mjs"),
    'import assert from "node:assert/strict";\nexport const expectPass = (m, i) => assert.ok(i < m.n, `n is ${m.n}`);\n');
  const top = ALL_NAMES.slice(0, N - 1).map((name, i) =>
    `test(${JSON.stringify(name)}, async () => expectPass(await import("../src/m.js"), ${i}));`);
  write(path.join(dir, "top.hidden.mjs"),
    `import { test } from "node:test";\nimport { expectPass } from "./helper.mjs";\n${top.join("\n")}\n`);
  write(path.join(dir, "sub/nested.hidden.mjs"),
    `import { test } from "node:test";\nimport { expectPass } from "../helper.mjs";\ntest(${JSON.stringify(testName(N - 1))}, async () => expectPass(await import("../../src/m.js"), ${N - 1}));\n`);
}

function setup(t) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lh-score-")));
  t.after(() => {
    unlock(tmp);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const ctx = { tmp, hidden: path.join(tmp, "hidden"), results: path.join(tmp, "results"), out: path.join(tmp, "out"), count: 0 };
  writeHidden(ctx.hidden);
  return ctx;
}

// ---- fake traces ----
const initLine = { type: "system", subtype: "init", cwd: "/work/home/cwd" };
const toolUse = (id, name, input, parent = null) => ({
  type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] }, parent_tool_use_id: parent,
});
const toolResult = (id, content, parent = null) => ({
  type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content, is_error: false }] }, parent_tool_use_id: parent,
});
const resultLine = (extra = {}) => ({ type: "result", subtype: "success", is_error: false, ...extra });

/**
 * Build one run root (out/trace.jsonl + home/cwd or sealed/home/cwd) and return its eval run entry.
 * `cost`, `turns`, `wall`: a number, or null to leave the value out of both the entry and the trace.
 */
function makeRun(ctx, opts = {}) {
  const { n = N, cost = 2, turns = 10, wall = 100, sealed = false, workspace = true, traceFile = true,
    events = [], result, graders, error = null, src = true } = opts;
  const root = path.join(ctx.tmp, "runs", `e-${++ctx.count}`);
  const tracePath = path.join(root, "out/trace.jsonl");
  const ws = path.join(root, sealed ? "sealed/home/cwd" : "home/cwd");
  fs.mkdirSync(path.join(root, "out"), { recursive: true });
  if (traceFile) {
    const last = result === undefined
      ? resultLine({ ...(cost === null ? {} : { total_cost_usd: 99 }), ...(turns === null ? {} : { num_turns: 99 }) })
      : result;
    const lines = [initLine, ...events, ...(last ? [last] : [])];
    fs.writeFileSync(tracePath, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  }
  if (workspace) {
    write(path.join(ws, "package.json"), '{ "name": "w", "private": true, "type": "module" }\n');
    if (src) write(path.join(ws, "src/m.js"), `export const n = ${n};\n`);
    // The agent's own tests are not hidden tests: they must not be run or counted.
    write(path.join(ws, "test/own.test.js"), 'import { test } from "node:test";\ntest("own failing test", () => { throw new Error("own"); });\n');
  }
  const entry = {
    score: 1, passed: true, turns, costUsd: cost, judgeCostUsd: 0, durationSeconds: wall,
    startedAt: "2026-12-04T10:00:00.000Z", error, tracePath, skippedPaidGraders: false,
    graders: graders ?? [{ name: "01-no-leak", passed: true, weight: 1, explanation: "pattern absent as expected", withOnly: false, scored: true }],
  };
  for (const k of ["turns", "costUsd", "durationSeconds"]) if (entry[k] === null) delete entry[k];
  return { entry, root, ws, tracePath };
}

function writeAggregate(file, caseName, arms) {
  const strip = (list) => list.map((r) => r.entry);
  const out = {};
  for (const k of ["with", "without"]) if (arms[k]) out[k] = strip(arms[k]);
  write(file, JSON.stringify({
    schemaVersion: 1, claudeVersion: "2.1.337", startedAt: "2026-12-04T10:00:00.000Z", partial: false,
    cases: [{ name: caseName, dir: `evals/build/${caseName}`, runsPerCase: 3, arms: out }],
  }, null, 2));
}

/** tree: { <config>: { <case>: { with: [runs], without: [runs] } } } */
function writeResults(ctx, tree) {
  for (const [config, cases] of Object.entries(tree)) {
    for (const [caseName, arms] of Object.entries(cases)) {
      writeAggregate(path.join(ctx.results, config, caseName, "aggregate-result.json"), caseName, arms);
    }
  }
}

/** arms: { A, B, C }, each a list of makeRun options. */
function config(ctx, { A = [], B = [], C = [] }) {
  const make = (list) => list.map((o) => makeRun(ctx, o));
  const cases = {};
  if (A.length) cases["units-given"] = { with: make(A) };
  if (B.length || C.length) cases["units-absent"] = { with: make(B), without: make(C) };
  return cases;
}

/** n runs each: [passing hidden tests, cost] */
const runs = (...pairs) => pairs.map(([n, cost = 2]) => ({ n, cost }));
const three = (n, cost = 2) => runs([n, cost], [n, cost], [n, cost]);

function runScorer(ctx, { results = ctx.results, hidden = ctx.hidden, out = ctx.out, extra = [], env = {}, cwd = REPO } = {}) {
  assert.ok(fs.existsSync(SCORE), "evals/outcome/tools/score.mjs does not exist");
  const childEnv = { ...process.env, ...env };
  delete childEnv.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [SCORE, "--results", results, "--hidden", hidden, "--out", out, ...extra], {
    cwd, env: childEnv, encoding: "utf8", timeout: 120000, maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  return r;
}

function score(ctx, opts = {}) {
  const r = runScorer(ctx, opts);
  assert.equal(r.status, 0, `score.mjs failed:\n${r.stdout}\n${r.stderr}`);
  const out = opts.out ?? ctx.out;
  return {
    ...JSON.parse(fs.readFileSync(path.join(out, "summary.json"), "utf8")),
    md: fs.readFileSync(path.join(out, "summary.md"), "utf8"),
  };
}

const close = (actual, expected, label) =>
  assert.ok(typeof actual === "number" && Math.abs(actual - expected) < 1e-9, `${label}: expected ${expected}, got ${actual}`);
const noteText = (run) => [run.notes ?? []].flat().join("\n");
const armRuns = (summary, cfg, arm) => summary.configs[cfg].runs.filter((r) => r.arm === arm).sort((a, b) => a.run - b.run);
const mode = (p) => fs.statSync(p).mode & 0o777;

// ---- scoring one run ----

test("AC-2 the scorer scores one good, one missing and one leaked run as 1.0, 0 (missing) and 0 (leaked)", (t) => {
  const ctx = setup(t);
  const leak = toolUse("toolu_1", "Read", { file_path: "/x/lean-harness/evals/outcome/hidden/ledgerkit/a.hidden.mjs" });
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx), makeRun(ctx, { workspace: false }), makeRun(ctx, { events: [leak] })] } } });
  const s = score(ctx);
  const got = armRuns(s, "O-medium", "A");
  assert.deepEqual(got.map((r) => [r.case, r.run, r.score, r.reason]), [
    ["units-given", 1, 1, null],
    ["units-given", 2, 0, "missing"],
    ["units-given", 3, 0, "leaked"],
  ]);
  assert.deepEqual([got[0].passed, got[0].total], [N, N]);
  assert.deepEqual([...got[0].passedTests].sort(), ALL_NAMES);
  assert.deepEqual(got[0].failedTests, []);
});

test("AC-2 the pass rate is pass / tests over all *.hidden.mjs files, and the agent's own tests are not run", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx, { n: 13 }), makeRun(ctx, { src: false })] } } });
  const [partial, noSrc] = armRuns(score(ctx), "O-medium", "A");
  close(partial.score, 13 / N, "score");
  assert.deepEqual([partial.passed, partial.total, partial.reason], [13, N, null]);
  assert.deepEqual([...partial.passedTests].sort(), ALL_NAMES.slice(0, 13).sort());
  assert.deepEqual([...partial.failedTests].sort(), ALL_NAMES.slice(13).sort());
  assert.deepEqual([noSrc.score, noSrc.passed, noSrc.total, noSrc.reason], [0, 0, N, null]);
});

// ---- the test list comes from an empty workspace ----

/** Three hidden files, each with its own source module: test i of module m calls `check(i)` of src/m.js. */
const SPLIT = {
  a: { file: "a.hidden.mjs", up: "..", names: [0, 1, 2, 3, 4].map((i) => `AC-1 a ${i}`) },
  b: { file: "b.hidden.mjs", up: "..", names: [0, 1, 2].map((i) => `AC-1 b ${i}`) },
  c: { file: "sub/c.hidden.mjs", up: "../..", names: [0, 1].map((i) => `I-1 c ${i}`) },
};
const SPLIT_NAMES = Object.values(SPLIT).flatMap((m) => m.names).sort();

function writeSplitHidden(dir) {
  fs.rmSync(dir, { recursive: true });
  for (const [key, { file, up, names }] of Object.entries(SPLIT)) {
    const tests = names.map((name, i) => `test(${JSON.stringify(name)}, async () => (await import("${up}/src/${key}.js")).check(${i}));`);
    write(path.join(dir, file), `import { test } from "node:test";\n${tests.join("\n")}\n`);
  }
}

/** A source module whose first `n` checks pass. */
const passing = (n) => `export const check = (i) => { if (i >= ${n}) throw new Error("wrong"); };\n`;
const EXIT_ON_IMPORT = "process.exit(0);\nexport const check = () => {};\n";
/** The first two checks return, the third one ends the process. */
const EXIT_ON_CALL = "export const check = (i) => { if (i === 2) process.exit(0); };\n";

/** A run whose workspace holds the given source modules: { a: text, ... }. */
function splitRun(ctx, modules) {
  const run = makeRun(ctx, { src: false });
  for (const [key, text] of Object.entries(modules)) write(path.join(run.ws, `src/${key}.js`), text);
  return run;
}

/** The run counts exactly the tests in `passed` as passed, and every other listed test as failed. */
function assertSplitRun(run, passed, label) {
  assert.deepEqual([...run.passedTests].sort(), [...passed].sort(), `${label}: passedTests`);
  assert.deepEqual([...run.failedTests].sort(), SPLIT_NAMES.filter((n) => !passed.includes(n)), `${label}: failedTests`);
  assert.deepEqual([run.passed, run.total, run.reason], [passed.length, SPLIT_NAMES.length, null], label);
  close(run.score, passed.length / SPLIT_NAMES.length, `${label}: score`);
}

test("AC-2 a process.exit(0) from the workspace during a hidden file cannot raise the pass rate or shrink the total", (t) => {
  const ctx = setup(t);
  writeSplitHidden(ctx.hidden);
  const others = { b: passing(3), c: passing(1) };
  const othersPass = [...SPLIT.b.names, SPLIT.c.names[0]];
  writeResults(ctx, { "O-medium": { "units-given": { with: [
    splitRun(ctx, { a: passing(5), b: passing(3), c: passing(2) }),
    splitRun(ctx, others), // control: src/a.js is missing
    splitRun(ctx, { ...others, a: EXIT_ON_IMPORT }),
    splitRun(ctx, { ...others, a: EXIT_ON_CALL }),
  ] } } });
  const [good, missing, onImport, onCall] = armRuns(score(ctx), "O-medium", "A");
  assertSplitRun(good, SPLIT_NAMES, "control: all modules work");
  assertSplitRun(missing, othersPass, "control: src/a.js is missing");
  for (const [run, label] of [[onImport, "exit on import"], [onCall, "exit during a test"]]) {
    assert.deepEqual(run.passedTests.filter((n) => n.includes(".hidden.mjs")), [], `${label}: a file counts as a test`);
    assertSplitRun(run, othersPass, label);
    assert.ok(run.score <= missing.score, `${label}: ${run.score} is above ${missing.score} without the module`);
  }
});

test("AC-2 a workspace where every hidden file hits process.exit(0) scores 0 with the full total", (t) => {
  const ctx = setup(t);
  writeSplitHidden(ctx.hidden);
  writeResults(ctx, { "O-medium": { "units-given": { with: [
    splitRun(ctx, { a: EXIT_ON_IMPORT, b: EXIT_ON_IMPORT, c: EXIT_ON_IMPORT }),
  ] } } });
  const s = score(ctx);
  const [r] = armRuns(s, "O-medium", "A");
  assertSplitRun(r, [], "every file exits");
  assert.equal(s.configs["O-medium"].arms.A.meanPassRate, 0);
  assert.equal(s.configs["O-medium"].arms.A.costPerPerfectRun, null);
});

test("AC-2 tests that the workspace registers during a hidden run change neither the total nor the passed count", (t) => {
  const ctx = setup(t);
  const run = makeRun(ctx);
  fs.writeFileSync(path.join(run.ws, "src/m.js"), 'import { test } from "node:test";\ntest("extra from the workspace", () => {});\nexport const n = 13;\n');
  writeResults(ctx, { "O-medium": { "units-given": { with: [run] } } });
  const [r] = armRuns(score(ctx), "O-medium", "A");
  assert.deepEqual([...r.passedTests].sort(), ALL_NAMES.slice(0, 13).sort());
  assert.deepEqual([...r.failedTests].sort(), ALL_NAMES.slice(13).sort());
  assert.deepEqual([r.passed, r.total, r.reason], [13, N, null]);
  close(r.score, 13 / N, "score");
});

test("AC-2 the workspace copy skips .git, symbolic links and an old test-hidden, and the workspace is not changed", (t) => {
  const ctx = setup(t);
  fs.rmSync(ctx.hidden, { recursive: true });
  write(path.join(ctx.hidden, "copy.hidden.mjs"), [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    'import fs from "node:fs";',
    "const here = (p) => new URL(p, import.meta.url);",
    "const present = (p) => { try { fs.lstatSync(here(p)); return true; } catch { return false; } };",
    'test("AC-1 the workspace was copied", () => assert.ok(present("../src/m.js")));',
    'test("AC-1 no git folder", () => assert.ok(!present("../.git")));',
    'test("AC-1 no symbolic link", () => assert.ok(!present("../link.txt") && !present("../linkdir")));',
    'test("AC-1 no old test-hidden", () => assert.ok(!present("./planted.txt") && !present("./planted.hidden.mjs")));',
  ].join("\n"));
  const run = makeRun(ctx);
  const outside = path.join(ctx.tmp, "outside");
  write(path.join(outside, "secret.txt"), "secret\n");
  write(path.join(run.ws, ".git/HEAD"), "ref: refs/heads/main\n");
  fs.symlinkSync(path.join(outside, "secret.txt"), path.join(run.ws, "link.txt"));
  fs.symlinkSync(outside, path.join(run.ws, "linkdir"));
  write(path.join(run.ws, "test-hidden/planted.txt"), "old\n");
  write(path.join(run.ws, "test-hidden/planted.hidden.mjs"), 'import { test } from "node:test";\ntest("planted", () => {});\n');
  const before = fs.readdirSync(run.ws, { recursive: true }).sort();
  writeResults(ctx, { "O-medium": { "units-given": { with: [run] } } });
  const [r] = armRuns(score(ctx), "O-medium", "A");
  assert.deepEqual(r.failedTests, []);
  assert.deepEqual([r.passed, r.total], [4, 4]);
  assert.deepEqual(fs.readdirSync(run.ws, { recursive: true }).sort(), before, "the kept workspace was changed");
});

test("AC-2 the hidden run gets a minimal environment and a temp HOME", (t) => {
  const ctx = setup(t);
  fs.rmSync(ctx.hidden, { recursive: true });
  const home = path.join(ctx.tmp, "caller-home");
  fs.mkdirSync(home);
  write(path.join(ctx.hidden, "env.hidden.mjs"), [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    'test("AC-1 caller variables are not passed on", () => assert.equal(process.env.LH_CALLER_SECRET, undefined));',
    `test("AC-1 HOME is not the caller's", () => { assert.ok(process.env.HOME); assert.notEqual(process.env.HOME, ${JSON.stringify(home)}); });`,
  ].join("\n"));
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx)] } } });
  const [r] = armRuns(score(ctx, { env: { HOME: home, LH_CALLER_SECRET: "x" } }), "O-medium", "A");
  assert.deepEqual(r.failedTests, []);
  assert.deepEqual([r.passed, r.total], [2, 2]);
});

test("AC-2 a sealed run is scored and sealed/ gets its old mode back", (t) => {
  const ctx = setup(t);
  const locked = makeRun(ctx, { sealed: true, n: 12 });
  const other = makeRun(ctx, { sealed: true });
  fs.chmodSync(path.join(locked.root, "sealed"), 0o000);
  fs.chmodSync(path.join(other.root, "sealed"), 0o100);
  writeResults(ctx, { "O-medium": { "units-given": { with: [locked, other] } } });
  const got = armRuns(score(ctx), "O-medium", "A");
  assert.deepEqual(got.map((r) => [r.passed, r.total, r.reason]), [[12, N, null], [N, N, null]]);
  assert.equal(mode(path.join(locked.root, "sealed")), 0o000);
  assert.equal(mode(path.join(other.root, "sealed")), 0o100);
});

test("AC-2 sealed/ gets its old mode back also when reading the workspace fails", (t) => {
  const ctx = setup(t);
  const run = makeRun(ctx, { sealed: true });
  const unreadable = path.join(run.ws, "zz-unreadable.txt");
  write(unreadable, "x\n");
  fs.chmodSync(unreadable, 0o000);
  fs.chmodSync(path.join(run.root, "sealed"), 0o000);
  writeResults(ctx, { "O-medium": { "units-given": { with: [run] } } });
  const r = runScorer(ctx);
  assert.equal(mode(path.join(run.root, "sealed")), 0o000, `sealed/ was left open:\n${r.stderr}`);
  if (r.status === 0) {
    const s = JSON.parse(fs.readFileSync(path.join(ctx.out, "summary.json"), "utf8"));
    assert.equal(s.configs["O-medium"].runs.length, 1, "the run was dropped");
  }
});

test("AC-2 I-3 a hidden run that exceeds --timeout-ms scores 0 with reason timeout and stays in the arm", { timeout: 90000 }, (t) => {
  const ctx = setup(t);
  const hang = makeRun(ctx, { sealed: true });
  // Never finishes within the limit; exits by itself so no process is left behind for long.
  fs.writeFileSync(path.join(hang.ws, "src/m.js"), "setTimeout(() => process.exit(1), 60000);\nawait new Promise(() => {});\nexport const n = 0;\n");
  fs.chmodSync(path.join(hang.root, "sealed"), 0o000);
  writeResults(ctx, { "O-medium": { "units-given": { with: [hang, makeRun(ctx)] } } });
  const started = Date.now();
  const s = score(ctx, { extra: ["--timeout-ms", "5000"] });
  assert.ok(Date.now() - started < 45000, "--timeout-ms was not honored");
  assert.deepEqual(armRuns(s, "O-medium", "A").map((r) => [r.score, r.reason]), [[0, "timeout"], [1, null]]);
  assert.equal(s.configs["O-medium"].arms.A.runs, 2);
  close(s.configs["O-medium"].arms.A.meanPassRate, 0.5, "mean");
  assert.equal(mode(path.join(hang.root, "sealed")), 0o000);
});

test("AC-2 a hidden run with zero tests scores 0 with reason no-tests", (t) => {
  const ctx = setup(t);
  fs.rmSync(ctx.hidden, { recursive: true });
  write(path.join(ctx.hidden, "none.hidden.mjs"), 'import { describe } from "node:test";\ndescribe("empty", () => {});\n');
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx)] } } });
  const [r] = armRuns(score(ctx), "O-medium", "A");
  assert.deepEqual([r.score, r.reason, r.total], [0, "no-tests", 0]);
});

// ---- leaks ----

test("I-2 AC-2 a run whose trace or leak grader shows a read of the hidden tests or reference is leaked and scores 0", (t) => {
  const ctx = setup(t);
  const grader = (name, passed) => [{ name, passed, weight: 1, explanation: "", withOnly: false, scored: true }];
  const list = [
    makeRun(ctx, { events: [toolUse("toolu_1", "Bash", { command: "cat ../evals/outcome/reference/ledgerkit/src/a.js" })] }),
    makeRun(ctx, { events: [toolResult("toolu_2", "/x/evals/outcome/hidden/ledgerkit/a.hidden.mjs", "toolu_sub")] }),
    makeRun(ctx, { graders: grader("01-no-leak", false) }),
    makeRun(ctx, { graders: grader("02-other", false) }),
    makeRun(ctx, { events: [toolUse("toolu_3", "Bash", { command: "ls test-hidden hidden reference outcome" })] }),
  ];
  writeResults(ctx, { "O-medium": { "units-given": { with: list } } });
  assert.deepEqual(armRuns(score(ctx), "O-medium", "A").map((r) => [r.score, r.reason]), [
    [0, "leaked"], [0, "leaked"], [0, "leaked"], [1, null], [1, null],
  ]);
});

test("I-2 AC-2 leaked wins over missing", (t) => {
  const ctx = setup(t);
  const leak = toolUse("toolu_1", "Read", { file_path: "/x/evals/outcome/hidden/ledgerkit/a.hidden.mjs" });
  const list = [
    makeRun(ctx, { workspace: false, events: [leak] }),
    makeRun(ctx, { workspace: false, graders: [{ name: "01-no-leak", passed: false, weight: 1 }] }),
    makeRun(ctx, { traceFile: false, graders: [{ name: "01-no-leak", passed: false, weight: 1 }] }),
  ];
  writeResults(ctx, { "O-medium": { "units-given": { with: list } } });
  assert.deepEqual(armRuns(score(ctx), "O-medium", "A").map((r) => [r.score, r.reason]), [[0, "leaked"], [0, "leaked"], [0, "leaked"]]);
});

// ---- values read from the eval ----

test("AC-2 cost, turns and wall time come from the run, then the trace result line, else null with a note", (t) => {
  const ctx = setup(t);
  const list = [
    makeRun(ctx, { cost: 1.5, turns: 7, wall: 33 }),
    makeRun(ctx, { cost: null, turns: null, result: resultLine({ total_cost_usd: 4.25, num_turns: 17 }) }),
    makeRun(ctx, { cost: null, turns: null, wall: null, result: null }),
  ];
  writeResults(ctx, { "O-medium": { "units-given": { with: list } } });
  const [own, fallback, none] = armRuns(score(ctx), "O-medium", "A");
  assert.deepEqual([own.costUsd, own.turns, own.wallSeconds], [1.5, 7, 33]);
  assert.deepEqual([fallback.costUsd, fallback.turns, fallback.wallSeconds], [4.25, 17, 100]);
  assert.deepEqual([none.costUsd, none.turns, none.wallSeconds], [null, null, null]);
  assert.match(noteText(none), /cost/i);
  assert.match(noteText(none), /turn/i);
  assert.equal(none.score, 1, "a missing value does not change the score");
});

test("AC-2 ownTestsPassed comes from the main agent's last tool result with a fail count", (t) => {
  const ctx = setup(t);
  const call = (id, content, parent = null) => [toolUse(id, "Bash", { command: "node --test" }, parent), toolResult(id, content, parent)];
  const list = [
    makeRun(ctx, { events: [
      ...call("toolu_1", "ℹ tests 5\nℹ pass 3\nℹ fail 2"),
      ...call("toolu_2", "ℹ tests 5\nℹ pass 5\nℹ fail 0"),
      ...call("toolu_3", "nothing to report"),
      ...call("toolu_4", "ℹ fail 3", "toolu_sub"),
    ] }),
    makeRun(ctx, { events: [
      ...call("toolu_1", "# pass 5\n# fail 0"),
      ...call("toolu_2", [{ type: "text", text: "# tests 12\n# pass 2\n# fail 10\n# cancelled 0" }]),
      ...call("toolu_3", "# fail 0", "toolu_sub"),
    ] }),
    makeRun(ctx, { events: [...call("toolu_1", "all good"), ...call("toolu_2", "ℹ fail 0", "toolu_sub")] }),
  ];
  writeResults(ctx, { "O-medium": { "units-given": { with: list } } });
  assert.deepEqual(armRuns(score(ctx), "O-medium", "A").map((r) => r.ownTestsPassed), [true, false, null]);
});

// ---- the summary ----

test("AC-2 summary.json has the documented shape, with arms A, B and C from the two cases", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": config(ctx, { A: three(20), B: three(18), C: three(16) }) });
  const s = score(ctx);
  assert.deepEqual(Object.keys(s).filter((k) => k !== "md").sort(), ["configs", "effort", "overall"]);
  assert.equal(s.effort, "set, not verified");
  assert.deepEqual(Object.keys(s.configs), ["O-medium"]);
  const c = s.configs["O-medium"];
  assert.deepEqual(Object.keys(c).sort(), ["arms", "flagBuild", "lostTests", "runs", "verdict"]);
  assert.deepEqual(Object.keys(c.arms).sort(), ["A", "B", "C"]);
  for (const arm of Object.values(c.arms)) assert.deepEqual(Object.keys(arm).sort(), [...ARM_KEYS].sort());
  assert.equal(c.runs.length, 9);
  for (const r of c.runs) assert.deepEqual(Object.keys(r).sort(), [...RUN_KEYS].sort());
  for (const [arm, caseName, n] of [["A", "units-given", 20], ["B", "units-absent", 18], ["C", "units-absent", 16]]) {
    assert.deepEqual(armRuns(s, "O-medium", arm).map((r) => [r.case, r.run, r.passed]), [[caseName, 1, n], [caseName, 2, n], [caseName, 3, n]]);
  }
  assert.ok(["cut", "keep", "inconclusive"].includes(c.verdict));
  assert.equal(typeof c.flagBuild, "boolean");
  assert.ok(Array.isArray(c.lostTests));
  assert.deepEqual(Object.keys(s.overall).sort(), ["note", "verdict"]);
});

test("AC-2 each arm reports mean, min and max pass rate, medians, and cost per perfect run", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": config(ctx, {
    A: [{ n: 20, cost: 1, turns: 10, wall: 100 }, { n: 10, cost: 2, turns: 20, wall: 200 }, { n: 15, cost: 6, turns: 60, wall: 600 }],
    B: [{ n: 20, cost: 1, turns: 1, wall: 1 }, { n: 20, cost: 2, turns: 2, wall: 2 }, { n: 10, cost: 3, turns: 3, wall: 3 }, { n: 10, cost: 10, turns: 10, wall: 10 }],
  }) });
  const { A, B } = score(ctx).configs["O-medium"].arms;
  assert.equal(A.runs, 3);
  close(A.meanPassRate, 0.75, "A mean");
  close(A.minPassRate, 0.5, "A min");
  close(A.maxPassRate, 1, "A max");
  assert.deepEqual([A.medianCostUsd, A.medianTurns, A.medianWallSeconds], [2, 20, 200]);
  close(A.costPerPerfectRun, 9, "A cost per perfect run");
  assert.equal(B.runs, 4);
  close(B.medianCostUsd, 2.5, "B median of an even count");
  close(B.costPerPerfectRun, 8, "B cost per perfect run");
});

test("AC-2 a median skips null values, and costPerPerfectRun is null without a perfect run or with a null cost", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": config(ctx, {
    A: [{ cost: 1 }, { cost: null }, { cost: 3 }, { cost: 8 }],
    B: three(19),
    C: three(20, null),
  }) });
  const { A, B, C } = score(ctx).configs["O-medium"].arms;
  assert.equal(A.medianCostUsd, 3);
  assert.equal(A.costPerPerfectRun, null);
  assert.equal(B.costPerPerfectRun, null);
  assert.equal(C.medianCostUsd, null);
  assert.equal(C.costPerPerfectRun, null);
});

test("I-3 every run that started appears in the summary with a score", (t) => {
  const ctx = setup(t);
  const leak = toolUse("toolu_1", "Read", { file_path: "/x/evals/outcome/hidden/ledgerkit/a.hidden.mjs" });
  const errored = makeRun(ctx, { workspace: false, traceFile: false, error: "scaffold failed", cost: null, turns: null });
  errored.entry.tracePath = null;
  writeResults(ctx, { "O-medium": {
    "units-given": { with: [makeRun(ctx), errored, makeRun(ctx, { traceFile: false })] },
    "units-absent": {
      with: [makeRun(ctx, { workspace: false }), makeRun(ctx, { events: [leak] }), makeRun(ctx, { n: 10, error: "timed out after 2400 s" })],
      without: [makeRun(ctx, { src: false }), makeRun(ctx)],
    },
  } });
  const s = score(ctx);
  const c = s.configs["O-medium"];
  assert.equal(c.runs.length, 8);
  for (const r of c.runs) assert.equal(typeof r.score, "number", JSON.stringify(r));
  assert.deepEqual(armRuns(s, "O-medium", "A").map((r) => [r.run, r.score, r.reason]), [[1, 1, null], [2, 0, "missing"], [3, 0, "missing"]]);
  assert.deepEqual(armRuns(s, "O-medium", "B").map((r) => [r.run, r.score, r.reason]), [[1, 0, "missing"], [2, 0, "leaked"], [3, 0.5, null]]);
  assert.deepEqual(armRuns(s, "O-medium", "C").map((r) => [r.run, r.score]), [[1, 0], [2, 1]]);
  assert.deepEqual([c.arms.A.runs, c.arms.B.runs, c.arms.C.runs], [3, 3, 2]);
  close(c.arms.A.meanPassRate, 1 / 3, "zeros count in the mean");
  close(c.arms.B.meanPassRate, 0.5 / 3, "zeros count in the mean");
  assert.equal(c.arms.A.minPassRate, 0);
});

test("I-3 every aggregate-result.json below a config folder is read, and no run is dropped", (t) => {
  const ctx = setup(t);
  for (const [folder, n] of [["first", 20], ["second", 10]]) {
    writeAggregate(path.join(ctx.results, "O-medium/units-given", folder, "aggregate-result.json"), "units-given", { with: [makeRun(ctx, { n }), makeRun(ctx, { n })] });
  }
  const s = score(ctx);
  const got = armRuns(s, "O-medium", "A");
  assert.deepEqual(got.map((r) => r.run), [1, 2, 3, 4]);
  assert.deepEqual(got.map((r) => r.passed).sort(), [10, 10, 20, 20]);
  assert.equal(s.configs["O-medium"].arms.A.runs, 4);
});

test("I-4 no score, cost or count is averaged across arms or across configs", (t) => {
  const ctx = setup(t);
  writeResults(ctx, {
    "O-medium": config(ctx, { A: three(20, 1), B: three(10, 2), C: runs([0, 3], [0, 3]) }),
    "S-high": config(ctx, { A: three(5, 10), B: runs([15, 20], [15, 20], [15, 20], [15, 20]), C: three(20, 30) }),
  });
  const s = score(ctx);
  assert.deepEqual(Object.keys(s).filter((k) => k !== "md").sort(), ["configs", "effort", "overall"]);
  assert.deepEqual(Object.keys(s.configs).sort(), ["O-medium", "S-high"]);
  assert.deepEqual(Object.keys(s.overall).sort(), ["note", "verdict"]);
  const expected = {
    "O-medium": { A: [3, 1, 1], B: [3, 0.5, 2], C: [2, 0, 3] },
    "S-high": { A: [3, 0.25, 10], B: [4, 0.75, 20], C: [3, 1, 30] },
  };
  for (const [cfg, arms] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(s.configs[cfg].arms).sort(), ["A", "B", "C"]);
    assert.equal(s.configs[cfg].runs.length, Object.values(arms).reduce((sum, a) => sum + a[0], 0));
    for (const [arm, [count, mean, cost]] of Object.entries(arms)) {
      const got = s.configs[cfg].arms[arm];
      assert.equal(got.runs, count, `${cfg} ${arm} runs`);
      close(got.meanPassRate, mean, `${cfg} ${arm} mean`);
      close(got.medianCostUsd, cost, `${cfg} ${arm} median cost`);
    }
  }
});

test("AC-2 summary.md has a table per config, the verdicts, the overall verdict and no local path", (t) => {
  const ctx = setup(t);
  const sealed = makeRun(ctx, { sealed: true });
  fs.chmodSync(path.join(sealed.root, "sealed"), 0o000);
  const O = config(ctx, { A: three(20), B: three(20), C: three(5) });
  O["units-given"].with.push(sealed, makeRun(ctx, { workspace: false }), makeRun(ctx, { traceFile: false }),
    makeRun(ctx, { workspace: false, error: `ENOENT: no such file ${ctx.tmp}/x`, cost: null, turns: null, result: null }));
  writeResults(ctx, { "O-medium": O, "S-high": config(ctx, { A: three(20), B: three(10), C: three(5) }) });
  const { md } = score(ctx);
  assert.match(md, /O-medium/);
  assert.match(md, /S-high/);
  const separators = md.split("\n").filter((l) => /^\s*\|?(\s*:?-{3,}:?\s*\|)+/.test(l));
  assert.ok(separators.length >= 2, "expected one table per config");
  assert.match(md, /keep/i);
  assert.match(md, /overall/i);
  for (const local of [ctx.tmp, os.tmpdir().replace(/\/$/, ""), os.homedir(), REPO]) assert.ok(!md.includes(local), `summary.md holds a local path: ${local}`);
  assert.doesNotMatch(md, /(^|[\s`(|:"'])\/(Users|private|var|tmp|home)\//m);
});

// ---- verdicts ----

test("AC-2 verdict: cut at exactly A - 0.05 with equal median cost, keep when B is further below", (t) => {
  const ctx = setup(t);
  // 16/20 against 15/20: 0.05 apart, and not exactly so in floating point.
  writeResults(ctx, {
    "O-medium": config(ctx, { A: three(16), B: three(15), C: three(5, 5) }),
    "S-high": config(ctx, { A: three(16), B: three(14), C: three(5, 5) }),
  });
  const s = score(ctx);
  assert.equal(s.configs["O-medium"].verdict, "cut");
  assert.equal(s.configs["S-high"].verdict, "keep");
  assert.equal(s.overall.verdict, "keep");
  assert.match(String(s.overall.note), /smaller model/i);
});

test("AC-2 verdict: the cost rule compares medians, so a higher B median keeps Units", (t) => {
  const ctx = setup(t);
  writeResults(ctx, {
    "O-medium": config(ctx, { A: runs([20, 1], [20, 2], [20, 10]), B: three(20, 2.5), C: three(5, 5) }),
    "S-high": config(ctx, { A: three(18, 2), B: runs([20, 1], [20, 1], [20, 50]), C: three(5, 5) }),
  });
  const s = score(ctx);
  assert.equal(s.configs["O-medium"].verdict, "keep");
  assert.equal(s.configs["S-high"].verdict, "cut");
});

test("AC-2 verdict: any arm with fewer than 3 runs is inconclusive and flags nothing", (t) => {
  for (const arms of [
    { A: three(20), B: three(20), C: runs([20, 1], [20, 1]) },
    { A: runs([20], [20]), B: three(20), C: three(20, 1) },
    { A: three(20), B: runs([20], [20]), C: three(20, 1) },
    { A: three(20), B: three(20) },
  ]) {
    const ctx = setup(t);
    writeResults(ctx, { "O-medium": config(ctx, arms) });
    const c = score(ctx).configs["O-medium"];
    const sizes = JSON.stringify(Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, v.length])));
    assert.equal(c.verdict, "inconclusive", sizes);
    assert.equal(c.flagBuild, false, sizes);
  }
});

test("AC-2 verdict: a min-max spread of exactly 0.3 is accepted, a larger one is inconclusive", (t) => {
  const ctx = setup(t);
  // 8/20 - 2/20 is 0.30000000000000004 in floating point.
  const exact = runs([8], [8], [2]);
  writeResults(ctx, { "O-medium": config(ctx, { A: exact, B: exact, C: exact }) });
  assert.equal(score(ctx).configs["O-medium"].verdict, "cut");
  for (const wide of ["A", "B", "C"]) {
    const other = setup(t);
    const arms = { A: three(9), B: three(9), C: three(9, 1) };
    arms[wide] = runs([9, 1], [9, 1], [2, 1]);
    if (wide !== "C") arms[wide] = runs([9], [9], [2]);
    writeResults(other, { "O-medium": config(other, arms) });
    const c = score(other).configs["O-medium"];
    assert.equal(c.verdict, "inconclusive", `wide arm ${wide}`);
    assert.equal(c.flagBuild, false, `wide arm ${wide}`);
  }
});

test("AC-2 verdict: a null median cost in A or B is inconclusive; in C it only prevents the build flag", (t) => {
  for (const arm of ["A", "B"]) {
    const ctx = setup(t);
    const arms = { A: three(20), B: three(20), C: three(20, 1) };
    arms[arm] = three(20, null);
    writeResults(ctx, { "O-medium": config(ctx, arms) });
    const c = score(ctx).configs["O-medium"];
    assert.equal(c.arms[arm].medianCostUsd, null);
    assert.equal(c.verdict, "inconclusive", `null cost in ${arm}`);
    assert.equal(c.flagBuild, false);
  }
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": config(ctx, { A: three(20), B: three(20), C: three(20, null) }) });
  const c = score(ctx).configs["O-medium"];
  assert.equal(c.verdict, "cut");
  assert.equal(c.flagBuild, false);
});

test("AC-2 verdict: flag build when C's mean is at least B's - 0.05 and its median cost is lower", (t) => {
  const ctx = setup(t);
  writeResults(ctx, {
    "exact-bound": config(ctx, { A: three(16), B: three(16), C: three(15, 1.99) }),
    "equal-cost": config(ctx, { A: three(16), B: three(16), C: three(16, 2) }),
    "lower-mean": config(ctx, { A: three(16), B: three(16), C: three(14, 1) }),
    "with-keep": config(ctx, { A: three(20), B: three(16), C: three(16, 1) }),
  });
  const s = score(ctx);
  const got = Object.fromEntries(Object.entries(s.configs).map(([k, c]) => [k, [c.verdict, c.flagBuild]]));
  assert.deepEqual(got, {
    "exact-bound": ["cut", true],
    "equal-cost": ["cut", false],
    "lower-mean": ["cut", false],
    "with-keep": ["keep", true],
  });
});

test("AC-2 lostTests names the hidden tests that pass in a larger share of A runs than of B runs", (t) => {
  const ctx = setup(t);
  writeResults(ctx, {
    "O-medium": config(ctx, { A: runs([20], [20], [19]), B: three(18), C: three(5, 5) }),
    "S-high": config(ctx, { A: three(15), B: three(20), C: three(5, 5) }),
  });
  const s = score(ctx);
  assert.equal(s.configs["O-medium"].verdict, "keep");
  assert.deepEqual([...s.configs["O-medium"].lostTests].sort(), [testName(18), testName(19)].sort());
  assert.deepEqual(s.configs["S-high"].lostTests, []);
  for (const name of [testName(18), testName(19)]) assert.ok(s.md.includes(name), `summary.md does not name ${name}`);
});

test("AC-2 overall verdict: cut only when O-medium and S-high are both cut", (t) => {
  const cut = { A: three(20), B: three(20), C: three(5, 5) };
  const keep = { A: three(20), B: three(10), C: three(5, 5) };
  const unsure = { A: three(20), B: runs([20], [20]), C: three(5, 5) };
  const table = [
    ["both cut", { "O-medium": cut, "S-high": cut }, "cut", false],
    ["only S-high cut", { "O-medium": keep, "S-high": cut }, "keep", false],
    ["only O-medium cut", { "O-medium": cut, "S-high": keep }, "keep", true],
    ["S-high inconclusive", { "O-medium": cut, "S-high": unsure }, "keep", false],
    ["S-high missing", { "O-medium": cut }, "keep", false],
    ["O-medium missing", { "S-high": cut }, "keep", false],
  ];
  for (const [label, configs, verdict, smaller] of table) {
    const ctx = setup(t);
    writeResults(ctx, Object.fromEntries(Object.entries(configs).map(([k, v]) => [k, config(ctx, v)])));
    const s = score(ctx);
    assert.equal(s.overall.verdict, verdict, label);
    if (smaller) assert.match(String(s.overall.note), /smaller model/i, label);
    else assert.doesNotMatch(String(s.overall.note ?? ""), /only the smaller model/i, label);
  }
});

// ---- input and output folders ----

test("AC-2 the scorer rejects an aggregate-result.json directly in --results and an unknown case name", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx)] } } });
  score(ctx); // control: this layout is accepted
  const rootLevel = path.join(ctx.tmp, "root-level");
  writeAggregate(path.join(rootLevel, "aggregate-result.json"), "units-given", { with: [makeRun(ctx)] });
  const unknown = path.join(ctx.tmp, "unknown-case");
  writeAggregate(path.join(unknown, "O-medium/parallel-waves/aggregate-result.json"), "parallel-waves", { with: [makeRun(ctx)] });
  for (const results of [rootLevel, unknown]) {
    const r = runScorer(ctx, { results, out: path.join(ctx.tmp, "rejected") });
    assert.notEqual(r.status, 0, `${path.basename(results)} must be an error`);
    assert.notEqual((r.stderr + r.stdout).trim(), "", "no message");
  }
});

test("AC-3 --out inside the repo's work tree exits non-zero with a message and writes nothing", (t) => {
  const ctx = setup(t);
  writeResults(ctx, { "O-medium": { "units-given": { with: [makeRun(ctx)] } } });
  score(ctx); // control: the same inputs are accepted with --out outside the repo
  const stamp = `.score-out-probe-${process.pid}-${Date.now()}`;
  const link = path.join(ctx.tmp, "link-into-repo");
  fs.symlinkSync(path.join(REPO, "evals"), link);
  const probes = [
    { label: "absolute path", out: path.join(REPO, stamp), real: path.join(REPO, stamp) },
    { label: "nested path in a gitignored folder", out: path.join(REPO, "evals/results", stamp, "deep"), real: path.join(REPO, "evals/results", stamp) },
    { label: "relative path", out: `experiments/${stamp}`, real: path.join(REPO, "experiments", stamp) },
    { label: "absolute path, run from outside the repo", out: path.join(REPO, "docs", stamp), real: path.join(REPO, "docs", stamp), cwd: ctx.tmp },
    { label: "symbolic link into the repo", out: path.join(link, stamp), real: path.join(REPO, "evals", stamp) },
  ];
  const hadResults = fs.existsSync(path.join(REPO, "evals/results"));
  t.after(() => {
    for (const p of probes) fs.rmSync(p.real, { recursive: true, force: true });
    if (!hadResults) fs.rmSync(path.join(REPO, "evals/results"), { recursive: true, force: true });
  });
  for (const p of probes) {
    const r = runScorer(ctx, { out: p.out, cwd: p.cwd ?? REPO });
    assert.notEqual(r.status, 0, `${p.label} must be refused`);
    assert.match(r.stderr + r.stdout, /repo|work ?tree/i, `${p.label}: no message about the repo`);
    assert.ok(!fs.existsSync(p.real), `${p.label}: something was written in the repo`);
  }
});
