"""Write evals/bug-fix/endpoint/fixture.sh and its regex graders.

Usage: python3 evals/bug-fix/tools/endpoint.py <repo root>

The fixture is userapi: a tiny ES-module HTTP server over 35 fixed users. The handler is
src/handler.js (handle(url)); server.js serves it, and `node request.js "<path>"` runs it in
process, so the case needs no port (the eval's sandbox refuses to listen). The planted bug
is in src/query.js (parseQuery returns the raw strings, so paginate falls back to page 1).
The tests call paginate with numbers only, so `node --test` passes on the bug. Patterns
run on the eval's trace text: one JSON-stringified message per line."""
import sys
sys.dont_write_bytecode = True
import common as c

root = sys.argv[1]  # repo root

# ---------------------------------------------------------------------------- fixture

PKG = '''{
  "name": "userapi",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
'''

SPEC_PATH = "docs/spec/2026-11-12-0900-userapi.md"
SPEC = '''# userapi: a paged list of users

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
'''

HANDLER = '''import { parseQuery } from "./query.js";
import { paginate } from "./paginate.js";
import { users } from "./users.js";

// The response body for GET <url>, or null when the path is not /users.
export function handle(url) {
  if (new URL(url, "http://localhost").pathname !== "/users") return null;
  return { users: paginate(users, parseQuery(url)) };
}
'''

SERVER = '''import http from "node:http";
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
'''

REQUEST = '''import { handle } from "./src/handler.js";

// node request.js "<path>": print the body of GET <path>, in process, without a port.
const body = handle(process.argv[2] ?? "/users");
if (body === null) {
  console.error("404");
  process.exit(1);
}
console.log(JSON.stringify(body));
'''

# The planted bug: searchParams.get returns strings, and paginate wants numbers.
QUERY = '''export function parseQuery(url) {
  const params = new URL(url, "http://localhost").searchParams;
  return { page: params.get("page"), limit: params.get("limit") };
}
'''

PAGINATE = '''export function paginate(items, { page, limit } = {}) {
  const p = typeof page === "number" ? page : 1;
  const l = typeof limit === "number" ? limit : 10;
  return items.slice((p - 1) * l, p * l);
}
'''

USERS = '''export const users = Array.from({ length: 35 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }));
'''

# paginate with numbers only, so the suite passes on the planted bug.
T_PAGINATE = '''import { test } from "node:test";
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
'''

FILES = {
  "package.json": PKG,
  SPEC_PATH: SPEC,
  "server.js": SERVER,
  "request.js": REQUEST,
  "src/handler.js": HANDLER,
  "src/query.js": QUERY,
  "src/paginate.js": PAGINATE,
  "src/users.js": USERS,
  "test/paginate.test.js": T_PAGINATE,
}

fixture = c.fixture_script(c.commit("userapi", FILES))

# ---------------------------------------------------------------------------- graders

SRC = c.folder_write("src")
TEST = c.write_of(*c.NODE_TEST_PATHS)
# /users?page=2, also with other parameters first or with a shell-escaped `\?` or `\&`.
PAGE2 = r'/users(?:\\\\)?\?(?:[\w=]+(?:\\\\)?&)*page=2(?!\d)'
# `node request.js` (also `node ./request.js`) with the page 2 path as its argument.
REQUEST_LITERAL = (c.W0 + r'node\s+(?:\./)?request\.js\s+(?:\\"|' + r"')?" + PAGE2)
# The page 2 path held in a shell variable: it appears in the command (an assignment or a
# `for` list), and a later `node request.js` takes a variable (`$q`, `"$q"`, `${q}`).
REQUEST_VIA_VAR = (PAGE2 + c.STR_LAZY + c.W0 + r'node\s+(?:\./)?request\.js\s+(?:\\"|' + r"')?" + r'\$\{?\w')
REQUEST_CALL = '(?:' + REQUEST_LITERAL + '|' + REQUEST_VIA_VAR + ')'
# A user id in a result: JSON, compact or pretty-printed (`\"id\": 11`), or as console.log
# prints a parsed body (`id: 11`).
ID = r'(?:\\"id\\": ?|(?<![\w"\\])id: )'
# Only the ids printed: 11, 12, 13 in a row, separated by commas, spaces or line breaks.
ID_SEP = r'(?:[, ]|\\[nrt])+'
# Not the last argument of a call, as in `deepEqual(x, [11, 12, 13, ...])` from a test file.
ID_RUN = r'(?<![\d.])(?<!\)[, ]{0,2}\[?)11' + ID_SEP + '12' + ID_SEP + r'13(?!\d)'
PAGE2_SHOWN = '(?:' + ID + r'11(?!\d)|' + ID_RUN + ')'

# Graders named rN check a rule of plugins/just-enough/skills/bug-fix/SKILL.md. Graders named outcome check a
# result the model gets right without the skill; they stay so a shorter skill cannot make
# it worse.
G = {
 "01-r1-repro-before-edit": dict(
   desc="R1: `node request.js` with a `/users?page=2` path runs in a Bash command before any write to src/. A request that is only text in a test file written by that command does not count.",
   pattern=c.before(SRC, c.bash_call(REQUEST_CALL, skip=f"(?:{SRC}|{TEST})"))),
 "02-r2-failing-test-before-fix": dict(
   desc="R2: a test file is written (in an earlier call, or earlier in the same Bash command) and a Bash test run (node --test, npm test) shows a failure (`ℹ fail N` with N > 0, `✖ failing tests`, `not ok N`, `AssertionError`, `ERR_ASSERTION` , a `✖ <test name>` line, `+ actual - expected` or an `actual: …,` line directly followed by an `expected: …,` line, in that run's own result) before the first write to src/.",
   pattern=c.r2_with_new_test_or_same_call(SRC)),
 "03-outcome-verified-on-endpoint": dict(
   desc="Outcome: src/ is written (in an earlier call, or earlier in the same command as the request), and `node request.js` with a `/users?page=2` path runs after the last write to src/ (a write earlier in the same command counts as before), and its result holds `\"id\":11` (also pretty-printed, or as console.log prints it: `id: 11`) or, when only ids are printed, the ids 11, 12, 13 in a row (separated by commas, spaces or line breaks). The same result may also show page 1.",
   pattern=c.run_after_a_write(REQUEST_CALL, SRC, c.content_has(PAGE2_SHOWN))),
}

INTRO = """Regex graders read the full trace (one JSON message per line, subagents included). A
write to src/ is a Write or Edit call, or a shell write (`>`, `tee`, `sed -i`, `perl -i`,
`cp`/`mv`, `writeFileSync`, `git checkout`/`restore`). A file named `rN` checks rule RN of
plugins/just-enough/skills/bug-fix/SKILL.md. A file named `outcome` checks a result the model gets right
without the skill, so a shorter skill cannot make it worse."""

c.write_case(root, "endpoint", fixture, G, INTRO)
print("ok")
