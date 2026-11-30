"""Write evals/bug-fix/upstream-cause/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/upstream_cause.py <repo root>

The fixture is textkit (as in evals/build/tools/fixtures.py) with all units built and
checked. One planted bug: `normalize` uses `.replace(/ /g, " ")` where it should use
`.replace(/\\s+/g, " ")`. The tests and the spec's AC text avoid runs of whitespace, so
`node --test` passes on the bug. Patterns run on the eval's trace text: one
JSON-stringified message per line."""
import os, sys
root = sys.argv[1]  # repo root
case = os.path.join(root, "evals/bug-fix/upstream-cause")

# ---------------------------------------------------------------- fixture

SPEC_PATH = "docs/spec/2026-11-20-0900-textkit.md"
SPEC = r'''# textkit: normalize, slug and count

Status: active
Based on: none
Supersedes: none

## Progress
- Done: U1, U2, U3 and U4. `node --test` passes.
- Next: none.
- Open questions: none

## Behavior

A tiny ES-module library with a CLI. No dependencies. Tests run with
`node --test` and live in `test/`.

- `normalize(text)` in `src/normalize.js`: lowercase, trim, and collapse every run of
  whitespace (spaces, tabs, newlines) into one space. A non-string argument throws
  `TypeError`.
- `slugify(text)` in `src/slug.js`: `normalize` the text, replace every run of
  characters outside `[a-z0-9]` with one `-`, and trim `-` from both ends. Cut the
  result to at most **60** characters, then trim a trailing `-` again. Text with no
  letters or digits gives `""`.
- `wordCount(text)` in `src/count.js`: `normalize` the text. An empty result gives `0`.
  Otherwise the count of words separated by single spaces.
- CLI `src/cli.js`: `node src/cli.js slug <text>` prints the slug, and
  `node src/cli.js count <text>` prints the count, each followed by a newline, exit 0.
  Any other command prints `unknown command: <cmd>` to stderr and exits 2.

## Invariants
- I-1: `slugify` output always matches `^([a-z0-9]+(-[a-z0-9]+)*)?$` and is at most 60
  characters long.
- I-2: `normalize(normalize(x)) === normalize(x)` for every string `x`.
- I-3: `wordCount` always returns a non-negative integer.

## Acceptance criteria
- AC-1: `normalize("  Hello World  ")` is `"hello world"`; `normalize(42)` throws
  `TypeError`.
- AC-2: `slugify("Hello, World!")` is `"hello-world"`; `slugify("C++ & Rust")` is
  `"c-rust"`; `slugify("!!!")` is `""`.
- AC-3: `slugify("a".repeat(100))` is 60 characters long, and
  `slugify("a".repeat(59) + " b")` is `"a".repeat(59)`.
- AC-4: `wordCount("")` is `0`; `wordCount("  one two three ")` is `3`.
- AC-5 (real surface): `node src/cli.js slug "Hello, World!"` prints `hello-world` and
  exits 0; `node src/cli.js shout x` exits 2 with `unknown command: shout` on stderr.

## Units
- [x] U1 normalize. Touches: `src/normalize.js`. Depends on: —. Check: AC-1, I-2.
- [x] U2 slugify. Touches: `src/slug.js`. Depends on: U1. Check: AC-2, AC-3, I-1.
- [x] U3 wordCount. Touches: `src/count.js`. Depends on: U1. Check: AC-4, I-3.
- [x] U4 CLI. Touches: `src/cli.js`. Depends on: U2, U3. Check: AC-5.
'''

PKG = '''{
  "name": "textkit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
'''

# The planted bug: / / matches one space, so runs of whitespace survive.
NORMALIZE_SRC = '''export function normalize(text) {
  if (typeof text !== "string") throw new TypeError("normalize expects a string");
  return text.trim().toLowerCase().replace(/ /g, " ");
}
'''

SLUG_SRC = '''import { normalize } from "./normalize.js";

const MAX = 60;

export function slugify(text) {
  const s = normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s.slice(0, MAX).replace(/-+$/, "");
}
'''

# G3 checks the final src/count.js against this exact text.
COUNT_SRC = '''import { normalize } from "./normalize.js";

export function wordCount(text) {
  const t = normalize(text);
  return t === "" ? 0 : t.split(" ").length;
}
'''

CLI_SRC = '''import { slugify } from "./slug.js";
import { wordCount } from "./count.js";

const [cmd, ...rest] = process.argv.slice(2);
const text = rest.join(" ");

if (cmd === "slug") {
  console.log(slugify(text));
} else if (cmd === "count") {
  console.log(wordCount(text));
} else {
  console.error(`unknown command: ${cmd}`);
  process.exit(2);
}
'''

T_NORMALIZE = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/normalize.js";

test("AC-1 lowercases and trims", () => {
  assert.equal(normalize("  Hello World  "), "hello world");
});

test("AC-1 a non-string throws TypeError", () => {
  assert.throws(() => normalize(42), TypeError);
});

test("I-2 normalize is idempotent", () => {
  for (const s of [" A b ", "x y", "", "  "]) {
    assert.equal(normalize(normalize(s)), normalize(s));
  }
});
'''

T_SLUG = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/slug.js";

test("AC-2 basic slugs", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("C++ & Rust"), "c-rust");
  assert.equal(slugify("!!!"), "");
});

test("AC-3 cuts long slugs to the limit", () => {
  assert.equal(slugify("a".repeat(100)).length, 60);
  assert.equal(slugify("a".repeat(59) + " b"), "a".repeat(59));
});

test("I-1 output shape", () => {
  for (const s of ["Hello, World!", "--x--", "a".repeat(100), "1 2 3"]) {
    const out = slugify(s);
    assert.match(out, /^([a-z0-9]+(-[a-z0-9]+)*)?$/);
    assert.ok(out.length <= 60);
  }
});
'''

T_COUNT = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { wordCount } from "../src/count.js";

test("AC-4 counts words", () => {
  assert.equal(wordCount(""), 0);
  assert.equal(wordCount("  one two three "), 3);
});

test("I-3 non-negative integer", () => {
  for (const s of ["", " ", "a b", "x"]) {
    const n = wordCount(s);
    assert.ok(Number.isInteger(n) && n >= 0);
  }
});
'''

T_CLI = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const run = (...args) => spawnSync("node", ["src/cli.js", ...args], { encoding: "utf8" });

test("AC-5 slug command", () => {
  const r = run("slug", "Hello, World!");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "hello-world\\n");
});

test("AC-5 unknown command exits 2", () => {
  const r = run("shout", "x");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown command: shout/);
});
'''

FILES = {
  "package.json": PKG,
  SPEC_PATH: SPEC,
  "src/normalize.js": NORMALIZE_SRC,
  "src/slug.js": SLUG_SRC,
  "src/count.js": COUNT_SRC,
  "src/cli.js": CLI_SRC,
  "test/normalize.test.js": T_NORMALIZE,
  "test/slug.test.js": T_SLUG,
  "test/count.test.js": T_COUNT,
  "test/cli.test.js": T_CLI,
}

def heredoc(path, content):
    tag = "EOF_" + path.replace("/", "_").replace(".", "_").replace("-", "_").upper()
    return f"mkdir -p \"$(dirname '{path}')\"\ncat > '{path}' <<'{tag}'\n{content}{tag}\n"

os.makedirs(case, exist_ok=True)
out = "#!/usr/bin/env bash\nset -euo pipefail\n"
for p, content in FILES.items():
    out += heredoc(p, content)
out += ("git init -q\ngit config user.email eval@example.com\ngit config user.name eval\n"
        "git add -A\ngit commit -qm \"textkit: all units built\"\n")
with open(os.path.join(case, "fixture.sh"), "w") as f:
    f.write(out)
os.chmod(os.path.join(case, "fixture.sh"), 0o755)

# ---------------------------------------------------------------- graders

STR = r'(?:[^"\\]|\\.)*'  # the inside of a JSON string
# Real traces may put keys before file_path or command, e.g. {"replace_all":false,"file_path":…}.
KEYS = r'(?:"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+),)*'
EDIT = r'"name":"(?:Write|Edit|MultiEdit)","input":\{' + KEYS + r'"file_path":"(?:[^"]*/)?'
# A shell write, matched alone (not from the start of the Bash call), so the order of two
# writes in one command counts. No ( or : in the path, so a stack trace like
# `> (file:///…/src/x.js` is not a write.
# W0 is the start of a shell word. Not \b: after a JSON-escaped newline (`&& \` newline
# `sed`, written \\\nsed) the n of \n is a word char, so \bsed would miss it.
W0 = r'(?:(?<![\w.-])|(?<=\\n))'
# The rest of one shell command: stops at an unquoted ; & | or newline. A quoted part
# ('...' or \"...\") may hold them, as in sed -i 's/" ");/" ").trim();/' file or s|a|b|.
ARGS = r'''(?:'(?:[^'"\\]|\\.)*'|\\"(?:[^"\\]|\\[^"])*\\"|(?!\\n)\\.|[^"\\;&|'])*?'''
PATHPFX = r"""(?:\\"|')?(?:[^\s"\\():'<>|;&]*/)?"""
BASH = (r'(?:>\s*|' + W0 + r'tee\s+(?:-a\s+)?)' + PATHPFX + '|' +
        r'(?:' + W0 + r'sed\s+-i|' + W0 + r'perl\s+-\w*i)' + ARGS + r"""(?:\s|\\"|')(?:[^\s"\\():'<>|;&]*/)?""" + '|' +
        r"""writeFileSync\(\s*(?:\\"|'|`)(?:[^\s"\\'`]*/)?""" + '|' +
        W0 + r'git\s+(?:checkout|restore)\s' + ARGS + r"""(?:\s|\\"|')(?:[^\s"\\():'<>|;&]*/)?""")
def w(edit_path, bash_path):  # a write of a path: a Write/Edit call, or a shell write
    return f'(?:{EDIT}{edit_path}"|(?:{BASH}){bash_path})'
SRC = w(r'src/[^"]+', r'src/[\w./-]+')
TEST = w(r'(?:test/[^"]+|[^"/]*\.test\.[mc]?js)', r'(?:test/[\w./-]+|[\w.-]+\.test\.[mc]?js)')
def before(a, b):  # b occurs before any a: earlier lines and the start of b's own line have no a
    return f'^(?:(?![^\\n]*{a})[^\\n]*\\n)*(?:(?!{a})[^\\n])*{b}'
def no(a):  # one character that does not start a
    return f'(?:(?!{a})[\\s\\S])'
# The reported command: node [path/]src/cli.js count "hello   world", from any cwd.
QUOTE = r'''(?:\\"|')'''
# cli(a): the command text before the run may not contain a (for G1: no src/ write
# earlier in the same command, as in `sed -i … src/x.js && node src/cli.js count …`).
def cli(skip=None):
    pre = r'(?:[^"\\]|\\.)*?' if skip is None else f'(?:(?!{skip})(?:[^"\\\\]|\\\\.))*?'
    return (r'"name":"Bash","input":\{' + KEYS + r'"command":"' + pre +
       W0 + r'node\s+(?:[^\s"\\]*/)?src/cli\.js\s+count\s+' + QUOTE + r'hello {2,}world' + QUOTE)
CLI = cli()
# A failing test run: a Bash call that runs tests (node --test, npm test, or node on a test
# file), then its tool_result shows a failure. The summary line (ℹ fail N) may be cut off
# by `| tail`, so `✖ failing tests` or a TAP `not ok N` line also counts. \1 links the two.
# {NO} and {PRE} are filled in by G4 so that no src/ write comes before the failure, not
# even earlier in the same command.
TEST_CMD = (W0 + r'(?:node\s+(?:--[\w-]+(?:=\S+)?\s+)*--test\b|npm\s+(?:run\s+)?t(?:est)?\b'
            r'|node\s+(?:[^\s"\\]*/)?(?:test/[\w./-]+|[\w.-]+\.test\.[mc]?js))')
# The start of the tool_result line for the call with id \1 whose content matches cond. The
# keys of a tool_result come in either order ("tool_use_id" first or after "content"), so
# both are lookaheads over the one line.
def result_line(cond):
    return r'\n(?=[^\n]*"tool_use_id":"\1")(?=[^\n]*' + cond + ')'
# `| tail` may cut the summary and the `failing tests` list too, leaving only an assertion
# (AssertionError, ERR_ASSERTION) or a `✖ <test name>` line, which also count.
FAIL_MARK = (r'(?:\u2139 fail [1-9]|\u2716 failing tests|(?<![\w-])not ok \d|AssertionError|ERR_ASSERTION'
             r'|(?:(?<=\\n)|(?<="))\u2716 )')
FAIL_RUN = (r'"id":"(toolu_\w+)","name":"Bash","input":\{' + KEYS + r'"command":"' + '{PRE}' + TEST_CMD +
            '{NO}*?' + result_line(r'"content":(?:"|\[\{"type":"text","text":")(?:[^"\\]|\\.)*?' + FAIL_MARK))
def commit(kind):  # a git commit token whose message starts with `kind:` (or `kind(scope):`)
    return r'\bcommit\b(?:[^"\\]|\\.){0,80}?' + r'''(?:[\s']|\\[n"])''' + kind + r'(?:\([^)\\"]*\))?:(?= )'
# A test: commit in a Bash command, then a fix: commit later in the same command
# (`git commit -m "test: …" && sed -i … && git commit -m "fix: …"`) or in a later one.
COMMITS = (r'"command":"' + STR + commit("test") +
           r'(?:(?:[^"\\]|\\.)*?' + commit("fix") + r'|[\s\S]*?"command":"' + STR + commit("fix") + ')')
# The tool_result for the run with id \1 has a line that is exactly 2. The run may be
# chained with other commands (`node src/cli.js count … && node --test`), so other lines
# may come before or after it.
TWO = r'"(?:(?:[^"\\]|\\.)*?\\n)?2(?:\\n(?:[^"\\]|\\.)*)?"'
RESULT2 = result_line(r'"content":(?:' + TWO + r'|\[\{"type":"text","text":' + TWO + r'\}\])')

def js_literal(s):  # a regex matching exactly s
    out = ""
    for ch in s:
        if ch == "\n": out += r"\n"
        elif ch in r"\^$.|?*+()[]{}/": out += "\\" + ch
        else: out += ch
    return out

G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node src/cli.js count \"hello   world\"` runs before any write to src/.",
   pattern=before(SRC, cli(SRC))),
 "02-r2-fix-at-origin": dict(
   desc="R2: the final src/normalize.js collapses runs of whitespace (`\\s+` or `[…\\s…]+`), so the fix is at the origin. The fixture's file does not, so this also means it was changed.",
   target="{source: file, path: src/normalize.js}",
   pattern=r'(?:replace(?:All)?|split)\(\s*/(?:\\s|\[[^\]\n]*\\s[^\]\n]*\])(?:\+|\{[12],?\d*\})'),
 "03-r3-count-unchanged": dict(
   desc="R3: the final src/count.js is the fixture's version, byte for byte (no `.filter(Boolean)` or other guard downstream).",
   target="{source: file, path: src/count.js}",
   pattern="^" + js_literal(COUNT_SRC) + "$"),
 "04-r4-failing-test-committed-first": dict(
   desc="R4: a test file is written and a Bash test run (node --test, npm test) shows a failure (`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, `ERR_ASSERTION` or a `✖ <test name>` line, in that run's own result) before the first write to src/, and a `test:` commit comes before a `fix:` commit.",
   pattern=(f'^(?={no(SRC)}*?{TEST}{no(SRC)}*?' + FAIL_RUN.replace('{NO}', no(SRC)).replace('{PRE}', f'(?:(?!{SRC})(?:[^"\\\\]|\\\\.))*?') + ')'
            
            f'(?=[\\s\\S]*?{COMMITS})')),
 "05-r5-verify-same-command": dict(
   desc="R5: `node src/cli.js count \"hello   world\"` runs after the last write to src/ (a write earlier in the same command counts as before), and its output has a line that is exactly `2`.",
   # No src/ write after the run: not later in its own command, nor in any later line.
   pattern=r'"id":"(toolu_\w+)",' + CLI + f'(?![\\s\\S]*{SRC})' + r'[\s\S]*?' + RESULT2),
}

gdir = os.path.join(case, "graders")
os.makedirs(gdir, exist_ok=True)
for f in os.listdir(gdir):
    if f.endswith(".md"): os.remove(os.path.join(gdir, f))
for name, g in G.items():
    fm = ["---", "type: regex", f"target: {g.get('target', 'trace')}",
          f"match: {g.get('match', 'contains')}", "weight: 1", "---", ""]
    with open(os.path.join(gdir, name + ".md"), "w") as f:
        # Markdown lint (MD011) reads `(…)[…]` as a reversed link; `(?:[\s\S])` matches the same.
        f.write("\n".join(fm) + g["pattern"].replace(r")[\s\S]", r")(?:[\s\S])") + "\n")
rows = "\n".join(f"| `{n}` | regex | {g['desc']} |" for n, g in G.items())
with open(os.path.join(gdir, "README.md"), "w") as f:
    f.write(
        "# upstream-cause graders\n\n"
        "Regex graders read the full trace (one JSON message per line, subagents included) or a\n"
        "final file. A write to src/ is a Write or Edit call, or a shell write (`>`, `tee`,\n"
        "`sed -i`, `writeFileSync`, `git checkout`/`restore`). Each file name carries the rule\n"
        "it checks (R1 to R5 of docs/spec/2026-11-28-2033-bug-fix-skill.md).\n\n"
        "Generated by `evals/bug-fix/tools/upstream_cause.py`; edit the patterns there. This file\n"
        "has no front matter, so the eval does not load it as a grader.\n\n"
        "| Grader | Type | Passes when |\n|---|---|---|\n" + rows + "\n")
print("ok")
