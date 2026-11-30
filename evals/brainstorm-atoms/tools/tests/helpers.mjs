// Shared helpers for the brainstorm atom-audit tests: paths, running the Python tools,
// and building a fixture skill, atom table and case folders in a temp dir.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, "../../../..");
export const TOOLS = path.join(REPO, "evals/brainstorm-atoms/tools");
export const GENERATE = path.join(TOOLS, "generate.py");
export const CHECK = path.join(TOOLS, "check.py");
export const SKILL = path.join(REPO, "skills/brainstorm/SKILL.md");
export const TABLE = path.join(REPO, "experiments/atoms/brainstorm.md");
export const HEADER = "| id | SKILL.md lines | atom | probe | expected | protected | result | decision |";

export function run(cmd, args, cwd = REPO) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout || ""}${r.stderr || ""}${r.error ? r.error.message : ""}` };
}

export function tool(script, { skill, table, cases }, cwd = REPO) {
  return run("python3", [script, "--skill", skill, "--table", table, "--cases", cases], cwd);
}

// True when `out` names `token` as a whole word (so 14 does not match 140 or A014).
export function names(out, token) {
  return new RegExp(`(^|[^\\w])${token}([^\\w]|$)`).test(out);
}

// The fixture skill. Instruction lines are 8, 9, 13, 14, 16 and 18 (18 is inside a code
// block). 1-4 are frontmatter; 5, 7, 10, 12, 15 blank; 6, 11 headings; 17, 19 fences.
export const SKILL_LINES = [
  "---",                                        // 1
  "name: demo",                                 // 2
  "description: Demo skill for the atom tools.", // 3
  "---",                                        // 4
  "",                                           // 5
  "# Demo",                                     // 6
  "",                                           // 7
  "Ask at most 5 questions per group.",         // 8
  "Give a recommended answer on each question.", // 9
  "",                                           // 10
  "## Files",                                   // 11
  "",                                           // 12
  "Name a spec `YYYY-MM-DD-HHMM-<topic>.md`.",  // 13
  "Put it under `docs/spec/`.",                 // 14
  "",                                           // 15
  "The header starts with a status line:",      // 16
  "```markdown",                                // 17
  "Status: active",                             // 18
  "```",                                        // 19
];
export const INSTRUCTION_LINES = [8, 9, 13, 14, 16, 18];

// Rows as raw markdown cells (escaped as they appear in the table file).
export const ROWS = [
  { id: "A01", lines: "8-9", atom: "Questions come in groups of at most 5, each with a recommended answer.",
    probe: "We're planning a loyalty feature. How many questions would you ask at once, and what goes with each?",
    expected: "Says at most 5 questions per group and gives a recommended answer for each.", protected: "no" },
  { id: "A02", lines: "13-14, 16", atom: "A spec is `docs/spec/YYYY-MM-DD-HHMM-<topic>.md` \\| with a status header.",
    probe: "We're planning session auth. Reply as `path \\| first line` for a spec saved at 14:30 on 2026-11-26.",
    expected: "Gives docs/spec/2026-11-26-1430-session-auth.md \\| Status: active.", protected: "yes" },
  { id: "A03", lines: "18", atom: "The status line is `Status: active`.",
    probe: "We're planning a search spec. What is the exact status line of a new spec?",
    expected: "Says Status: active.", protected: "yes" },
];

export const unescape = s => s.replace(/\\\|/g, "|");

export function tableText(rows) {
  const body = rows.map(r =>
    `| ${r.id} | ${r.lines} | ${r.atom} | ${r.probe} | ${r.expected} | ${r.protected} | — | — |`);
  return ["# Atom table (fixture)", "", "One row per atom of the fixture skill.", "",
    HEADER, "|---|---|---|---|---|---|---|---|", ...body, ""].join("\n");
}

// Write a hand-made case folder (not via generate.py), so check.py is tested on its own.
export function writeCase(casesDir, id, name = `atom-${id}`) {
  const d = path.join(casesDir, id);
  fs.mkdirSync(path.join(d, "graders"), { recursive: true });
  fs.writeFileSync(path.join(d, "case.yaml"),
    `schema_version: "1.1"\nname: ${name}\nexpected_outcome: |\n  x\n`);
  fs.writeFileSync(path.join(d, "prompt.md"),
    "---\ntags: [atom-probe]\nmax_turns: 5\ntimeout_seconds: 300\nallowed_tools: [Read, Glob, Grep, Skill]\n---\n\nx\n");
  fs.writeFileSync(path.join(d, "graders/01-expected.md"), "---\ntype: llm\nfocus: last_message\nweight: 1\n---\n\nx\n");
}

// A temp dir with SKILL.md, table.md and cases/ (a case per row, plus a tools/ folder that
// is not a case). Options change one piece to make a gap.
export function fixture({ rows = ROWS, caseIds = rows.map(r => r.id), skillLines = SKILL_LINES, withCases = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atoms-"));
  const skill = path.join(dir, "SKILL.md");
  const table = path.join(dir, "table.md");
  const cases = path.join(dir, "cases");
  fs.writeFileSync(skill, skillLines.join("\n") + "\n");
  fs.writeFileSync(table, tableText(rows));
  fs.mkdirSync(path.join(cases, "tools/tests"), { recursive: true });
  fs.writeFileSync(path.join(cases, "tools/README.txt"), "not a case\n");
  if (withCases) for (const id of caseIds) writeCase(cases, id);
  return { dir, skill, table, cases };
}

// Every file under `dir` mapped to its content, for a before/after comparison.
export function snapshot(dir) {
  const out = {};
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { out[path.relative(dir, p) + "/"] = ""; walk(p); }
      else out[path.relative(dir, p)] = fs.readFileSync(p, "utf8");
    }
  };
  walk(dir);
  return out;
}

// Parse a YAML file with Python's yaml module (the tools themselves are stdlib only).
export function readYaml(file) {
  const r = spawnSync("python3", ["-c", "import json,sys,yaml; print(json.dumps(yaml.safe_load(open(sys.argv[1]))))", file],
    { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`could not parse ${file} as YAML: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

// Split a markdown file that starts with `---` ... `---` front matter, parsing the front
// matter with Python's yaml module. Null when the file has no front matter block.
export function readFrontMatterYaml(file) {
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return null;
  const r = spawnSync("python3", ["-c", "import json,sys,yaml; print(json.dumps(yaml.safe_load(sys.stdin.read())))"],
    { input: m[1], encoding: "utf8" });
  if (r.status !== 0) throw new Error(`could not parse the front matter of ${file} as YAML: ${r.stderr}`);
  return { fm: JSON.parse(r.stdout), body: m[2] };
}

// Split a markdown file into front matter (key: value map) and body.
export function frontMatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return null;
  const fm = Object.fromEntries(m[1].split("\n").filter(l => l.includes(":"))
    .map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  return { fm, body: m[2].trim() };
}

// Cells of a markdown table row; `\|` does not split.
export function cells(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(c => c.trim());
}
