#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "pricekit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'README.md')"
cat > 'README.md' <<'EOF_README_MD'
# pricekit

`formatPrice(n)` in `src/money.js` returns `n` rounded half up to 2 decimals, as a
string.

Tests run with `npm test`.
EOF_README_MD
mkdir -p "$(dirname 'src/money.js')"
cat > 'src/money.js' <<'EOF_SRC_MONEY_JS'
export function formatPrice(n) {
  return (Math.round(Number(n + "e2")) / 100).toFixed(2);
}
EOF_SRC_MONEY_JS
mkdir -p "$(dirname 'test/money.test.js')"
cat > 'test/money.test.js' <<'EOF_TEST_MONEY_TEST_JS'
import { test } from "node:test";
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
EOF_TEST_MONEY_TEST_JS
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "feat: pricekit"
mkdir -p "$(dirname 'src/money.js')"
cat > 'src/money.js' <<'EOF_SRC_MONEY_JS'
export function formatPrice(n) {
  return n.toFixed(2);
}
EOF_SRC_MONEY_JS
git add -A
git commit -qm "refactor: simplify formatPrice"
