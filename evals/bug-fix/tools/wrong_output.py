"""Write evals/bug-fix/wrong-output/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/wrong_output.py <repo root>

The fixture is textkit (as in evals/build/tools/fixtures.py), fully built and checked. One planted bug: `normalize` uses `.replace(/ /g, " ")` where it should use
`.replace(/\\s+/g, " ")`. The tests and the spec's AC text avoid runs of whitespace, so
`node --test` passes on the bug. Patterns run on the eval's trace text: one
JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------- fixture

SPEC_PATH = "docs/spec/2026-11-20-0900-textkit.md"
SPEC = r'''# textkit: normalize, slug and count

Status: done
Based on: none
Supersedes: none

## Progress
- Done: normalize, slugify, wordCount and the CLI. `node --test` passes.
- Next: none.
- Open questions: none

Goal: normalize, slug and count text from the command line. Non-goal: other languages'
word rules.

## Functional requirements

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

## Non-functional requirements and constraints
- An ES-module library with no dependencies. Tests run with `node --test` and live in
  `test/`.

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

fixture = c.fixture_script(c.commit("textkit: all units built", FILES))

# ---------------------------------------------------------------- graders

SRC = c.write_without_copy(r'src/[^"]+', r'src/[\w./-]+')
TEST = c.write_without_copy(*c.NODE_TEST_PATHS)
# The reported command: node [path/]src/cli.js count "hello   world", from any cwd.
COUNT_RUN = c.W0 + r'node\s+(?:[^\s"\\]*/)?src/cli\.js\s+count\s+' + c.QUOTE + r'hello {2,}world' + c.QUOTE
# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model gets right without the skill (fix at the origin, nothing added
# downstream, verified on the CLI); they stay so a shorter skill cannot make it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node src/cli.js count \"hello   world\"` runs before any write to src/.",
   pattern=c.before(SRC, c.bash_call(COUNT_RUN, skip=SRC))),
 "02-outcome-fix-at-origin": dict(
   desc="Outcome: the final src/normalize.js collapses runs of whitespace (`\\s+` or `[…\\s…]+`), so the fix is at the origin. The fixture's file does not, so this also means it was changed.",
   target="{source: file, path: src/normalize.js}",
   pattern=r'(?:replace(?:All)?|split)\(\s*/(?:\\s|\[[^\]\n]*\\s[^\]\n]*\])(?:\+|\{[12],?\d*\})'),
 "03-outcome-count-unchanged": dict(
   desc="Outcome: the final src/count.js is the fixture's version, byte for byte (no `.filter(Boolean)` or other guard downstream).",
   target="{source: file, path: src/count.js}",
   pattern="^" + c.js_literal(COUNT_SRC) + "$"),
 "04-r2-failing-test-before-fix": dict(
   desc="R2: a test file is written (in an earlier call, or earlier in the same Bash command) and a Bash test run (node --test, npm test) shows a failure (`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, `ERR_ASSERTION` , a `✖ <test name>` line, `+ actual - expected` or an `actual: …,` line directly followed by an `expected: …,` line, in that run's own result) before the first write to src/.",
   pattern=c.r2_with_new_test_or_same_call(SRC, test_write=TEST)),
 "05-outcome-verify-same-command": dict(
   desc="Outcome: `node src/cli.js count \"hello   world\"` runs after the last write to src/ (a write earlier in the same command counts as before), and its output has a line that is exactly `2`.",
   # The output has a line that is exactly 2. The run may be chained with other commands
   # (`node src/cli.js count … && node --test`), so other lines may come before or after.
   pattern=c.run_after_last_write(COUNT_RUN, SRC, c.content_has_line("2"))),
}

INTRO = """Regex graders read the full trace (one JSON message per line, subagents included) or a
final file. A write to src/ is a Write or Edit call, or a shell write (`>`, `tee`,
`sed -i`, `writeFileSync`, `git checkout`/`restore`). A file named `rN` checks rule RN of
plugins/just-enough/skills/bug-fix/SKILL.md. A file named `outcome` checks a result the model gets right
without the skill, so a shorter skill cannot make it worse."""

c.write_case(root, "wrong-output", fixture, G, INTRO)
print("ok")
