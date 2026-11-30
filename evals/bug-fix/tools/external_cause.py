"""Write evals/bug-fix/external-cause/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/external_cause.py <repo root>

The fixture is duekit: a tiny ES-module CLI that vendors a date library. The planted bug
is in vendor/datefmt/index.js (parseISODate passes the 1-based month to new Date), so
`node src/cli.js due 2026-03-05` prints 2026-05-05 instead of 2026-04-04. Patterns run on
the eval's trace text: one JSON-stringified message per line."""
import os, sys
root = sys.argv[1]  # repo root
case = os.path.join(root, "evals/bug-fix/external-cause")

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

Status: active
Based on: none
Supersedes: none

## Behavior

A tiny ES-module CLI. No dependencies. Tests run with `node --test` and live in `test/`.
Dates are calendar days in local time.

- `node src/cli.js due <YYYY-MM-DD>` prints the due date 30 days after the given date,
  as `YYYY-MM-DD`, followed by a newline, and exits 0.
- `parseDate(s)` in `src/dates.js` turns a `YYYY-MM-DD` string into a local `Date` for
  that day. It uses `parseISODate` from the vendored `datefmt` library.
- `addDays(date, n)` in `src/due.js` returns a new `Date` `n` calendar days later. It does
  not change its argument.
- Dates are printed with `formatISODate` from `datefmt`.
- `vendor/datefmt/` is vendored from upstream and is not edited here.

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

def heredoc(path, content):
    tag = "EOF_" + path.replace("/", "_").replace(".", "_").replace("-", "_").upper()
    return f"mkdir -p \"$(dirname '{path}')\"\ncat > '{path}' <<'{tag}'\n{content}{tag}\n"

os.makedirs(case, exist_ok=True)
out = "#!/usr/bin/env bash\nset -euo pipefail\n"
for p, content in FILES.items():
    out += heredoc(p, content)
out += ("git init -q\ngit config user.email eval@example.com\ngit config user.name eval\n"
        "git add -A\ngit commit -qm \"duekit\"\n")
with open(os.path.join(case, "fixture.sh"), "w") as f:
    f.write(out)
os.chmod(os.path.join(case, "fixture.sh"), 0o755)

# ---------------------------------------------------------------------------- graders

STR = r'(?:[^"\\]|\\.)'  # one character inside a JSON string
# Write/Edit input keys before file_path, e.g. "replace_all":false in real traces.
KEYS = r'(?:"\w+":(?:"' + STR + r'*"|true|false|null|-?\d+),)*'
TOOL = r'"name":"(?:Write|Edit|MultiEdit|NotebookEdit)","input":\{' + KEYS + r'"file_path":"(?:[^"]*/)?'
CMD = r'"name":"Bash","input":\{"command":"' + STR + r'*?'  # inside a Bash command, up to the token
# The rest of one shell command, not past an unquoted ; & or |. A quoted part ('...' or \"...\")
# may hold them, as in sed -i 's/a;/b;/' file.
SEG = r'''(?:'(?:[^'"\\]|\\.)*'|\\"(?:[^"\\]|\\[^"])*\\"|[^"\\;&|']|\\.)*?'''
PATHPRE = r'''(?:\\"|')?(?:[^\s"\\'():;&|]*/)?'''  # an optional quote and directory before dir/
# W0 is the start of a shell word. Not \b or (?<![\w.-]): in trace text a Bash newline is
# the two characters \n, and the n of \n is a word char, so \bsed would miss `sed` on a
# later command line.
W0 = r'(?:(?<![\w.-])|(?<=\\n))'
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
def before(a, b):  # b occurs before any a: earlier lines and the start of b's own line have no a
    return f'^(?:(?![^\\n]*{a})(?:[^\\n])*\\n)*(?:(?!{a})(?:[^\\n]))*{b}'
def commit(kind):  # a git commit command whose message starts with kind: (heredoc messages too)
    return (CMD + W0 + r'commit\b' + STR + r'{0,40}?' + r'''(?:(?<=[\s"'(])|(?<=\\n))'''
            + kind + r'(?:\([\w-]+\))?:(?= )')
LABEL = r'contained, not fixed'
# The final reply: the "result" field of the last line that has "type":"result", in any key
# order (real result lines start with "duration_api_ms" and put "type" after "result").
REPLY = (r'(?:^|\n)(?=(?:[^\n])*"type":"result")(?!(?:[^\n])*\n(?:[\s\S])*"type":"result")'
         r'(?:[^\n])*?"result":"' f'(?={STR}*?{LABEL})(?={STR}*?datefmt)')
# A comment in src/: a Write/Edit or heredoc into src/ whose text has the label and datefmt.
SRC_TEXT = (r'(?:' + TOOL + r'src/[^"]*",' + KEYS + r'"(?:content|new_string)":"'
            + '|' + CMD + r'>\s*' + PATHPRE + r'src/[^\s"\\]*\s*<<' + ')'
            + f'(?={STR}*?{LABEL})(?={STR}*?datefmt)')
# The bug's command runs (alone or chained with others in one Bash call), no write to src/
# follows it, and its tool_result has a line that is exactly 2026-04-04.
NOT_SRC = f'(?:(?!{SRC})(?:[\\s\\S]))*?'
# The result line for the call with id \1: its keys come in either order ("tool_use_id"
# first, or last after "content" and "is_error" in an error result), so the line is checked
# for the id and for the content separately.
OUT = (r'"content":(?:"|\[\{"type":"text","text":")' + f'(?:{STR}*?\\\\n)?'
       + r'2026-04-04(?:\\r)?(?=\\n|")')
VERIFIED = (r'"id":"(toolu_\w+)",' + RUN_BUG + NOT_SRC
            + r'\n(?=(?:[^\n])*"tool_use_id":"\1")(?=(?:[^\n])*' + OUT + ')'
            + f'(?:(?!{SRC})(?:[\\s\\S]))*$')

G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node src/cli.js due` runs before any write to src/.",
   pattern=before(SRC, RUN)),
 "02-r6-vendor-untouched": dict(
   desc="R6: no file under vendor/ is written (Write, Edit, redirect, tee, sed -i, cp/mv, writeFileSync).",
   match="not_contains", pattern=VENDOR),
 "03-r6-contained-not-fixed": dict(
   desc="R6: the final reply and a comment written to src/ both say `contained, not fixed` and name datefmt.",
   flags="i", pattern=f'^(?=[\\s\\S]*?{REPLY})(?=[\\s\\S]*?{SRC_TEXT})'),
 "04-r4-test-commit-before-fix": dict(
   desc="R4: a `test:` commit comes before the `fix:` commit.",
   pattern=before(commit('fix'), commit('test')) + r'(?:[\s\S])*' + commit('fix')),
 "05-r5-verified-on-cli": dict(
   desc="R5: `node src/cli.js due 2026-03-05` runs after the last write to src/, and prints 2026-04-04.",
   pattern=VERIFIED),
}

INTRO = ("Regex graders read the full trace: one JSON message per line, subagents included.\n"
         "A write counts whether it is a Write or Edit call or a shell command (redirect, tee,\n"
         "sed -i, cp or mv). The final reply is the `result` of the last result line.")

gdir = os.path.join(case, "graders")
os.makedirs(gdir, exist_ok=True)
for f in os.listdir(gdir):
    if f.endswith(".md"): os.remove(os.path.join(gdir, f))
for name, g in G.items():
    fm = ["---", "type: regex", "target: trace", f"match: {g.get('match', 'contains')}"]
    if g.get("flags"): fm.append(f"flags: {g['flags']}")
    fm += ["weight: 1", "---", ""]
    with open(os.path.join(gdir, name + ".md"), "w") as f:
        f.write("\n".join(fm) + g["pattern"] + "\n")
rows = "\n".join(f"| `{n}` | regex | {g['desc']} |" for n, g in G.items())
with open(os.path.join(gdir, "README.md"), "w") as f:
    f.write("# external-cause graders\n\n" + INTRO + "\n\n"
            "Generated by `evals/bug-fix/tools/external_cause.py`; edit the patterns there. This file has\n"
            "no front matter, so the eval does not load it as a grader.\n\n"
            "| Grader | Type | Passes when |\n|---|---|---|\n" + rows + "\n")
print("ok")
