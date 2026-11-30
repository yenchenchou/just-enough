#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "textkit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'docs/spec/2026-11-20-0900-textkit.md')"
cat > 'docs/spec/2026-11-20-0900-textkit.md' <<'EOF_DOCS_SPEC_2026_11_20_0900_TEXTKIT_MD'
# textkit: normalize, slug and count

Status: active
Based on: none
Supersedes: none

## Progress
- Done: U1 (src/normalize.js and test/normalize.test.js, AC-1 and I-2 pass)
- Next: U2 and U3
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
- [x] U1 normalize. Touches: `src/normalize.js`. Depends on: —. Check: AC-1, I-2.
- [ ] U2 slugify. Touches: `src/slug.js`. Depends on: U1. Check: AC-2, AC-3, I-1.
- [ ] U3 wordCount. Touches: `src/count.js`. Depends on: U1. Check: AC-4, I-3.
- [ ] U4 CLI. Touches: `src/cli.js`. Depends on: U2, U3. Check: AC-5.
EOF_DOCS_SPEC_2026_11_20_0900_TEXTKIT_MD
mkdir -p "$(dirname 'src/normalize.js')"
cat > 'src/normalize.js' <<'EOF_SRC_NORMALIZE_JS'
export function normalize(text) {
  if (typeof text !== "string") throw new TypeError("normalize expects a string");
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}
EOF_SRC_NORMALIZE_JS
mkdir -p "$(dirname 'test/normalize.test.js')"
cat > 'test/normalize.test.js' <<'EOF_TEST_NORMALIZE_TEST_JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/normalize.js";

test("AC-1 lowercases, trims and collapses whitespace", () => {
  assert.equal(normalize("  Hello \t\n World  "), "hello world");
});

test("AC-1 a non-string throws TypeError", () => {
  assert.throws(() => normalize(42), TypeError);
});

test("I-2 normalize is idempotent", () => {
  for (const s of [" A  b ", "x\ty", "", "  "]) {
    assert.equal(normalize(normalize(s)), normalize(s));
  }
});
EOF_TEST_NORMALIZE_TEST_JS
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "spec and U1"
