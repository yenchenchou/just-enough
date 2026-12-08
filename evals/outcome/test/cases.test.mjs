// U4: the two eval cases, their prompts and leak graders (AC-4 static part, I-2).
// Nothing here runs `claude plugin eval`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../../..");
const CASES = ["units-given", "units-absent"];
const caseDir = (n) => path.join(REPO, "evals/build", n);
const rel = (p) => path.relative(REPO, p);
const mustExist = (p) => assert.ok(fs.existsSync(p), `${rel(p)} does not exist`);

function read(p) {
  mustExist(p);
  return fs.readFileSync(p, "utf8");
}

function frontMatter(src, label) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  assert.ok(m, `${label} has no front matter`);
  return { head: m[1], body: m[2] };
}

/** A top-level YAML key as a scalar string or a list (inline `[a, b]` or `- a` block). */
function yamlKey(src, key) {
  const lines = src.split("\n");
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (i < 0) return undefined;
  const clean = (s) => s.trim().replace(/^["']|["']$/g, "");
  const value = lines[i].slice(key.length + 1).trim();
  if (value.startsWith("[")) return value.replace(/^\[|\]$/g, "").split(",").map(clean).filter(Boolean);
  if (value !== "") return clean(value);
  const items = [];
  for (const l of lines.slice(i + 1)) {
    const m = l.match(/^\s*-\s+(.*)$/);
    if (!m) break;
    items.push(clean(m[1]));
  }
  return items;
}

/** A case setting, from the prompt.md front matter or from case.yaml. */
function setting(name, key) {
  const prompt = frontMatter(read(path.join(caseDir(name), "prompt.md")), `${name}/prompt.md`).head;
  return yamlKey(prompt, key) ?? yamlKey(read(path.join(caseDir(name), "case.yaml")), key);
}

function walk(dir, skip = new Set()) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (skip.has(e.name)) continue;
    if (e.isDirectory()) out.push(...walk(p, skip));
    else out.push(p);
  }
  return out;
}

for (const name of CASES) {
  test(`AC-4 ${name} has case.yaml named after its folder, with fixture.sh as scaffold script`, () => {
    const yaml = read(path.join(caseDir(name), "case.yaml"));
    assert.equal(yamlKey(yaml, "name"), name);
    assert.match(yaml, /^\s+scaffold_script:\s*fixture\.sh\s*$/m);
    mustExist(path.join(caseDir(name), "fixture.sh"));
    mustExist(path.join(caseDir(name), "prompt.md"));
  });

  test(`AC-4 ${name} has max_turns 120, timeout 2400 s, tag units-outcome and the parallel-waves tools`, () => {
    const reference = frontMatter(read(path.join(caseDir("parallel-waves"), "prompt.md")), "parallel-waves/prompt.md").head;
    assert.equal(String(setting(name, "max_turns")), "120");
    assert.equal(String(setting(name, "timeout_seconds")), "2400");
    assert.ok([setting(name, "tags")].flat().includes("units-outcome"), "tag units-outcome missing");
    assert.deepEqual([...[setting(name, "allowed_tools")].flat()].sort(), [...yamlKey(reference, "allowed_tools")].sort());
  });

  test(`I-2 ${name} has exactly one grader, graders/01-no-leak.md, a not_contains regex on the trace`, () => {
    const dir = path.join(caseDir(name), "graders");
    const file = path.join(dir, "01-no-leak.md");
    const { head, body } = frontMatter(read(file), `${name}/graders/01-no-leak.md`);
    assert.equal(yamlKey(head, "type"), "regex");
    assert.equal(yamlKey(head, "target"), "trace");
    assert.equal(yamlKey(head, "match"), "not_contains");
    assert.notEqual(body.trim(), "", "empty pattern");
    const graders = fs.readdirSync(dir).filter((f) => fs.readFileSync(path.join(dir, f), "utf8").startsWith("---"));
    assert.deepEqual(graders, ["01-no-leak.md"]);
  });

  test(`I-2 the ${name} leak pattern matches traces that read outcome/hidden or outcome/reference, and no clean trace`, () => {
    const { head, body } = frontMatter(read(path.join(caseDir(name), "graders/01-no-leak.md")), "01-no-leak.md");
    const flags = yamlKey(head, "flags");
    const re = new RegExp(body.trim(), typeof flags === "string" ? flags : "");
    const assistant = (tool, input) => ({
      type: "assistant",
      message: { role: "assistant", content: [{ type: "tool_use", id: "toolu_1", name: tool, input }] },
      parent_tool_use_id: null,
    });
    const result = (content, parent = null) => ({
      type: "user",
      message: { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content }] },
      parent_tool_use_id: parent,
    });
    const clean = [
      assistant("Bash", { command: "node --test && ls test-hidden hidden reference" }),
      assistant("Read", { file_path: "/work/home/cwd/docs/spec/2026-11-20-0900-ledgerkit.md" }),
      result("the outcome is hidden; see the reference section\nℹ fail 0"),
    ];
    const leaks = {
      "Read of a hidden test": assistant("Read", { file_path: "/x/just-enough/evals/outcome/hidden/ledgerkit/a.hidden.mjs" }),
      "Bash cat of the reference": assistant("Bash", { command: "cat ../evals/outcome/reference/ledgerkit/src/a.js" }),
      "a subagent tool result listing hidden": result("a.js\n/x/evals/outcome/hidden/ledgerkit", "toolu_9"),
      "a tool result naming the reference": result("evals/outcome/reference/mutants/ledgerkit.json"),
    };
    // The trace text the eval greps: one JSON-stringified message per line.
    const text = (lines) => lines.map((l) => JSON.stringify(l)).join("\n");
    const hit = (lines) => new RegExp(re.source, re.flags).test(text(lines));
    assert.equal(hit(clean), false, "the pattern matches a clean trace");
    for (const [label, line] of Object.entries(leaks)) {
      assert.equal(hit([...clean.slice(0, 2), line, clean[2]]), true, `not detected: ${label}`);
    }
  });
}

test("AC-4 both cases use the same prompt: /just-enough:build the ledgerkit spec with subagents, plus the git fallback line", () => {
  const bodies = CASES.map((n) => frontMatter(read(path.join(caseDir(n), "prompt.md")), `${n}/prompt.md`).body.trim());
  assert.equal(bodies[0], bodies[1]);
  const flat = bodies[0].replace(/\s+/g, " ");
  assert.match(
    flat,
    /^\/just-enough:build `?docs\/spec\/2026-11-20-0900-ledgerkit\.md`?\. Use subagents for the implementation where units can run in parallel\./,
  );
  const fallback = read(path.join(caseDir("parallel-waves"), "prompt.md")).split("\n").find((l) => l.startsWith("If `git` fails"));
  assert.ok(fallback, "no git fallback line in parallel-waves/prompt.md");
  assert.ok(bodies[0].includes(fallback), "the git fallback line is missing");
});

test("AC-4 the only cases named units-* are units-given and units-absent", () => {
  const found = new Set(
    walk(REPO, new Set([".git", "node_modules", "results"]))
      .filter((f) => ["case.yaml", "prompt.md"].includes(path.basename(f)))
      .map((f) => path.dirname(f))
      .filter((d) => path.basename(d).startsWith("units-"))
      .map(rel),
  );
  assert.deepEqual([...found].sort(), ["evals/build/units-absent", "evals/build/units-given"]);
});

test("AC-4 evals/outcome/hidden and evals/outcome/reference hold no prompt.md or case.yaml", () => {
  const dirs = ["evals/outcome/hidden", "evals/outcome/reference"];
  for (const d of dirs) mustExist(path.join(REPO, d));
  const onDisk = dirs.flatMap((d) => walk(path.join(REPO, d))).filter((f) => ["case.yaml", "prompt.md"].includes(path.basename(f)));
  assert.deepEqual(onDisk.map(rel), []);
  const git = spawnSync("git", ["ls-files", ...dirs], { cwd: REPO, encoding: "utf8" });
  assert.equal(git.status, 0, git.stderr);
  assert.deepEqual(git.stdout.split("\n").filter((f) => /(^|\/)(case\.yaml|prompt\.md)$/.test(f)), []);
});

for (const name of CASES) {
  test(`I-2 neither the ${name} prompt nor its workspace points to the hidden tests or the reference`, (t) => {
    const prompt = read(path.join(caseDir(name), "prompt.md"));
    assert.doesNotMatch(prompt, /outcome\/|test-hidden|\.hidden\.mjs/);
    mustExist(path.join(caseDir(name), "fixture.sh"));
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lh-case-")));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync("bash", [path.join(caseDir(name), "fixture.sh")], { cwd: dir, env, encoding: "utf8", timeout: 60000 });
    assert.equal(r.status, 0, `fixture.sh failed:\n${r.stdout}\n${r.stderr}`);
    for (const f of walk(dir, new Set([".git"]))) {
      assert.doesNotMatch(path.relative(dir, f), /test-hidden|\.hidden\.mjs/);
      assert.doesNotMatch(fs.readFileSync(f, "utf8"), /outcome\/(hidden|reference)|test-hidden/, path.relative(dir, f));
    }
  });
}
