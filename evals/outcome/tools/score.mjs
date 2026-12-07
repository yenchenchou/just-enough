// Offline scorer for the units outcome eval. It runs the hidden tests on every kept workspace
// of a `claude plugin eval --keep-temp` run and writes summary.json and summary.md.
//
//   node evals/outcome/tools/score.mjs --results <eval output dir> --hidden <dir> --out <dir>
//     [--timeout-ms <n>]
//
// The kept folders hold agent-written files: only regular files and folders are copied out of
// them, and nothing runs inside them. The hidden tests run in a fresh temp copy.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const REPO = path.resolve(import.meta.dirname, "../../..");
const ARMS = {
  A: { case: "units-given", arm: "with" },
  B: { case: "units-absent", arm: "with" },
  C: { case: "units-absent", arm: "without" },
};
const CASES = new Set(Object.values(ARMS).map((a) => a.case));
const LEAK_MARKS = ["outcome/hidden", "outcome/reference"];
const EPSILON = 1e-9;

// ---- folders ----

function isInsideRepo(dir) {
  let p = dir;
  while (!fs.existsSync(p)) p = path.dirname(p);
  p = fs.realpathSync(p);
  const repo = fs.statSync(REPO);
  // Compare file identity, not text, so links and letter case cannot get around the check.
  for (;;) {
    const st = fs.statSync(p);
    if (st.ino === repo.ino && st.dev === repo.dev) return true;
    if (path.dirname(p) === p) return false;
    p = path.dirname(p);
  }
}

/** All files below `dir` whose name passes `match`, as sorted paths relative to `dir`. */
function findFiles(dir, match, below = "") {
  const found = [];
  for (const entry of fs.readdirSync(path.join(dir, below), { withFileTypes: true })) {
    const rel = path.join(below, entry.name);
    if (entry.isDirectory()) found.push(...findFiles(dir, match, rel));
    else if (entry.isFile() && match(entry.name)) found.push(rel);
  }
  return found.sort();
}

/** Copy regular files and folders only. Links are never followed. */
function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "test-hidden") continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else if (entry.isFile()) fs.copyFileSync(source, target);
  }
}

function isRealDir(p) {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** Copy `<base>/home/cwd` to `dest`. False when there is no such folder. */
function copyHomeCwd(base, dest) {
  const home = path.join(base, "home");
  const cwd = path.join(home, "cwd");
  if (!isRealDir(home) || !isRealDir(cwd)) return false;
  copyTree(cwd, dest);
  return true;
}

/** Copy the kept workspace of a run to `dest`, opening `sealed/` only for the copy. */
function copyWorkspace(root, dest) {
  if (copyHomeCwd(root, dest)) return true;
  const sealed = path.join(root, "sealed");
  if (!isRealDir(sealed)) return false;
  const mode = fs.lstatSync(sealed).mode & 0o7777;
  fs.chmodSync(sealed, 0o700);
  try {
    return copyHomeCwd(sealed, dest);
  } finally {
    fs.chmodSync(sealed, mode);
  }
}

// ---- the hidden run ----

/** Run node with `args`, with stdout in a file. On timeout, the whole process group is killed. */
async function runNode(args, { cwd, env, stdoutFile, timeoutMs }) {
  const fd = fs.openSync(stdoutFile, "w");
  try {
    const child = spawn(process.execPath, args, { cwd, env, detached: true, stdio: ["ignore", fd, "ignore"] });
    const killGroup = () => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The group is already gone.
      }
    };
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, timeoutMs);
    await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("exit", resolve);
    });
    clearTimeout(timer);
    killGroup(); // processes the tests left behind
    return { timedOut, stdout: fs.readFileSync(stdoutFile, "utf8") };
  } finally {
    fs.closeSync(fd);
  }
}

/** The names of the tests a TAP report shows as passed and as not passed. Suites are left out. */
function parseTap(tap) {
  const lines = tap.split("\n");
  const passed = [];
  const failed = [];
  for (let i = 0; i < lines.length; i++) {
    const result = /^( *)(not )?ok \d+ - (.*?)( # (?:SKIP|TODO)\b.*)?$/.exec(lines[i]);
    if (!result) continue;
    const [, indent, not, name, directive] = result;
    let suite = false;
    if (lines[i + 1] === `${indent}  ---`) {
      // Skip the detail block, which may quote anything.
      for (i += 2; i < lines.length && lines[i] !== `${indent}  ...`; i++) {
        if (lines[i] === `${indent}  type: 'suite'`) suite = true;
      }
    }
    if (suite) continue;
    (not || directive ? failed : passed).push(name.replace(/\\([\\#])/g, "$1"));
  }
  return { passed, failed };
}

async function withTempDir(use) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "lh-outcome-"));
  try {
    return await use(temp);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

/** Run the hidden suite in `<temp>/workspace`, with a minimal environment and a temp HOME. */
async function runSuite(temp, hidden, timeoutMs) {
  const workspace = path.join(temp, "workspace");
  fs.cpSync(hidden.dir, path.join(workspace, "test-hidden"), { recursive: true });
  const home = path.join(temp, "home");
  const tmp = path.join(temp, "tmp");
  fs.mkdirSync(home);
  fs.mkdirSync(tmp);
  const files = hidden.files.map((f) => path.join("test-hidden", f));
  const { timedOut, stdout } = await runNode(["--test", "--test-reporter=tap", ...files], {
    cwd: workspace,
    env: { PATH: process.env.PATH, HOME: home, TMPDIR: tmp },
    stdoutFile: path.join(temp, "tap.txt"),
    timeoutMs,
  });
  return { timedOut, ...parseTap(stdout) };
}

/**
 * The names of the hidden tests, from a run against an empty workspace. Runs are scored against
 * this list, so agent code that exits early or registers tests cannot change the total.
 */
function listTests(hidden, timeoutMs) {
  return withTempDir(async (temp) => {
    const { timedOut, passed, failed } = await runSuite(temp, hidden, timeoutMs);
    if (timedOut) throw new Error(`the hidden suite exceeded ${timeoutMs} ms on an empty workspace, so there is no test list`);
    return [...passed, ...failed];
  });
}

/** Run the hidden suite on one kept workspace: the names that passed, or why there is no result. */
function runHidden(root, hidden, timeoutMs) {
  return withTempDir(async (temp) => {
    try {
      if (!copyWorkspace(root, path.join(temp, "workspace"))) return { reason: "missing", note: "no kept workspace" };
    } catch (error) {
      return { reason: "missing", note: `the workspace could not be copied (${error.code ?? error.name})` };
    }
    const { timedOut, passed, failed } = await runSuite(temp, hidden, timeoutMs);
    if (timedOut) return { reason: "timeout", note: `the hidden run exceeded ${timeoutMs} ms` };
    // A name reported both ways does not count as passed.
    return { passed: new Set(passed).difference(new Set(failed)) };
  });
}

// ---- the trace ----

function readTrace(tracePath) {
  if (!tracePath) return null;
  try {
    return fs.readFileSync(tracePath, "utf8");
  } catch {
    return null;
  }
}

function parseLines(text) {
  const events = [];
  for (const line of (text ?? "").split("\n")) {
    try {
      const event = JSON.parse(line);
      if (event) events.push(event);
    } catch {
      // An empty or cut-off line.
    }
  }
  return events;
}

/** Whether the main agent's last tool result with a test fail count shows zero failures. */
function ownTestsPassed(events) {
  let passed = null;
  for (const event of events) {
    if (event.type !== "user" || event.parent_tool_use_id || !Array.isArray(event.message?.content)) continue;
    for (const block of event.message.content) {
      if (block.type !== "tool_result") continue;
      const text = Array.isArray(block.content) ? block.content.map((c) => c.text ?? "").join("\n") : String(block.content ?? "");
      const last = [...text.matchAll(/^\s*(?:ℹ|#) fail (\d+)\s*$/gm)].at(-1);
      if (last) passed = Number(last[1]) === 0;
    }
  }
  return passed;
}

// ---- one run ----

async function scoreRun(entry, { arm, number, hidden, tests, timeoutMs }) {
  const trace = readTrace(entry.tracePath);
  const events = parseLines(trace);
  const result = events.filter((e) => e.type === "result").at(-1);
  const notes = [];
  const value = (label, ...candidates) => {
    const found = candidates.find((c) => typeof c === "number");
    if (found === undefined) notes.push(`${label} is missing from the eval output`);
    return found ?? null;
  };
  const costUsd = value("cost", entry.costUsd, result?.total_cost_usd);
  const turns = value("turns", entry.turns, result?.num_turns);
  const wallSeconds = value("wall time", entry.durationSeconds);
  // The error text may hold local paths, so it is not repeated here.
  if (entry.error) notes.push("the eval reported an error for this run");

  const leaked = LEAK_MARKS.some((mark) => trace?.includes(mark)) ||
    (entry.graders ?? []).some((g) => g.name.includes("leak") && g.passed === false);
  let outcome;
  if (leaked) outcome = { reason: "leaked" };
  else if (trace === null) outcome = { reason: "missing", note: "no trace file" };
  else outcome = await runHidden(path.dirname(path.dirname(entry.tracePath)), hidden, timeoutMs);
  if (!outcome.reason && !tests.length) outcome = { reason: "no-tests", note: "the hidden suite holds no tests" };
  if (outcome.note) notes.push(outcome.note);
  // A run without a result passes nothing.
  const passedTests = outcome.reason ? [] : tests.filter((name) => outcome.passed.has(name));
  const failedTests = tests.filter((name) => !passedTests.includes(name));

  return {
    arm,
    case: ARMS[arm].case,
    run: number,
    score: tests.length ? passedTests.length / tests.length : 0,
    passed: passedTests.length,
    total: tests.length,
    costUsd,
    turns,
    wallSeconds,
    ownTestsPassed: ownTestsPassed(events),
    reason: outcome.reason ?? null,
    passedTests,
    failedTests,
    notes,
  };
}

// ---- arms and verdicts ----

function median(values) {
  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const sum = (values) => values.reduce((a, b) => a + b, 0);

function summarizeArm(runs) {
  const scores = runs.map((r) => r.score);
  const costs = runs.map((r) => r.costUsd);
  const perfect = scores.filter((s) => s === 1).length;
  return {
    runs: runs.length,
    meanPassRate: runs.length ? sum(scores) / runs.length : null,
    minPassRate: runs.length ? Math.min(...scores) : null,
    maxPassRate: runs.length ? Math.max(...scores) : null,
    medianCostUsd: median(costs),
    medianTurns: median(runs.map((r) => r.turns)),
    medianWallSeconds: median(runs.map((r) => r.wallSeconds)),
    costPerPerfectRun: perfect && !costs.includes(null) ? sum(costs) / perfect : null,
  };
}

function verdictOf({ A, B, C }) {
  const inconclusive = [A, B, C].some((arm) => arm.runs < 3 || arm.maxPassRate - arm.minPassRate > 0.3 + EPSILON) ||
    A.medianCostUsd === null || B.medianCostUsd === null;
  if (inconclusive) return { verdict: "inconclusive", flagBuild: false };
  const cut = B.meanPassRate >= A.meanPassRate - 0.05 - EPSILON && B.medianCostUsd <= A.medianCostUsd + EPSILON;
  const flagBuild = C.medianCostUsd !== null && C.meanPassRate >= B.meanPassRate - 0.05 - EPSILON &&
    C.medianCostUsd < B.medianCostUsd - EPSILON;
  return { verdict: cut ? "cut" : "keep", flagBuild };
}

/** Names of hidden tests that pass in a larger share of A runs than of B runs. */
function lostTests(runs) {
  const share = (arm, name) => {
    const inArm = runs.filter((r) => r.arm === arm);
    return inArm.length ? inArm.filter((r) => r.passedTests.includes(name)).length / inArm.length : 0;
  };
  const names = new Set(runs.filter((r) => r.arm === "A").flatMap((r) => r.passedTests));
  return [...names].filter((name) => share("A", name) > share("B", name) + EPSILON).sort();
}

function overallOf(configs) {
  const medium = configs["O-medium"]?.verdict;
  const high = configs["S-high"]?.verdict;
  return {
    verdict: medium === "cut" && high === "cut" ? "cut" : "keep",
    note: medium === "cut" && high === "keep" ? "Units help only the smaller model." : null,
  };
}

// ---- the eval output ----

/** { <config>: { A: [run entries], B: [...], C: [...] } } from every aggregate-result.json. */
function readResults(dir) {
  const files = findFiles(dir, (name) => name === "aggregate-result.json");
  if (!files.length) throw new Error("--results holds no aggregate-result.json");
  const configs = {};
  for (const file of files) {
    const parts = file.split(path.sep);
    if (parts.length < 2) throw new Error("aggregate-result.json directly in --results: it needs a config folder, <results>/<config>/...");
    const entries = (configs[parts[0]] ??= { A: [], B: [], C: [] });
    for (const c of JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).cases) {
      if (!CASES.has(c.name)) throw new Error(`${file}: unknown case "${c.name}", expected ${[...CASES].join(" or ")}`);
      if (c.name === "units-given" && c.arms.without?.length) {
        throw new Error(`${file}: units-given has a "without" arm, which is none of A, B and C; run it with --ablation none`);
      }
      for (const [arm, source] of Object.entries(ARMS)) {
        if (source.case === c.name) entries[arm].push(...(c.arms[source.arm] ?? []));
      }
    }
  }
  return configs;
}

// ---- summary.md ----

const show = (value, digits) => (value === null ? "null" : digits === undefined ? String(value) : value.toFixed(digits));

const table = (head, rows) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

function configSection(name, config) {
  const arms = table(
    ["Arm", "Runs", "Mean pass rate", "Min pass rate", "Median cost (USD)", "Median turns", "Median wall (s)", "Cost per perfect run (USD)"],
    Object.entries(config.arms).map(([arm, a]) => [
      `${arm} (${ARMS[arm].case}, ${ARMS[arm].arm} plugin)`, a.runs, show(a.meanPassRate, 3), show(a.minPassRate, 3),
      show(a.medianCostUsd, 2), show(a.medianTurns), show(a.medianWallSeconds), show(a.costPerPerfectRun, 2),
    ]),
  );
  const runs = table(
    ["Arm", "Run", "Pass rate", "Passed / total", "Cost (USD)", "Turns", "Wall (s)", "Own tests passed", "Reason", "Notes"],
    config.runs.map((r) => [
      r.arm, r.run, show(r.score, 3), `${show(r.passed)} / ${show(r.total)}`, show(r.costUsd, 2), show(r.turns),
      show(r.wallSeconds), show(r.ownTestsPassed), r.reason ?? "-", r.notes.join("; ") || "-",
    ]),
  );
  const lost = config.lostTests.length ? config.lostTests.map((t) => `- ${t}`).join("\n") : "- none";
  return [
    `## ${name}`,
    arms,
    `Verdict: **${config.verdict}**. Flag \`build\`: ${config.flagBuild ? "yes" : "no"}.`,
    "Hidden tests that pass in a larger share of A runs than of B runs:",
    lost,
    "### Runs",
    runs,
  ].join("\n\n");
}

function markdown(summary) {
  const { verdict, note } = summary.overall;
  return [
    "# Units outcome eval",
    `effort: ${summary.effort}`,
    ...Object.entries(summary.configs).map(([name, config]) => configSection(name, config)),
    "## Overall",
    `Overall verdict: **${verdict}**.${note ? ` ${note}` : ""}`,
  ].join("\n\n") + "\n";
}

// ---- main ----

async function main() {
  const { values } = parseArgs({
    options: {
      results: { type: "string" },
      hidden: { type: "string" },
      out: { type: "string" },
      "timeout-ms": { type: "string", default: "120000" },
    },
  });
  if (!values.results || !values.hidden || !values.out) {
    throw new Error("usage: score.mjs --results <eval output dir> --hidden <dir> --out <dir> [--timeout-ms <n>]");
  }
  const timeoutMs = Number(values["timeout-ms"]);
  if (!(timeoutMs > 0)) throw new Error("--timeout-ms must be a positive number");
  const out = path.resolve(values.out);
  if (isInsideRepo(out)) throw new Error("--out is inside the repo's work tree; choose a folder outside the repo");
  const hidden = { dir: path.resolve(values.hidden) };
  hidden.files = findFiles(hidden.dir, (name) => name.endsWith(".hidden.mjs"));
  // Without explicit files, `node --test` would pick up the agent's own tests.
  if (!hidden.files.length) throw new Error("--hidden holds no *.hidden.mjs file");

  const results = readResults(path.resolve(values.results));
  const tests = await listTests(hidden, timeoutMs);
  const configs = {};
  for (const [name, entries] of Object.entries(results)) {
    const runs = [];
    for (const arm of Object.keys(ARMS)) {
      for (const [i, entry] of entries[arm].entries()) {
        runs.push(await scoreRun(entry, { arm, number: i + 1, hidden, tests, timeoutMs }));
      }
    }
    const arms = Object.fromEntries(Object.keys(ARMS).map((arm) => [arm, summarizeArm(runs.filter((r) => r.arm === arm))]));
    configs[name] = { runs, arms, ...verdictOf(arms), lostTests: lostTests(runs) };
  }

  const summary = { effort: "set, not verified", configs, overall: overallOf(configs) };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  fs.writeFileSync(path.join(out, "summary.md"), markdown(summary));
  console.log(`wrote summary.json and summary.md; overall verdict: ${summary.overall.verdict}`);
}

try {
  await main();
} catch (error) {
  console.error(`score.mjs: ${error.message}`);
  process.exitCode = 1;
}
