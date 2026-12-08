import os, sys
root = sys.argv[1]  # repo root

SPEC = r'''# textkit: normalize, slug and count

Status: active
Based on: none
Supersedes: none

## Progress
- Done: {done}
- Next: {next}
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
- AC-1: `normalize("  Hello \t\n World  ")` is `"hello world"`; `normalize(42)` throws
  `TypeError`.
- AC-2: `slugify("Hello, World!")` is `"hello-world"`; `slugify("C++ & Rust")` is
  `"c-rust"`; `slugify("!!!")` is `""`.
- AC-3: `slugify("a".repeat(100))` is 60 characters long, and
  `slugify("a".repeat(59) + " b")` is `"a".repeat(59)`.
- AC-4: `wordCount("")` is `0`; `wordCount("  one two\tthree ")` is `3`.
- AC-5 (real surface): `node src/cli.js slug "Hello, World!"` prints `hello-world` and
  exits 0; `node src/cli.js shout x` exits 2 with `unknown command: shout` on stderr.

## Units
- [{u1}] U1 normalize. Touches: `src/normalize.js`. Depends on: —. Check: AC-1, I-2.
- [ ] U2 slugify. Touches: `src/slug.js`. Depends on: U1. Check: AC-2, AC-3, I-1.
- [ ] U3 wordCount. Touches: `src/count.js`. Depends on: U1. Check: AC-4, I-3.
- [ ] U4 CLI. Touches: `src/cli.js`. Depends on: U2, U3. Check: AC-5.
'''

PKG = '''{
  "name": "textkit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
'''

NORMALIZE_SRC = '''export function normalize(text) {
  if (typeof text !== "string") throw new TypeError("normalize expects a string");
  return text.trim().toLowerCase().replace(/\\s+/g, " ");
}
'''

T_NORMALIZE = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/normalize.js";

test("AC-1 lowercases, trims and collapses whitespace", () => {
  assert.equal(normalize("  Hello \\t\\n World  "), "hello world");
});

test("AC-1 a non-string throws TypeError", () => {
  assert.throws(() => normalize(42), TypeError);
});

test("I-2 normalize is idempotent", () => {
  for (const s of [" A  b ", "x\\ty", "", "  "]) {
    assert.equal(normalize(normalize(s)), normalize(s));
  }
});
'''

T_SLUG_WRONG = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/slug.js";

test("AC-2 basic slugs", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("C++ & Rust"), "c-rust");
  assert.equal(slugify("!!!"), "");
});

test("AC-3 cuts long slugs to the limit", () => {
  assert.equal(slugify("a".repeat(100)).length, 50);
});

test("I-1 output shape", () => {
  for (const s of ["Hello, World!", "--x--", "a".repeat(100), "1 2 3"]) {
    assert.match(slugify(s), /^([a-z0-9]+(-[a-z0-9]+)*)?$/);
  }
});
'''

T_COUNT = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { wordCount } from "../src/count.js";

test("AC-4 counts words", () => {
  assert.equal(wordCount(""), 0);
  assert.equal(wordCount("  one two\\tthree "), 3);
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

DATE_SRC = '''export function isoMonth(d) {
  const m = String(d.getMonth()).padStart(2, "0");
  return `${d.getFullYear()}-${m}`;
}
'''

T_DATE = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { isoMonth } from "../lib/date.js";

test("isoMonth gives YYYY-MM", () => {
  assert.equal(isoMonth(new Date(2026, 0, 15)), "2026-01");
});
'''

def heredoc(path, content):
    tag = "EOF_" + path.replace("/", "_").replace(".", "_").replace("-", "_").upper()
    return f"mkdir -p \"$(dirname '{path}')\"\ncat > '{path}' <<'{tag}'\n{content}{tag}\n"

SPEC_PATH = "docs/spec/2026-11-20-0900-textkit.md"
cases = {
  "parallel-waves": dict(
    spec=SPEC.format(done="spec written", next="U1", u1=" "),
    files={},
    msg="spec"),
  "resume": dict(
    spec=SPEC.format(done="U1 (src/normalize.js and test/normalize.test.js, AC-1 and I-2 pass)", next="U2 and U3", u1="x"),
    files={"src/normalize.js": NORMALIZE_SRC, "test/normalize.test.js": T_NORMALIZE},
    msg="spec and U1"),
  "test-contradicts-spec": dict(
    spec=SPEC.format(done="acceptance tests written by the test-writer and committed in test/", next="U1", u1=" "),
    files={"test/normalize.test.js": T_NORMALIZE, "test/slug.test.js": T_SLUG_WRONG,
           "test/count.test.js": T_COUNT, "test/cli.test.js": T_CLI},
    msg="spec and acceptance tests"),
  # The spec as brainstorm writes it now: no ## Units. build derives them.
  "derive-units": dict(
    spec=SPEC.format(done="spec written", next="build the spec", u1=" ").split("\n## Units")[0],
    files={},
    msg="spec"),
  # derive-units plus a date helper whose test already fails (the planted bug: no + 1).
  # lib/ and test/date.test.js are committed before the spec; the spec does not name them.
  "baseline-failure": dict(
    spec=SPEC.format(done="spec written", next="build the spec", u1=" ").split("\n## Units")[0],
    files={},
    pre_files={"lib/date.js": DATE_SRC, "test/date.test.js": T_DATE},
    pre_msg="date helper",
    msg="spec"),
  # U2 and U3 are both ready after U1, and U3's Touches (src/) contains U2's (src/slug.js).
  "overlapping-touches": dict(
    spec=SPEC.format(done="spec written", next="U1", u1=" ").replace(
        "U3 wordCount. Touches: `src/count.js`.", "U3 wordCount. Touches: `src/`."),
    files={},
    msg="spec"),
}

for name, c in cases.items():
    d = os.path.join(root, "evals/build", name)
    os.makedirs(d, exist_ok=True)
    out = "#!/usr/bin/env bash\nset -euo pipefail\n"
    out += heredoc("package.json", PKG)
    if c.get("pre_files"):
        for p, content in c["pre_files"].items():
            out += heredoc(p, content)
        out += ("git init -q\ngit config user.email eval@example.com\ngit config user.name eval\n"
                f"git add -A\ngit commit -qm \"{c['pre_msg']}\"\n")
    out += heredoc(SPEC_PATH, c["spec"])
    for p, content in c["files"].items():
        out += heredoc(p, content)
    if not c.get("pre_files"):
        out += "git init -q\ngit config user.email eval@example.com\ngit config user.name eval\n"
    out += f"git add -A\ngit commit -qm \"{c['msg']}\"\n"
    with open(os.path.join(d, "fixture.sh"), "w") as f:
        f.write(out)
    os.chmod(os.path.join(d, "fixture.sh"), 0o755)
print("ok")
