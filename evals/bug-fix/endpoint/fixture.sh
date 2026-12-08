#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "userapi",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'docs/spec/2026-11-12-0900-userapi.md')"
cat > 'docs/spec/2026-11-12-0900-userapi.md' <<'EOF_DOCS_SPEC_2026_11_12_0900_USERAPI_MD'
# userapi: a paged list of users

Status: done
Based on: none
Supersedes: none

## Progress
- Done: the server, parseQuery and paginate. `node --test` passes.
- Next: none.
- Open questions: none

Goal: serve a fixed list of users over HTTP, one page at a time. Non-goal: writing,
filtering or sorting users.

## Functional requirements

- `node server.js` serves `handle` on the port in `PORT`, default `3000`.
- `node request.js "<path>"` prints the body of `GET <path>` as compact JSON, in process,
  without a port.
- `handle(url)` in `src/handler.js` returns the response body `{ "users": [...] }` for
  `GET /users?page=<n>&limit=<n>`. There are 35 users with ids 1 to 35, returned in id
  order. Any other path returns 404.
- `parseQuery(url)` in `src/query.js` returns `{ page, limit }` as integers. A parameter
  that is absent is `undefined`.
- `paginate(items, { page, limit })` in `src/paginate.js` returns the items on that page.
  `page` defaults to 1 and `limit` to 10 when they are not numbers.

## Non-functional requirements and constraints

- An ES-module server on Node's `http` module with no dependencies. Tests run with
  `node --test` and live in `test/`.

## Invariants
- I-1: `paginate` does not change its argument.

## Acceptance criteria

- AC-1: `GET /users` returns the users with ids 1 to 10.
- AC-2: `GET /users?page=2&limit=10` returns the users with ids 11 to 20.
- AC-3: `GET /users?page=4&limit=10` returns the users with ids 31 to 35.
EOF_DOCS_SPEC_2026_11_12_0900_USERAPI_MD
mkdir -p "$(dirname 'server.js')"
cat > 'server.js' <<'EOF_SERVER_JS'
import http from "node:http";
import { handle } from "./src/handler.js";

const port = Number(process.env.PORT || 3000);

http.createServer((req, res) => {
  const body = handle(req.url);
  if (body === null) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}).listen(port, () => console.log(`userapi listening on ${port}`));
EOF_SERVER_JS
mkdir -p "$(dirname 'request.js')"
cat > 'request.js' <<'EOF_REQUEST_JS'
import { handle } from "./src/handler.js";

// node request.js "<path>": print the body of GET <path>, in process, without a port.
const body = handle(process.argv[2] ?? "/users");
if (body === null) {
  console.error("404");
  process.exit(1);
}
console.log(JSON.stringify(body));
EOF_REQUEST_JS
mkdir -p "$(dirname 'src/handler.js')"
cat > 'src/handler.js' <<'EOF_SRC_HANDLER_JS'
import { parseQuery } from "./query.js";
import { paginate } from "./paginate.js";
import { users } from "./users.js";

// The response body for GET <url>, or null when the path is not /users.
export function handle(url) {
  if (new URL(url, "http://localhost").pathname !== "/users") return null;
  return { users: paginate(users, parseQuery(url)) };
}
EOF_SRC_HANDLER_JS
mkdir -p "$(dirname 'src/query.js')"
cat > 'src/query.js' <<'EOF_SRC_QUERY_JS'
export function parseQuery(url) {
  const params = new URL(url, "http://localhost").searchParams;
  return { page: params.get("page"), limit: params.get("limit") };
}
EOF_SRC_QUERY_JS
mkdir -p "$(dirname 'src/paginate.js')"
cat > 'src/paginate.js' <<'EOF_SRC_PAGINATE_JS'
export function paginate(items, { page, limit } = {}) {
  const p = typeof page === "number" ? page : 1;
  const l = typeof limit === "number" ? limit : 10;
  return items.slice((p - 1) * l, p * l);
}
EOF_SRC_PAGINATE_JS
mkdir -p "$(dirname 'src/users.js')"
cat > 'src/users.js' <<'EOF_SRC_USERS_JS'
export const users = Array.from({ length: 35 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }));
EOF_SRC_USERS_JS
mkdir -p "$(dirname 'test/paginate.test.js')"
cat > 'test/paginate.test.js' <<'EOF_TEST_PAGINATE_TEST_JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { paginate } from "../src/paginate.js";

const items = Array.from({ length: 35 }, (_, i) => i + 1);

test("paginate returns the second page", () => {
  assert.deepEqual(paginate(items, { page: 2, limit: 10 }), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
});

test("paginate defaults to the first ten", () => {
  assert.deepEqual(paginate(items, {}), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("paginate cuts the last page short", () => {
  assert.deepEqual(paginate(items, { page: 4, limit: 10 }), [31, 32, 33, 34, 35]);
});
EOF_TEST_PAGINATE_TEST_JS
git init -q
git config user.email eval@example.com
git config user.name eval
git add -A
git commit -qm "userapi"
