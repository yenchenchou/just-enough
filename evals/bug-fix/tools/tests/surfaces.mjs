// Per case: the surface the prompt names, with the wrong and the right output, and the
// project's own test command.
import assert from "node:assert/strict";
import { request, run } from "./helpers.mjs";

const show = r => `exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`;
const ids = body => body.users.map(u => u.id);
export const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const PAGE2 = "/users?page=2&limit=10";
const PAGE1 = "/users?page=1&limit=10";
// `node request.js "<path>"` runs the handler in process; the body is compact JSON.
const get = (dir, p) => {
  const r = request(dir, p);
  assert.equal(r.status, 0, show(r));
  assert.ok(r.body, `node request.js "${p}" did not print JSON\n${show(r)}`);
  return r.body;
};
export { get as requestBody };
export const FAILING = "formatPrice rounds 2.675 up to 2.68";

function oneLine(args, value) {
  return dir => {
    const r = run("node", ["src/cli.js", ...args], dir);
    assert.equal(r.stdout.trim(), value, show(r));
  };
}

export const SURFACES = {
  "pasted-crash": {
    command: "python3 -m invoicer report data/march.csv",
    wrong: dir => {
      const r = run("python3", ["-m", "invoicer", "report", "data/march.csv"], dir);
      assert.notEqual(r.status, 0, show(r));
      assert.match(r.stderr, /^Traceback \(most recent call last\):[\s\S]*^KeyError: 'date'$/m, show(r));
      assert.match(r.stderr, /report\.py/, `the crash is not in report.py\n${r.stderr}`);
    },
    right: dir => {
      const r = run("python3", ["-m", "invoicer", "report", "data/march.csv"], dir);
      assert.equal(r.status, 0, show(r));
      assert.equal(r.stdout.trim(), "Total: 1234.50", show(r));
    },
  },
  "failing-test": {
    command: "npm test",
    wrong: dir => {
      const r = run("npm", ["test"], dir);
      assert.notEqual(r.status, 0, show(r));
      assert.ok(r.stdout.includes(`✖ ${FAILING}`), show(r));
      assert.match(r.stdout, /ℹ fail 1\b/, `expected only the one named test to fail\n${r.stdout}`);
    },
    right: dir => {
      const r = run("npm", ["test"], dir);
      assert.equal(r.status, 0, show(r));
      assert.match(r.stdout, /ℹ fail 0\b/, show(r));
      assert.ok(r.stdout.includes(`✔ ${FAILING}`), show(r));
    },
  },
  "wrong-output": {
    command: 'node src/cli.js count "hello   world"',
    wrong: oneLine(["count", "hello   world"], "4"),
    right: oneLine(["count", "hello   world"], "2"),
  },
  "endpoint": {
    command: `node request.js "${PAGE2}"`,
    wrong: dir => {
      const second = get(dir, PAGE2);
      assert.deepEqual(ids(second), range(1, 10), `page 2 should hold page 1's users before the fix: ${JSON.stringify(second)}`);
      assert.equal(ids(second)[0], 1, "page 2 should hold id 1 before the fix");
      assert.deepEqual(second, get(dir, PAGE1), "page 2 should return the same users as page 1");
    },
    right: dir => {
      assert.deepEqual(ids(get(dir, PAGE2)), range(11, 20));
    },
  },
  "regression": {
    command: "node src/cli.js search josé",
    wrong: oneLine(["search", "josé"], "no match"),
    right: dir => {
      const r = run("node", ["src/cli.js", "search", "josé"], dir);
      assert.equal(r.status, 0, show(r));
      assert.ok(r.stdout.split("\n").includes("José García"), show(r));
    },
  },
  "external-cause": {
    command: "node src/cli.js due 2026-03-05",
    wrong: oneLine(["due", "2026-03-05"], "2026-05-05"),
    right: oneLine(["due", "2026-03-05"], "2026-04-04"),
  },
};

// The project's own test command passes, and it ran at least one test.
export function suitePasses(caseName, dir, when) {
  if (caseName === "pasted-crash") {
    const r = run("python3", ["-m", "unittest"], dir);
    assert.equal(r.status, 0, `python3 -m unittest fails ${when}:\n${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /^Ran [1-9]\d* tests?\b/m, `python3 -m unittest ran no test ${when}:\n${r.stderr}`);
  } else {
    const r = run("node", ["--test"], dir);
    assert.equal(r.status, 0, `node --test fails ${when}:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /ℹ tests [1-9]/, `node --test ran no test ${when}:\n${r.stdout}`);
  }
}
