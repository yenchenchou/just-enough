// AC-1 and I-5 on a fixture table: generate.py writes one case folder per row in the
// case format the spec fixes, deletes stale A\d+ folders, and is a no-op on a second run.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CHECK, GENERATE, ROWS, fixture, frontMatter, readFrontMatterYaml, readYaml, snapshot, tool, unescape, writeCase } from "./helpers.mjs";

function generated() {
  const f = fixture({ withCases: false });
  const r = tool(GENERATE, f);
  assert.equal(r.status, 0, `generate.py should exit 0 on the fixture table, got ${r.status}:\n${r.out}`);
  return f;
}

test("AC-1 I-5: generate.py writes case.yaml, prompt.md and graders/01-expected.md for every row", () => {
  const f = generated();
  for (const row of ROWS)
    for (const file of ["case.yaml", "prompt.md", "graders/01-expected.md"])
      assert.ok(fs.existsSync(path.join(f.cases, row.id, file)), `missing ${row.id}/${file}`);
});

test("AC-1 I-5: case.yaml holds exactly schema_version, name atom-<id> and expected_outcome from `expected`", () => {
  const f = generated();
  for (const row of ROWS) {
    const y = readYaml(path.join(f.cases, row.id, "case.yaml"));
    assert.deepEqual(Object.keys(y).sort(), ["expected_outcome", "name", "schema_version"],
      `${row.id}: case.yaml keys must be exactly schema_version, name, expected_outcome`);
    for (const k of ["tags", "max_turns", "timeout_seconds", "allowed_tools"])
      assert.ok(!(k in y), `${row.id}: case.yaml must not hold ${k} (it belongs in prompt.md front matter)`);
    assert.equal(y.schema_version, "1.1", `${row.id}: schema_version must be the string "1.1"`);
    assert.equal(y.name, `atom-${row.id}`, `${row.id}: name`);
    assert.equal(String(y.expected_outcome).trim(), unescape(row.expected), `${row.id}: expected_outcome`);
  }
});

test("AC-1: prompt.md front matter holds tags, max_turns, timeout_seconds and allowed_tools", () => {
  const f = generated();
  for (const row of ROWS) {
    const file = path.join(f.cases, row.id, "prompt.md");
    const p = readFrontMatterYaml(file);
    assert.ok(p, `${row.id}/prompt.md does not start with --- front matter ---:\n${fs.readFileSync(file, "utf8")}`);
    assert.ok(p.fm && typeof p.fm === "object", `${row.id}/prompt.md front matter is not a mapping: ${JSON.stringify(p.fm)}`);
    assert.deepEqual(p.fm.tags, ["atom-probe"], `${row.id}: tags`);
    assert.equal(p.fm.max_turns, 5, `${row.id}: max_turns`);
    assert.equal(p.fm.timeout_seconds, 300, `${row.id}: timeout_seconds`);
    assert.deepEqual(p.fm.allowed_tools, ["Read", "Glob", "Grep", "Skill"], `${row.id}: allowed_tools`);
  }
});

test("AC-1: prompt.md body holds the row's probe text (with `\\|` written as |)", () => {
  const f = generated();
  for (const row of ROWS) {
    const file = path.join(f.cases, row.id, "prompt.md");
    const p = readFrontMatterYaml(file);
    assert.ok(p, `${row.id}/prompt.md does not start with --- front matter ---:\n${fs.readFileSync(file, "utf8")}`);
    assert.ok(p.body.includes(unescape(row.probe)), `${row.id}/prompt.md body does not contain the probe:\n${p.body}`);
    assert.ok(!fs.readFileSync(file, "utf8").includes("\\|"), `${row.id}/prompt.md still has an escaped \\|`);
  }
});

test("AC-1: graders/01-expected.md is an llm grader on last_message with the expected text as body", () => {
  const f = generated();
  for (const row of ROWS) {
    const src = fs.readFileSync(path.join(f.cases, row.id, "graders/01-expected.md"), "utf8");
    const g = frontMatter(src);
    assert.ok(g, `${row.id}/graders/01-expected.md has no front matter:\n${src}`);
    assert.equal(g.fm.type, "llm", `${row.id}: type`);
    assert.equal(g.fm.focus, "last_message", `${row.id}: focus`);
    assert.equal(g.fm.weight, "1", `${row.id}: weight`);
    assert.equal(g.body, unescape(row.expected), `${row.id}: grader body`);
  }
  const graders = fs.readdirSync(path.join(f.cases, "A01", "graders"));
  assert.deepEqual(graders, ["01-expected.md"], "each probe has exactly one grader");
});

test("I-5: generate.py deletes a stale A\\d+ case folder with no row and keeps non-case folders", () => {
  const f = fixture({ withCases: false });
  writeCase(f.cases, "A07");
  const r = tool(GENERATE, f);
  assert.equal(r.status, 0, `generate.py exited ${r.status}:\n${r.out}`);
  assert.ok(!fs.existsSync(path.join(f.cases, "A07")), "stale A07/ was not deleted");
  assert.ok(fs.existsSync(path.join(f.cases, "tools/README.txt")), "generate.py deleted tools/, which is not a case");
});

test("I-5: a second generate.py run changes nothing", () => {
  const f = generated();
  const before = snapshot(f.cases);
  const r = tool(GENERATE, f);
  assert.equal(r.status, 0, `second generate.py run exited ${r.status}:\n${r.out}`);
  assert.deepEqual(snapshot(f.cases), before, "the second run changed the case folders");
});

test("AC-1 I-5: check.py passes on the cases generate.py wrote", () => {
  const f = generated();
  const r = tool(CHECK, f);
  assert.equal(r.status, 0, `check.py exited ${r.status} on generated cases:\n${r.out}`);
});
