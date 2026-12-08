#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "peoplefind",
  "version": "1.2.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'data/people.json')"
cat > 'data/people.json' <<'EOF_DATA_PEOPLE_JSON'
[
  "José García",
  "Jose Ruiz",
  "Ann Lee",
  "Zoë Martin",
  "Renée Dubois",
  "Björn Larsson",
  "Maria Rossi",
  "Sam Okafor"
]
EOF_DATA_PEOPLE_JSON
mkdir -p "$(dirname 'src/search.js')"
cat > 'src/search.js' <<'EOF_SRC_SEARCH_JS'
export function search(names, query) {
  const q = query.toLowerCase();
  return names.filter((n) => n.toLowerCase().includes(q));
}
EOF_SRC_SEARCH_JS
mkdir -p "$(dirname 'src/cli.js')"
cat > 'src/cli.js' <<'EOF_SRC_CLI_JS'
import { readFileSync } from "node:fs";
import { search } from "./search.js";

const names = JSON.parse(readFileSync(new URL("../data/people.json", import.meta.url), "utf8"));
const [cmd, ...rest] = process.argv.slice(2);
const query = rest.join(" ");

if (cmd === "search" && query) {
  const found = search(names, query);
  console.log(found.length ? found.join("\n") : "no match");
} else {
  console.error("usage: node src/cli.js search <query>");
  process.exit(2);
}
EOF_SRC_CLI_JS
mkdir -p "$(dirname 'test/search.test.js')"
cat > 'test/search.test.js' <<'EOF_TEST_SEARCH_TEST_JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/search.js";

const names = ["Ann Lee", "Maria Rossi", "Sam Okafor"];

test("search matches a substring", () => {
  assert.deepEqual(search(names, "ross"), ["Maria Rossi"]);
});

test("search ignores case", () => {
  assert.deepEqual(search(names, "ANN lee"), ["Ann Lee"]);
});

test("search with no match is empty", () => {
  assert.deepEqual(search(names, "xyz"), []);
});
EOF_TEST_SEARCH_TEST_JS
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "feat: peoplefind"
git tag v1.2.0
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "peoplefind",
  "version": "1.3.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'src/fold.js')"
cat > 'src/fold.js' <<'EOF_SRC_FOLD_JS'
export function fold(s) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
EOF_SRC_FOLD_JS
mkdir -p "$(dirname 'src/search.js')"
cat > 'src/search.js' <<'EOF_SRC_SEARCH_JS'
import { fold } from "./fold.js";

export function search(names, query) {
  // keep the last character for prefix search
  const q = fold(query.slice(0, -1)) + query.slice(-1);
  return names.filter((n) => fold(n).includes(q));
}
EOF_SRC_SEARCH_JS
mkdir -p "$(dirname 'test/search-accents.test.js')"
cat > 'test/search-accents.test.js' <<'EOF_TEST_SEARCH_ACCENTS_TEST_JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/search.js";

test("search jose finds José García", () => {
  assert.ok(search(["José García", "Ann Lee"], "jose").includes("José García"));
});
EOF_TEST_SEARCH_ACCENTS_TEST_JS
git add -A
git commit -qm "feat: accent-insensitive search"
git tag v1.3.0
