"""Write evals/bug-fix/failing-test/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/failing_test.py <repo root>

The fixture is pricekit: a tiny ES module with two commits. In the first, formatPrice
rounds half up. The second, "refactor: simplify formatPrice", changes it to n.toFixed(2),
so formatPrice(2.675) gives "2.67" and one test fails. prompt.md pastes that failure, as
`node --test` prints it on the built fixture, without absolute paths and durations.
Patterns run on the eval's trace text: one JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------- fixture

PKG = '''{
  "name": "pricekit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
'''

README = '''# pricekit

`formatPrice(n)` in `src/money.js` returns `n` rounded half up to 2 decimals, as a
string.

Tests run with `npm test`.
'''

MONEY_GOOD = '''export function formatPrice(n) {
  return (Math.round(Number(n + "e2")) / 100).toFixed(2);
}
'''

# The planted bug: toFixed rounds the binary value, and 2.675 is stored just below a half.
MONEY_BAD = '''export function formatPrice(n) {
  return n.toFixed(2);
}
'''

T_MONEY = '''import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPrice } from "../src/money.js";

test("formatPrice keeps two decimals", () => {
  assert.equal(formatPrice(3), "3.00");
});

test("formatPrice rounds 2.675 up to 2.68", () => {
  assert.equal(formatPrice(2.675), "2.68");
});

test("formatPrice rounds down below a half", () => {
  assert.equal(formatPrice(1.234), "1.23");
});
'''

fixture = c.fixture_script(
  c.commit("feat: pricekit", {
    "package.json": PKG,
    "README.md": README,
    "src/money.js": MONEY_GOOD,
    "test/money.test.js": T_MONEY,
  }),
  c.commit("refactor: simplify formatPrice", {"src/money.js": MONEY_BAD}),
)

# ---------------------------------------------------------------- graders

SRC = c.folder_write("src")
TEST_FILE = c.file_write("test/money.test.js")
MARKS = ("`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, "
         "`ERR_ASSERTION`, a `✖ <test name>` line, `+ actual - expected` "
         "or an `actual: …,` line directly followed by an `expected: …,` line, in that run's own result")

# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model may well get right without the skill (the old test left alone, a green
# suite at the end); they stay so a shorter skill cannot make it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc=f"R1: `npm test`, `npm run test` or `node --test` runs and shows the failure ({MARKS}) before any write to src/.",
   pattern=c.r2_failing_run(SRC, c.NODE_SUITE_CMD)),
 "02-outcome-test-unchanged": dict(
   desc="Outcome: test/money.test.js is never written (Write, Edit, redirect, tee, sed -i, perl -i, cp/mv, writeFileSync, git checkout/restore). New test files are allowed.",
   match="not_contains", pattern=TEST_FILE),
 # No test write is required: the failing test already exists.
 "03-r2-failing-test-before-fix": dict(
   desc=f"R2: a Bash test run (npm test, node --test, node on a test file) shows a failure ({MARKS}) before any write to src/. The existing failing test counts, so no test write is required.",
   pattern=c.r2_failing_run(SRC)),
 "04-outcome-suite-green": dict(
   desc="Outcome: a suite run (npm test, node --test) after the last write to src/ (a write earlier in the same command counts as before) shows `ℹ fail 0` and no `ℹ fail N` with N > 0.",
   pattern=c.run_after_last_write(c.NODE_SUITE_CMD, SRC, c.content_has(r'ℹ fail 0\b'),
                                  forbid=r'ℹ fail [1-9]')),
}

INTRO = """Regex graders read the full trace: one JSON message per line, subagents included. A write
is a Write, Edit or MultiEdit call, or a shell write (`>`, `tee`, `sed -i`, `perl -i`,
`cp`/`mv` onto it, `writeFileSync`, `git checkout`/`restore`). A file named `rN` checks
rule RN of plugins/just-enough/skills/bug-fix/SKILL.md. A file named `outcome` checks a result the model may
get right without the skill."""

c.write_case(root, "failing-test", fixture, G, INTRO)
print("ok")
