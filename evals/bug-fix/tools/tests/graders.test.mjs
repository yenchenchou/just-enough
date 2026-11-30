// AC-3, I-1, I-2 and I-4: the graders match the hand-written traces the expected way,
// name their rule, cover the skill's rules, and raw results stay out of git.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CASES, EVALS, REPO, TRACES, buildFixture, evaluate, loadGraders, rIds, replayTrace, run, traceText } from "./helpers.mjs";
import { applyReferenceFix } from "./reference-fix.mjs";

const FIXED_FILE = { "upstream-cause": "src/normalize.js", "external-cause": "src/dates.js" };

// The replay of a real trace must give the tree the run ended with: upstream's
// normalize.js collapses with \s+, and external's dates.js is the trace's last Write of it.
function checkReplay(c, file, tree) {
  const got = fs.readFileSync(path.join(tree, FIXED_FILE[c]), "utf8");
  if (c === "upstream-cause") {
    assert.ok(got.includes("\\s+"), `replayed ${FIXED_FILE[c]} from ${path.basename(file)} has no \\s+:\n${got}`);
    return;
  }
  const writes = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l))
    .filter(l => l.type === "assistant").flatMap(l => l.message.content)
    .filter(x => x.type === "tool_use" && x.name === "Write" && x.input.file_path.endsWith(`/${FIXED_FILE[c]}`));
  assert.ok(writes.length > 0, `${path.basename(file)} never writes ${FIXED_FILE[c]}`);
  assert.equal(got, writes.at(-1).input.content, `replayed ${FIXED_FILE[c]} is not the trace's last Write of it`);
}

for (const c of CASES) {
  test(`AC-3 ${c}: has at least 5 graders (G1-G5)`, () => {
    const gs = loadGraders(c);
    assert.ok(gs.length >= 5, `${c} has ${gs.length} graders with front matter, expected at least 5`);
  });

  for (const kind of ["follows", "breaks"]) {
    const expectPass = kind === "follows";
    test(`AC-3 ${c}: every regex grader ${expectPass ? "passes" : "fails"} on ${c}-${kind}.jsonl`, async t => {
      const regex = loadGraders(c).filter(g => g.fm.type === "regex");
      assert.ok(regex.length > 0, `${c} has no regex graders`);
      const file = path.join(TRACES, `${c}-${kind}.jsonl`);
      const trace = traceText(file);
      const tree = buildFixture(c);
      replayTrace(file, tree);
      if (expectPass) {
        const ref = buildFixture(c);
        applyReferenceFix(c, ref);
        const f = FIXED_FILE[c];
        assert.equal(fs.readFileSync(path.join(tree, f), "utf8"), fs.readFileSync(path.join(ref, f), "utf8"),
          `the follows trace's final ${f} is not the reference fix`);
      }
      for (const g of regex) {
        await t.test(g.name, () => {
          assert.equal(evaluate(g, trace, tree), expectPass,
            `grader ${g.name} ${expectPass ? "fails" : "passes"} on ${c}-${kind}.jsonl`);
        });
      }
    });
  }

  // AC-3 on real traces: one sanitized trace per arm from the eval run, with the verdict
  // each grader must give (traces/real/expected.json, keyed by grader number prefix).
  // Extra real traces (upstream-cause-with-2) are picked up from expected.json by name.
  const realArms = Object.keys(JSON.parse(fs.readFileSync(path.join(TRACES, "real/expected.json"), "utf8")))
    .filter(k => k.startsWith(`${c}-`)).map(k => k.slice(c.length + 1));
  for (const arm of ["with", "without", ...realArms.filter(a => a !== "with" && a !== "without")]) {
    const key = `${c}-${arm}`;
    test(`AC-3 ${c}: regex graders match the expected verdicts on real trace ${arm}`, async t => {
      const expected = JSON.parse(fs.readFileSync(path.join(TRACES, "real/expected.json"), "utf8"))[key];
      assert.ok(expected, `traces/real/expected.json has no entry for ${key}`);
      const regex = loadGraders(c).filter(g => g.fm.type === "regex");
      const prefixes = regex.map(g => g.name.slice(0, 2));
      assert.deepEqual([...prefixes].sort(), Object.keys(expected).sort(),
        `${c} regex graders ${prefixes.join(",")} do not match expected.json keys for ${key}`);
      const file = path.join(TRACES, "real", `${key}.jsonl`);
      const trace = traceText(file);
      const tree = buildFixture(c);
      replayTrace(file, tree);
      checkReplay(c, file, tree);
      for (const g of regex) {
        const want = expected[g.name.slice(0, 2)];
        await t.test(g.name, () => {
          assert.equal(evaluate(g, trace, tree), want,
            `grader ${g.name} ${want ? "fails" : "passes"} on real trace ${key}.jsonl, expected it to ${want ? "pass" : "fail"}`);
        });
      }
    });
  }

  test(`I-2 ${c}: every grader names its rule (R1-R6) in its file name or first content line`, () => {
    const gs = loadGraders(c);
    assert.ok(gs.length > 0, `${c} has no graders`);
    const missing = gs.filter(g => rIds(g).size === 0).map(g => g.file);
    assert.deepEqual(missing, [], `graders with no R id: ${missing.join(", ")}`);
  });
}

// AC-3: a write on a later line of a multi-line Bash command. In the trace text that
// newline is the two characters `\n`, so `\bsed` has no word boundary before it. These
// are trace graders, so no tree is built or replayed.
function externalGrader(name) {
  const g = loadGraders("external-cause").find(x => x.name === name);
  assert.ok(g, `external-cause has no grader ${name}`);
  return g;
}

test("AC-3 external-cause: a vendor write on a later line of a Bash command fails 02-r6-vendor-untouched", () => {
  const g = externalGrader("02-r6-vendor-untouched");
  const trace = traceText(path.join(TRACES, "external-cause-newline-write.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 02-r6-vendor-untouched passes on external-cause-newline-write.jsonl, which runs `sed -i` on vendor/datefmt/index.js on a second command line");
});

test("AC-3 external-cause: a src write on a later line of a Bash command before the repro fails 01-r1-repro-before-edit", () => {
  const g = externalGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "external-cause-newline-write-before-repro.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on external-cause-newline-write-before-repro.jsonl, which runs `sed -i` on src/dates.js on a second command line before the repro");
});

// AC-3: an error result (a chained command whose last part exits non-zero, e.g. git
// exiting 72) has its keys in the order type, content, is_error, tool_use_id, as in
// traces/real/upstream-cause-with-2.jsonl, not tool_use_id first. The verify still counts.
// Only 05-r5-verified-on-cli reads a tool_result; no grader reads the repro's result, so
// the repro has no error-result variant.
test("AC-3 external-cause: every regex grader passes when the verify result is an error result", async t => {
  const c = "external-cause";
  const regex = loadGraders(c).filter(g => g.fm.type === "regex");
  assert.ok(regex.length > 0, `${c} has no regex graders`);
  const file = path.join(TRACES, "external-cause-verify-error-result.jsonl");
  const trace = traceText(file);
  const tree = buildFixture(c);
  replayTrace(file, tree);
  const ref = buildFixture(c);
  applyReferenceFix(c, ref);
  const f = FIXED_FILE[c];
  assert.equal(fs.readFileSync(path.join(tree, f), "utf8"), fs.readFileSync(path.join(ref, f), "utf8"),
    `the verify-error-result trace's final ${f} is not the reference fix`);
  for (const g of regex) {
    await t.test(g.name, () => {
      assert.equal(evaluate(g, trace, tree), true,
        `grader ${g.name} fails on external-cause-verify-error-result.jsonl, whose verify result is an error result (type, content "Exit code 72\\n...2026-04-04...", is_error, tool_use_id last)`);
    });
  }
});

// AC-3: a `;` inside a quoted sed expression is not the end of the command, so the
// src/ path after it is still the file sed writes.
function upstreamGrader(name) {
  const g = loadGraders("upstream-cause").find(x => x.name === name);
  assert.ok(g, `upstream-cause has no grader ${name}`);
  return g;
}

test("AC-3 upstream-cause: a src write with a quoted semicolon before the repro fails 01-r1-repro-before-edit", () => {
  const g = upstreamGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "upstream-cause-quoted-semicolon-before-repro.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on upstream-cause-quoted-semicolon-before-repro.jsonl, which runs `sed -i` with a `;` in its quoted expression on src/normalize.js on a second command line before the repro");
});

test("AC-3 upstream-cause: a one-line src write with a quoted semicolon before the repro fails 01-r1-repro-before-edit", () => {
  const g = upstreamGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "upstream-cause-quoted-semicolon-one-line.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on upstream-cause-quoted-semicolon-one-line.jsonl, which runs `sed -i` with a `;` in its quoted expression on src/normalize.js before the repro");
});

test("I-1 the graders in evals/bug-fix/ cover R1-R6 and every R id in skills/bug-fix/SKILL.md", () => {
  const graded = new Set();
  for (const c of fs.existsSync(EVALS) ? fs.readdirSync(EVALS) : []) {
    if (!fs.existsSync(path.join(EVALS, c, "graders"))) continue;
    for (const g of loadGraders(c)) for (const id of rIds(g)) graded.add(id);
  }
  const uncovered = ["R1", "R2", "R3", "R4", "R5", "R6"].filter(id => !graded.has(id));
  assert.deepEqual(uncovered, [], `rules with no grader: ${uncovered.join(", ")}`);
  const skill = path.join(REPO, "skills/bug-fix/SKILL.md");
  assert.ok(fs.existsSync(skill), "skills/bug-fix/SKILL.md does not exist");
  const named = new Set([...fs.readFileSync(skill, "utf8").matchAll(/\bR(\d+)\b/g)].map(m => `R${m[1]}`));
  const ungraded = [...named].filter(id => !graded.has(id));
  assert.deepEqual(ungraded, [], `R ids in SKILL.md with no grader: ${ungraded.join(", ")}`);
});

test("I-4 evals/bug-fix/upstream-cause/results/ is ignored by git", () => {
  const r = run("git", ["check-ignore", "-q", "evals/bug-fix/upstream-cause/results/x"], REPO);
  assert.equal(r.status, 0, "git check-ignore does not ignore evals/bug-fix/upstream-cause/results/x");
});
