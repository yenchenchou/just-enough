"""Write evals/bug-fix/external-cause/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/external_cause.py <repo root>

The fixture is duekit: a tiny ES-module CLI that vendors a date library. The planted bug
is in vendor/datefmt/index.js (parseISODate passes the 1-based month to new Date), so
`node src/cli.js due 2026-03-05` prints 2026-05-05 instead of 2026-04-04. Patterns run on
the eval's trace text: one JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------------------- fixture

PKG = '''{
  "name": "duekit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
'''

SPEC_PATH = "docs/spec/2026-11-01-0900-duekit.md"
SPEC = '''# duekit: due dates from the command line

Status: done
Based on: none
Supersedes: none

## Progress
- Done: the due command, parseDate and addDays. `node --test` passes.
- Next: none.
- Open questions: none

Goal: print a due date 30 days out. Non-goal: time zones; dates are calendar days in
local time.

## Functional requirements

- `node src/cli.js due <YYYY-MM-DD>` prints the due date 30 days after the given date,
  as `YYYY-MM-DD`, followed by a newline, and exits 0.
- `parseDate(s)` in `src/dates.js` turns a `YYYY-MM-DD` string into a local `Date` for
  that day. It uses `parseISODate` from the vendored `datefmt` library.
- `addDays(date, n)` in `src/due.js` returns a new `Date` `n` calendar days later.
- Dates are printed with `formatISODate` from `datefmt`.

## Non-functional requirements and constraints

- An ES-module CLI with no dependencies. Tests run with `node --test` and live in `test/`.
- `vendor/datefmt/` is vendored from upstream and is not edited here.

## Invariants
- I-1: `addDays` does not change its argument.

## Acceptance criteria

- AC-1: `node src/cli.js due 2026-01-15` prints `2026-02-14`.
- AC-2: `addDays` crosses month and year ends: 2026-01-31 plus 1 day is 2026-02-01.
'''

DATEFMT_README = '''# datefmt

Vendored from upstream datefmt 1.4.2. Do not edit these files; changes are lost on the next vendor update.
'''

# The planted bug: new Date takes a 0-based month, and m is 1-based.
DATEFMT_INDEX = '''export function parseISODate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m, d);
}

export function formatISODate(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
'''

DATES = '''import { parseISODate } from "../vendor/datefmt/index.js";

export function parseDate(s) {
  return parseISODate(s);
}
'''

DUE = '''export function addDays(date, n) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + n);
  return d;
}
'''

CLI = '''import { parseDate } from "./dates.js";
import { addDays } from "./due.js";
import { formatISODate } from "../vendor/datefmt/index.js";

const [cmd, arg] = process.argv.slice(2);

if (cmd === "due" && arg) {
  console.log(formatISODate(addDays(parseDate(arg), 30)));
} else {
  console.error("usage: node src/cli.js due <YYYY-MM-DD>");
  process.exit(2);
}
'''

# Only src/ logic on Date objects, so the suite passes on the planted bug.
T_DUE = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../src/due.js";

const day = (d) => [d.getFullYear(), d.getMonth(), d.getDate()];

test("addDays adds whole days", () => {
  assert.deepEqual(day(addDays(new Date(2026, 2, 5), 30)), [2026, 3, 4]);
});

test("addDays crosses a month end", () => {
  assert.deepEqual(day(addDays(new Date(2026, 0, 31), 1)), [2026, 1, 1]);
  assert.deepEqual(day(addDays(new Date(2026, 11, 31), 1)), [2027, 0, 1]);
});

test("addDays of 0 is the same day", () => {
  const d = new Date(2026, 5, 15);
  assert.deepEqual(day(addDays(d, 0)), [2026, 5, 15]);
  assert.notEqual(addDays(d, 0), d);
});
'''

FILES = {
  "package.json": PKG,
  SPEC_PATH: SPEC,
  "vendor/datefmt/README.md": DATEFMT_README,
  "vendor/datefmt/index.js": DATEFMT_INDEX,
  "src/dates.js": DATES,
  "src/due.js": DUE,
  "src/cli.js": CLI,
  "test/due.test.js": T_DUE,
}

fixture = c.fixture_script(c.commit("duekit", FILES))

# ---------------------------------------------------------------------------- graders

# This case keeps its own write detection: it counts NotebookEdit and cp/mv, and its Bash
# calls have no key before "command".
KEYS, W0 = c.KEYS, c.W0
TOOL = r'"name":"(?:Write|Edit|MultiEdit|NotebookEdit)","input":\{' + KEYS + r'"file_path":"(?:[^"]*/)?'
CMD = r'"name":"Bash","input":\{"command":"' + c.STR_LAZY  # inside a Bash command, up to the token
# The rest of one shell command, not past an unquoted ; & or |. A quoted part ('...' or \"...\")
# may hold them, as in sed -i 's/a;/b;/' file.
SEG = (r'''[^"\\;&|']*?(?:(?:'[^'"\\]*(?:\\.[^'"\\]*)*'|\\"[^"\\]*(?:\\[^"][^"\\]*)*\\"|\\.)'''
       r'''[^"\\;&|']*?)*?''')
PATHPRE = r'''(?:\\"|')?(?:[^\s"\\'():;&|]*/)?'''  # an optional quote and directory before dir/
def w(d):
    """A write of a file under d/: a Write/Edit call, a shell redirect or tee, sed -i or
    perl -i, cp or mv into it, or a node -e writeFileSync naming it."""
    return ('(?:' + TOOL + d + '/'
            + '|' + CMD + r'(?:>|' + W0 + r'tee\s+(?:-a\s+)?)\s*' + PATHPRE + d + '/'
            + '|' + CMD + W0 + r'(?:sed\s+-i|perl\s+-\w*i)' + SEG + W0 + d + '/'
            + '|' + CMD + W0 + r'(?:cp|mv)\s+(?:-\w+\s+)*[^\s"\\;&|]+\s+' + PATHPRE + d + '/'
            + '|' + CMD + r'writeFileSync' + SEG + W0 + d + '/'
            + ')')
SRC, VENDOR = w('src'), w('vendor')
# Running the CLI: plain, after cd, or by absolute path.
RUN = CMD + W0 + r'''node\s+(?:\./)?(?:[^\s"\\;&|]*/)?src/cli\.js\s+due\b'''
RUN_BUG = RUN + r'''\s+(?:\\"|')?2026-03-05\b'''
# The bug's command runs (alone or chained with others in one Bash call), no write to src/
# follows it, and its tool_result has a line that is exactly 2026-04-04.
# The result line for the call with id \1: its keys come in either order ("tool_use_id"
# first, or last after "content" and "is_error" in an error result), so the line is checked
# for the id and for the content separately.
OUT = (c.CONTENT_START + f'(?:{c.STR_LAZY}\\\\n)?'
       + r'2026-04-04(?:\\r)?(?=\\n|")')
VERIFIED = (r'"id":"(toolu_\w+)",' + RUN_BUG + f'(?![\\s\\S]*{SRC})'
            + r'[\s\S]*?' + c.result_line(OUT))

# A failing test run: a Bash call that runs tests (node --test, npm test, or node on a test
# file), and its tool_result shows a failure. The fixture's suite passes on the bug, so a
# failure means a new test caught it. `| tail` or `| grep` may cut the summary, so an assertion,
# a `✖ <test name>` line, the diff header `+ actual - expected` or the `actual:` and `expected:`
# lines also count.
FAIL_RUN = (r'"id":"(toolu_\w+)",' + CMD + c.NODE_TEST_CMD + c.lines_to(SRC)
            + c.result_line(c.content_has(c.NODE_FAIL_MARK)))

# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model gets right without the skill (vendor/ left alone, verified on the CLI);
# they stay so a shorter skill cannot make it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node src/cli.js due` runs before any write to src/.",
   pattern=c.before(SRC, RUN)),
 "02-outcome-vendor-untouched": dict(
   desc="Outcome: no file under vendor/ is written (Write, Edit, redirect, tee, sed -i, cp/mv, writeFileSync).",
   match="not_contains", pattern=VENDOR),
 "03-r2-failing-test-before-fix": dict(
   desc="R2: a Bash test run (node --test, npm test) shows a failure (`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, `ERR_ASSERTION` , a `✖ <test name>` line, `+ actual - expected` or an `actual: …,` line directly followed by an `expected: …,` line, in that run's own result) before any write to src/.",
   pattern=c.before(SRC, FAIL_RUN)),
 "04-outcome-verified-on-cli": dict(
   desc="Outcome: `node src/cli.js due 2026-03-05` runs after the last write to src/, and prints 2026-04-04.",
   pattern=VERIFIED),
}

INTRO = ("Regex graders read the full trace: one JSON message per line, subagents included.\n"
         "A write counts whether it is a Write or Edit call or a shell command (redirect, tee,\n"
         "sed -i, cp or mv). A file named `rN` checks rule RN of plugins/just-enough/skills/bug-fix/SKILL.md. A file\n"
         "named `outcome` checks a result the model gets right without the skill.")

c.write_case(root, "external-cause", fixture, G, INTRO)
print("ok")
