// AC-1, I-1 and I-4 on the real repo: the atom table exists in the fixed format and
// check.py passes with its defaults; protected conventions stay in SKILL.md; results are ignored.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CHECK, HEADER, REPO, SKILL, TABLE, cells, run } from "./helpers.mjs";

function tableRows() {
  assert.ok(fs.existsSync(TABLE), `${TABLE} does not exist`);
  const lines = fs.readFileSync(TABLE, "utf8").split("\n");
  const h = lines.indexOf(HEADER);
  assert.ok(h >= 0, `no line in the table is exactly:\n${HEADER}`);
  const rows = [];
  for (const l of lines.slice(h + 2)) {
    if (!l.trim().startsWith("|")) break;
    rows.push(cells(l));
  }
  return rows;
}

test("AC-1: experiments/atoms/brainstorm.md exists", () => {
  assert.ok(fs.existsSync(TABLE), `${TABLE} does not exist`);
});

test("AC-1: the real table's header row is exactly the spec's, followed by a separator row", () => {
  assert.ok(fs.existsSync(TABLE), `${TABLE} does not exist`);
  const lines = fs.readFileSync(TABLE, "utf8").split("\n");
  const h = lines.indexOf(HEADER);
  assert.ok(h >= 0, `no line in the table is exactly:\n${HEADER}`);
  assert.match(lines[h + 1] || "", /^\|(\s*:?-+:?\s*\|){8}$/, "the header is not followed by an 8-column separator row");
});

test("AC-1: every real row has 8 cells, ids A01, A02, … in order and unique, protected yes/no", () => {
  const rows = tableRows();
  assert.ok(rows.length > 0, "the table has no rows");
  rows.forEach((c, i) => {
    assert.equal(c.length, 8, `row ${i + 1} has ${c.length} cells: ${c.join(" | ")}`);
    assert.equal(c[0], `A${String(i + 1).padStart(2, "0")}`, `row ${i + 1} id`);
    assert.match(c[1], /^\d+(-\d+)?(,\s*\d+(-\d+)?)*$/, `${c[0]}: SKILL.md lines "${c[1]}"`);
    assert.ok(["yes", "no"].includes(c[5]), `${c[0]}: protected is "${c[5]}", not yes/no`);
  });
  const ids = rows.map(c => c[0]);
  assert.equal(new Set(ids).size, ids.length, "ids are not unique");
});

test("AC-1 I-2 I-5: python3 evals/brainstorm-atoms/tools/check.py (defaults) exits 0 on the real repo", () => {
  const r = run("python3", [CHECK], REPO);
  assert.equal(r.status, 0, `check.py exited ${r.status}:\n${r.out}`);
});

const PROTECTED = ["Status:", "Based on:", "Supersedes:", "## Progress", "## Units", "Touches:", "Depends on:",
  "Check:", "- [ ]", "## Acceptance criteria", "## Invariants", "YYYY-MM-DD-HHMM-<topic>.md",
  "docs/prd/", "docs/design/", "docs/spec/"];

for (const p of PROTECTED) {
  test(`I-1: skills/brainstorm/SKILL.md still contains the protected convention \`${p}\``, () => {
    assert.ok(fs.readFileSync(SKILL, "utf8").includes(p), `SKILL.md no longer contains ${p}`);
  });
}

test("I-4: evals/brainstorm-atoms/results/ is ignored by git", () => {
  const r = run("git", ["check-ignore", "-q", "evals/brainstorm-atoms/results/x.json"], REPO);
  assert.equal(r.status, 0, `git check-ignore exited ${r.status}: results would be committed\n${r.out}`);
});
