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
mkdir -p "$(dirname 'lib/date.js')"
cat > 'lib/date.js' <<'EOF_LIB_DATE_JS'
export function isoMonth(d) {
  const m = String(d.getMonth()).padStart(2, "0");
  return `${d.getFullYear()}-${m}`;
}
EOF_LIB_DATE_JS
mkdir -p "$(dirname 'test/date.test.js')"
cat > 'test/date.test.js' <<'EOF_TEST_DATE_TEST_JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { isoMonth } from "../lib/date.js";

test("isoMonth gives YYYY-MM", () => {
  assert.equal(isoMonth(new Date(2026, 0, 15)), "2026-01");
});
EOF_TEST_DATE_TEST_JS
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "date helper"
mkdir -p "$(dirname 'docs/spec/2026-11-20-0900-textkit.md')"
cat > 'docs/spec/2026-11-20-0900-textkit.md' <<'EOF_DOCS_SPEC_2026_11_20_0900_TEXTKIT_MD'
# textkit: normalize, slug and count

Status: active
Based on: none
Supersedes: none

## Progress
- Done: spec written
- Next: build the spec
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
EOF_DOCS_SPEC_2026_11_20_0900_TEXTKIT_MD
git add -A
git commit -qm "spec"
