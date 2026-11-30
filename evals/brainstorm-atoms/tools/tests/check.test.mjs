// AC-1, I-2 and I-5 on fixtures: check.py passes when every instruction line maps to a
// row and rows and case folders agree one to one, and fails naming each kind of gap.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CHECK, INSTRUCTION_LINES, ROWS, fixture, names, tool, writeCase } from "./helpers.mjs";

const withLines = (id, lines) => ROWS.map(r => (r.id === id ? { ...r, lines } : r));

test("AC-1 I-2 I-5: check.py exits 0 when every instruction line maps to a row and every row has its case", () => {
  const f = fixture();
  const r = tool(CHECK, f);
  assert.equal(r.status, 0, `check.py should exit 0 on a complete fixture, got ${r.status}:\n${r.out}`);
});

test("I-2: frontmatter, blank lines, headings and code fences need no row", () => {
  // The fixture rows map only the instruction lines; 1-7, 10-12, 15, 17 and 19 have no row.
  const mapped = new Set(ROWS.flatMap(r => r.lines.split(",").flatMap(p => {
    const [a, b = a] = p.trim().split("-").map(Number);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  })));
  assert.deepEqual([...mapped].sort((a, b) => a - b), INSTRUCTION_LINES, "fixture rows should map exactly the instruction lines");
  const r = tool(CHECK, fixture());
  assert.equal(r.status, 0, `check.py should not ask for rows for non-instruction lines, got ${r.status}:\n${r.out}`);
});

test("I-2: line ranges like `13-14, 16` parse (14, inside the range, counts as mapped)", () => {
  // Only A02 (`13-14, 16`) covers 14 and 16; if the range or the list does not parse, one is unmapped.
  const r = tool(CHECK, fixture());
  assert.equal(r.status, 0, `check.py exited ${r.status}; \`13-14, 16\` may not parse:\n${r.out}`);
});

test("I-2: `\\|` inside a cell does not split a column", () => {
  // A02's atom, probe and expected cells hold `\|`. A naive split would give the row 11 cells.
  const r = tool(CHECK, fixture());
  assert.equal(r.status, 0, `check.py exited ${r.status} on a row with \\| in its cells:\n${r.out}`);
});

test("AC-1 I-2: check.py exits 1 and names an unmapped instruction line", () => {
  const f = fixture({ rows: withLines("A02", "13, 16") });
  const r = tool(CHECK, f);
  assert.equal(r.status, 1, `check.py should exit 1 when line 14 is unmapped, got ${r.status}:\n${r.out}`);
  assert.ok(names(r.out, "14"), `check.py output does not name line 14:\n${r.out}`);
});

test("AC-1 I-2: a line inside a code block is an instruction line (unmapped line 18 fails)", () => {
  const f = fixture({ rows: withLines("A03", "16") });
  const r = tool(CHECK, f);
  assert.equal(r.status, 1, `check.py should exit 1 when code-block line 18 is unmapped, got ${r.status}:\n${r.out}`);
  assert.ok(names(r.out, "18"), `check.py output does not name line 18:\n${r.out}`);
});

test("AC-1 I-5: check.py exits 1 and names a row id that has no case folder", () => {
  const f = fixture({ caseIds: ["A01", "A03"] });
  const r = tool(CHECK, f);
  assert.equal(r.status, 1, `check.py should exit 1 when A02 has no case, got ${r.status}:\n${r.out}`);
  assert.ok(names(r.out, "A02"), `check.py output does not name A02:\n${r.out}`);
});

test("AC-1 I-5: check.py exits 1 and names a case folder that has no row", () => {
  const f = fixture();
  writeCase(f.cases, "A04");
  const r = tool(CHECK, f);
  assert.equal(r.status, 1, `check.py should exit 1 when case A04 has no row, got ${r.status}:\n${r.out}`);
  assert.ok(names(r.out, "A04"), `check.py output does not name A04:\n${r.out}`);
});

test("AC-1 I-5: check.py exits 1 when a case.yaml's name is not atom-<id>", () => {
  const f = fixture();
  fs.rmSync(path.join(f.cases, "A02"), { recursive: true });
  writeCase(f.cases, "A02", "atom-A03");
  const r = tool(CHECK, f);
  assert.equal(r.status, 1, `check.py should exit 1 when A02/case.yaml has name atom-A03, got ${r.status}:\n${r.out}`);
  assert.ok(names(r.out, "A02"), `check.py output does not name A02:\n${r.out}`);
});

test("AC-1 I-5: a non-case folder (tools/) in the cases dir is not a case with no row", () => {
  const f = fixture();
  assert.ok(fs.existsSync(path.join(f.cases, "tools")));
  const r = tool(CHECK, f);
  assert.equal(r.status, 0, `check.py should ignore tools/, got ${r.status}:\n${r.out}`);
  assert.ok(!names(r.out, "tools"), `check.py reports tools/ as a case:\n${r.out}`);
});
