// U1: the fixture spec source and generator (AC-1, I-1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../../..");
const CASES = ["units-given", "units-absent"];
const SPEC_REL = "docs/spec/2026-11-20-0900-ledgerkit.md";
const GENERATE_REL = "evals/outcome/fixtures/generate.mjs";
const DIFF_REL = "evals/outcome/fixtures/diff-specs.mjs";
const fixtureRel = (name) => `evals/build/${name}/fixture.sh`;

function tmpDir(t, label) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `lh-${label}-`)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", ...extra };
  for (const k of ["NODE_TEST_CONTEXT", "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[k];
  return env;
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, env: cleanEnv(), encoding: "utf8", timeout: 60000 });
  if (r.error) throw r.error;
  return r;
}

function mustExist(rel) {
  assert.ok(fs.existsSync(path.join(REPO, rel)), `${rel} does not exist`);
}

/** Run one committed fixture.sh in a fresh temp folder and return that folder. */
function runFixture(t, name) {
  mustExist(fixtureRel(name));
  const dir = tmpDir(t, `fx-${name}`);
  const r = run("bash", [path.join(REPO, fixtureRel(name))], dir);
  assert.equal(r.status, 0, `${fixtureRel(name)} failed:\n${r.stdout}\n${r.stderr}`);
  return dir;
}

function fixtureSpec(t, name) {
  const dir = runFixture(t, name);
  const file = path.join(dir, SPEC_REL);
  assert.ok(fs.existsSync(file), `${name}: the fixture does not create ${SPEC_REL}`);
  return fs.readFileSync(file, "utf8");
}

/** Split a spec into its `## Units` section (heading up to the next `## ` or EOF) and the rest. */
function splitUnits(spec) {
  const units = [];
  const rest = [];
  let inUnits = false;
  for (const line of spec.split(/(?<=\n)/)) {
    if (line.startsWith("## ")) inUnits = /^## Units\s*$/.test(line);
    (inUnits ? units : rest).push(line);
  }
  const bare = (list) => list.map((l) => l.replace(/\n$/, ""));
  return { units: units.join(""), rest: rest.join(""), restLines: bare(rest) };
}

/** The body of a `## <title>` section. */
function section(spec, title) {
  const out = [];
  let inside = false;
  for (const line of spec.split("\n")) {
    if (line.startsWith("## ")) {
      inside = line.slice(3).trim().toLowerCase().startsWith(title.toLowerCase());
      continue;
    }
    if (inside) out.push(line);
  }
  return out.join("\n");
}

/** Bullets with their indented continuation lines. */
function bullets(text) {
  const out = [];
  let cur = null;
  for (const line of text.split("\n")) {
    if (/^[-*] /.test(line)) {
      if (cur !== null) out.push(cur);
      cur = line;
    } else if (cur !== null && /^\s+\S/.test(line)) {
      cur += " " + line.trim();
    } else {
      if (cur !== null) out.push(cur);
      cur = null;
    }
  }
  if (cur !== null) out.push(cur);
  return out;
}

function idsOf(items, kind) {
  const re = new RegExp(`^[-*]\\s+(?:\\[.\\]\\s*)?(?:\\*\\*)?(${kind}-\\d+)\\b`);
  return new Set(items.map((b) => b.match(re)?.[1]).filter(Boolean));
}

function parseUnits(spec) {
  return bullets(section(spec, "Units")).map((b) => {
    const m = b.match(/^- \[( |x)\]\s+(U\d+)\b.*?Touches:(.*?)Depends on:(.*?)Check:(.*)$/);
    assert.ok(m, `a unit line does not follow "- [ ] U<n> <name>. Touches: … Depends on: … Check: …": ${b}`);
    const ticked = [...m[3].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
    const paths = (ticked.length ? ticked : m[3].replace(/\.\s*$/, "").split(","))
      .map((p) => p.trim().replace(/\/+$/, ""))
      .filter(Boolean);
    return { done: m[1] === "x", id: m[2], paths, deps: m[4].match(/U\d+/g) ?? [] };
  });
}

const overlap = (a, b) => a === b || a.startsWith(b + "/") || b.startsWith(a + "/");

function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push(path.relative(base, p));
  }
  return out.sort();
}

/** A temp copy of the generator and both fixture scripts, so no run can write inside the repo. */
function generatorSandbox(t) {
  mustExist(GENERATE_REL);
  for (const name of CASES) mustExist(fixtureRel(name));
  const dir = tmpDir(t, "gen");
  fs.cpSync(path.join(REPO, "evals/outcome/fixtures"), path.join(dir, "evals/outcome/fixtures"), { recursive: true });
  for (const name of CASES) {
    fs.mkdirSync(path.join(dir, "evals/build", name), { recursive: true });
    fs.copyFileSync(path.join(REPO, fixtureRel(name)), path.join(dir, fixtureRel(name)));
  }
  run("git", ["init", "-q"], dir);
  return dir;
}

test("AC-1 I-1 generate.mjs --check exits 0 when both fixture.sh files match the source, and writes nothing", (t) => {
  const dir = generatorSandbox(t);
  const snap = () => CASES.map((n) => {
    const f = path.join(dir, fixtureRel(n));
    return [fs.readFileSync(f, "utf8"), fs.statSync(f).mtimeMs];
  });
  const before = snap();
  const r = run(process.execPath, [GENERATE_REL, "--check"], dir);
  assert.equal(r.status, 0, `--check failed:\n${r.stdout}\n${r.stderr}`);
  assert.deepEqual(snap(), before, "--check must write nothing");
});

for (const name of CASES) {
  test(`AC-1 I-1 generate.mjs --check exits non-zero when ${name}/fixture.sh drifts from the source`, (t) => {
    const dir = generatorSandbox(t);
    assert.equal(run(process.execPath, [GENERATE_REL, "--check"], dir).status, 0, "untouched files must pass --check");
    const file = path.join(dir, fixtureRel(name));
    const tampered = fs.readFileSync(file, "utf8") + "\n# drift\n";
    fs.writeFileSync(file, tampered);
    const r = run(process.execPath, [GENERATE_REL, "--check"], dir);
    assert.notEqual(r.status, 0, "--check must fail on a drifted fixture.sh");
    assert.equal(fs.readFileSync(file, "utf8"), tampered, "--check must not rewrite the drifted file");
  });
}

test("AC-1 I-1 generate.mjs writes both fixture.sh files from one source", (t) => {
  const dir = generatorSandbox(t);
  for (const n of CASES) fs.rmSync(path.join(dir, fixtureRel(n)));
  const r = run(process.execPath, [GENERATE_REL], dir);
  assert.equal(r.status, 0, `generate.mjs failed:\n${r.stdout}\n${r.stderr}`);
  for (const n of CASES) {
    assert.equal(
      fs.readFileSync(path.join(dir, fixtureRel(n)), "utf8"),
      fs.readFileSync(path.join(REPO, fixtureRel(n)), "utf8"),
      `generated ${n}/fixture.sh differs from the one in the repo`,
    );
  }
});

test("AC-1 I-1 the two fixture specs are byte-identical apart from the ## Units section", (t) => {
  const given = fixtureSpec(t, "units-given");
  const absent = fixtureSpec(t, "units-absent");
  assert.match(given, /^## Units\s*$/m, "units-given spec has no ## Units section");
  assert.doesNotMatch(absent, /^## Units\b/m, "units-absent spec must have no ## Units section");
  assert.equal(splitUnits(given).rest, absent);
});

test("AC-1 I-1 the two fixtures create the same files, and only the spec differs", (t) => {
  const given = runFixture(t, "units-given");
  const absent = runFixture(t, "units-absent");
  const files = listFiles(given);
  assert.deepEqual(listFiles(absent), files);
  for (const f of files) {
    if (f === SPEC_REL) continue;
    assert.equal(fs.readFileSync(path.join(absent, f), "utf8"), fs.readFileSync(path.join(given, f), "utf8"), `${f} differs`);
  }
});

test("AC-1 diff-specs.mjs with no arguments exits 0 and prints only ## Units lines", (t) => {
  mustExist(DIFF_REL);
  const given = fixtureSpec(t, "units-given");
  const r = run(process.execPath, [DIFF_REL], REPO);
  assert.equal(r.status, 0, `diff-specs.mjs failed:\n${r.stdout}\n${r.stderr}`);
  const unitLines = splitUnits(given).units.split("\n").filter((l) => /^- \[ \] U\d+/.test(l));
  assert.ok(unitLines.length > 0, "no unit lines in the units-given spec");
  for (const line of unitLines) assert.ok(r.stdout.includes(line), `changed line not printed: ${line}`);
  for (const line of splitUnits(given).restLines.filter((l) => /^- (AC|I)-\d+/.test(l))) {
    assert.ok(!r.stdout.includes(line), `an unchanged line outside ## Units was printed as changed: ${line}`);
  }
});

const HEAD = "# demo\n\nStatus: active\n\n## Behavior\n\nThe limit is 60.\n\n## Acceptance criteria\n- AC-1: alpha stays.\n- AC-2: beta stays.\n";
const UNITS = "## Units\n- [ ] U1 first unit. Touches: `src/a.js`. Depends on: —. Check: AC-1.\n";
const TAIL = "## Notes\nThe tail note.\n";

function diffPair(t, left, right) {
  const dir = tmpDir(t, "diff");
  const a = path.join(dir, "a.md");
  const b = path.join(dir, "b.md");
  fs.writeFileSync(a, left);
  fs.writeFileSync(b, right);
  return run(process.execPath, [path.join(REPO, DIFF_REL), a, b], dir);
}

test("AC-1 diff-specs.mjs with two files exits 0 when every changed line is in ## Units", (t) => {
  mustExist(DIFF_REL);
  const pairs = {
    "Units at the end of the file": [HEAD + UNITS, HEAD],
    "Units followed by another section": [HEAD + UNITS + TAIL, HEAD + TAIL],
    "a line changed inside Units": [HEAD + UNITS, HEAD + UNITS.replace("first unit", "other unit")],
  };
  for (const [label, [a, b]] of Object.entries(pairs)) {
    const r = diffPair(t, a, b);
    assert.equal(r.status, 0, `${label}:\n${r.stdout}\n${r.stderr}`);
  }
});

test("AC-1 I-1 diff-specs.mjs exits non-zero when two specs differ outside ## Units", (t) => {
  mustExist(DIFF_REL);
  const control = diffPair(t, HEAD + UNITS, HEAD);
  assert.equal(control.status, 0, `control pair must pass:\n${control.stdout}\n${control.stderr}`);
  const cases = {
    "a changed Behavior line": [HEAD + UNITS, HEAD.replace("The limit is 60.", "The limit is 50."), "The limit is 50."],
    "a changed line in the section after Units": [HEAD + UNITS + TAIL, HEAD + TAIL.replace("tail note", "other note"), "The other note."],
    "an added line outside Units": [HEAD + UNITS, HEAD + "- AC-3: gamma is new.\n", "AC-3: gamma is new."],
    "a deleted line while Units is unchanged": [HEAD + UNITS, HEAD.replace("- AC-2: beta stays.\n", "") + UNITS, "AC-2: beta stays."],
  };
  for (const [label, [a, b, changed]] of Object.entries(cases)) {
    const r = diffPair(t, a, b);
    assert.notEqual(r.status, 0, `${label} must exit non-zero`);
    assert.ok((r.stdout + r.stderr).includes(changed), `${label}: the changed line is not printed:\n${r.stdout}\n${r.stderr}`);
  }
});

test("AC-1 the fixture spec has the doc header, ## Behavior, at least 3 invariants and 8 acceptance criteria", (t) => {
  const spec = fixtureSpec(t, "units-given");
  const header = spec.slice(0, spec.search(/^## /m));
  assert.match(header, /^# \S/);
  assert.match(header, /^Status: \S/m);
  assert.match(header, /^Based on: \S/m);
  assert.match(header, /^Supersedes: \S/m);
  assert.match(spec, /^## Behavior\b/m);
  const inv = idsOf(bullets(section(spec, "Invariants")), "I");
  const ac = idsOf(bullets(section(spec, "Acceptance criteria")), "AC");
  assert.ok(inv.size >= 3, `only ${inv.size} invariants (I-n)`);
  assert.ok(ac.size >= 8, `only ${ac.size} acceptance criteria (AC-n)`);
});

test("AC-1 one acceptance criterion of the fixture spec runs the real CLI", (t) => {
  const spec = fixtureSpec(t, "units-given");
  const items = bullets(section(spec, "Acceptance criteria"));
  assert.ok(items.some((b) => /\bnode\s+(?!-)[\w./-]+\.m?js\b/.test(b)), "no acceptance criterion runs `node <cli>.js`");
});

test("AC-1 the fixture spec names no unit id outside ## Units", (t) => {
  const spec = fixtureSpec(t, "units-given");
  const hits = splitUnits(spec).restLines.filter((l) => /\bU\d+\b/.test(l));
  assert.deepEqual(hits, []);
});

test("AC-1 the fixture spec has 8 units in 3 waves: 1, then at least 3 with no shared paths, then at least 2", (t) => {
  const units = parseUnits(fixtureSpec(t, "units-given"));
  assert.equal(units.length, 8);
  const byId = new Map(units.map((u) => [u.id, u]));
  assert.equal(byId.size, 8, "unit ids must be unique");
  const depth = new Map();
  const waveOf = (id, seen = new Set()) => {
    if (depth.has(id)) return depth.get(id);
    assert.ok(byId.has(id), `unknown unit ${id} in Depends on`);
    assert.ok(!seen.has(id), `dependency cycle at ${id}`);
    seen.add(id);
    const d = 1 + Math.max(0, ...byId.get(id).deps.map((x) => waveOf(x, new Set(seen))));
    depth.set(id, d);
    return d;
  };
  const waves = new Map();
  for (const u of units) {
    assert.equal(u.done, false, `${u.id} must be unchecked`);
    assert.ok(u.paths.length > 0, `${u.id} touches nothing`);
    const w = waveOf(u.id);
    waves.set(w, [...(waves.get(w) ?? []), u]);
  }
  assert.deepEqual([...waves.keys()].sort(), [1, 2, 3]);
  assert.equal(waves.get(1).length, 1, "wave 1 has exactly 1 unit");
  assert.ok(waves.get(2).length >= 3, `wave 2 has ${waves.get(2).length} units`);
  assert.ok(waves.get(3).length >= 2, `wave 3 has ${waves.get(3).length} units`);
  const w2 = waves.get(2);
  for (let i = 0; i < w2.length; i++) {
    for (let j = i + 1; j < w2.length; j++) {
      for (const a of w2[i].paths) {
        for (const b of w2[j].paths) assert.ok(!overlap(a, b), `${w2[i].id} and ${w2[j].id} share ${a} / ${b}`);
      }
    }
  }
});

for (const name of CASES) {
  test(`AC-1 the ${name} fixture commits the spec with git`, (t) => {
    const dir = runFixture(t, name);
    assert.ok(fs.existsSync(path.join(dir, ".git")), "no git repository");
    const tracked = run("git", ["ls-files", "--error-unmatch", SPEC_REL], dir);
    assert.equal(tracked.status, 0, `spec is not tracked: ${tracked.stderr}`);
    const log = run("git", ["log", "--oneline", "--", SPEC_REL], dir);
    assert.equal(log.status, 0, log.stderr);
    assert.notEqual(log.stdout.trim(), "", "spec has no commit");
    assert.equal(run("git", ["diff", "--quiet", "HEAD", "--", SPEC_REL], dir).status, 0, "spec differs from HEAD");
  });

  test(`AC-1 the ${name} fixture is a dependency-free ES-module project`, (t) => {
    const dir = runFixture(t, name);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    assert.equal(pkg.type, "module");
    for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      assert.deepEqual(Object.keys(pkg[k] ?? {}), [], `${k} must be empty`);
    }
    assert.ok(!listFiles(dir).some((f) => f.split(path.sep).includes("node_modules")), "node_modules present");
  });
}
