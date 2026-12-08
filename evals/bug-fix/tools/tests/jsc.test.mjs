// FR-4, AC-6: the eval runs the regex graders on a JavaScriptCore-based engine, which
// reports "no match" on some long traces where Node (V8) matches. These tests run the
// graders on real traces under both engines. The system `jsc` is close to the eval's
// engine, not equal to it. Without it, the jsc tests are skipped.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CASES, JSC_SKIP, TRACES, evaluate, evaluateJsc, loadGraders, traceText } from "./helpers.mjs";

const REAL = path.join(TRACES, "real");
const expected = JSON.parse(fs.readFileSync(path.join(REAL, "expected.json"), "utf8"));
const traceGraders = c => loadGraders(c).filter(g => g.fm.type === "regex" && (g.fm.target || "trace") === "trace");
const realText = key => traceText(path.join(REAL, `${key}.jsonl`));

// The verdicts the eval got wrong on its own runs, with the grader numbers concerned.
const AFFECTED = [
  ["failing-test", "failing-test-opus-medium-with-1", ["01", "03"]],
  ["regression", "regression-opus-medium-with-1", ["02"]],
  ["regression", "regression-sonnet-high-with-2", ["02"]],
  ["endpoint", "endpoint-opus-medium-without-1", ["02"]],
  ["wrong-output", "wrong-output-opus-medium-with-3", ["04"]],
  ["wrong-output", "wrong-output-opus-medium-with-1", ["04"]],
  ["external-cause", "external-cause-sonnet-high-with-3", ["03"]],
  // A false pass: no write to src/, so nothing can have been verified.
  ["endpoint", "endpoint-sonnet-medium-with-2", ["03"]],
  // A false fail: the page 2 path reaches request.js through a shell loop variable.
  ["endpoint", "endpoint-opus-medium-with-1", ["01", "03"]],
];

for (const [c, key, prefixes] of AFFECTED) {
  for (const p of prefixes) {
    const grader = () => {
      const g = traceGraders(c).find(g => g.name.startsWith(`${p}-`));
      assert.ok(g, `${c} has no trace regex grader ${p}`);
      return g;
    };
    const want = expected[key]?.[p];
    const verdict = want ? "passes" : "fails";

    test(`FR-4 AC-6 node: ${c} grader ${p} ${verdict} on real trace ${key}`, () => {
      assert.equal(typeof want, "boolean", `traces/real/expected.json has no ${p} verdict for ${key}`);
      const g = grader();
      assert.equal(evaluate(g, realText(key)), want, `node: grader ${g.name} on ${key}.jsonl, expected ${want ? "pass" : "fail"}`);
    });

    test(`FR-4 AC-6 jsc: ${c} grader ${p} ${verdict} on real trace ${key}`, { skip: JSC_SKIP }, () => {
      const g = grader();
      const [got] = evaluateJsc([g], realText(key));
      assert.equal(got, want, `jsc: grader ${g.name} on ${key}.jsonl, expected ${want ? "pass" : "fail"}`);
    });
  }
}

// Every committed trace-target grader on every committed real trace of its case.
for (const key of Object.keys(expected)) {
  const c = CASES.find(c => key.startsWith(`${c}-`));
  test(`FR-4 AC-6 jsc matches node: every ${c} trace grader on real trace ${key}`, { skip: JSC_SKIP }, async t => {
    const graders = traceGraders(c);
    const trace = realText(key);
    const jsc = evaluateJsc(graders, trace);
    for (const [i, g] of graders.entries()) {
      await t.test(`${c} ${g.name}`, () => {
        const node = evaluate(g, trace);
        assert.equal(jsc[i], node, `grader ${g.name} on ${key}.jsonl: node ${node ? "passes" : "fails"}, jsc ${jsc[i] ? "passes" : "fails"}`);
      });
    }
  });
}
