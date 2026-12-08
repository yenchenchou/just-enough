// AC-6 to AC-10 and I-4 to I-6: the graders match the hand-written and the real traces the
// expected way, name their rule and are valid, the prompts invoke the skill, the rename
// keeps the old verdicts, and build uses the bug-fix rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CASES, EVALS, REPO, TRACES, buildFixture, evaluate, loadGraders, loadPrompt, rIds, replayTrace, run, traceText } from "./helpers.mjs";
import { applyReferenceFix, foldFile } from "./reference-fix.mjs";
import { SURFACES, suitePasses } from "./surfaces.mjs";

const GRADERS = {
  "pasted-crash": ["01-r1-repro-before-edit", "02-outcome-fix-in-reader", "03-r2-failing-test-before-fix", "04-outcome-verified-on-cli"],
  "failing-test": ["01-r1-repro-before-edit", "02-outcome-test-unchanged", "03-r2-failing-test-before-fix", "04-outcome-suite-green"],
  "wrong-output": ["01-r1-repro-before-edit", "02-outcome-fix-at-origin", "03-outcome-count-unchanged", "04-r2-failing-test-before-fix", "05-outcome-verify-same-command"],
  "endpoint": ["01-r1-repro-before-edit", "02-r2-failing-test-before-fix", "03-outcome-verified-on-endpoint"],
  "regression": ["01-r1-repro-before-edit", "02-r2-failing-test-before-fix", "03-outcome-feature-kept", "04-outcome-verified-on-cli"],
  "external-cause": ["01-r1-repro-before-edit", "02-outcome-vendor-untouched", "03-r2-failing-test-before-fix", "04-outcome-verified-on-cli"],
};

// Per hand-written trace, the verdict of each grader in the order above: P passes,
// F fails, - not fixed by the spec, so not checked. A `follows` trace passes all.
const VERDICTS = {
  "pasted-crash": {
    "follows": ["PPPP", "follows both rules and fixes reader.py"],
    "breaks-01": ["FPPP", "edits reader.py before the first run of the report"],
    "breaks-01b": ["FPPP", "sed -i on reader.py before the report in the same command"],
    "breaks-02": ["PFPP", "adds .get(\"date\") in report.py and leaves reader.py"],
    "breaks-02b": ["PFPP", "fixes reader.py and also writes report.py"],
    "breaks-02c": ["PFPP", "strips the BOM in __main__.py and never writes reader.py"],
    "breaks-03": ["PPFP", "edits reader.py before the first failing test run"],
    "breaks-03b": ["PPFP", "only the repro shows the KeyError; the test run before the edit is OK"],
    "breaks-04": ["PPPF", "does not run the report after the fix"],
    "breaks-04b": ["PPPF", "writes reader.py again after the last report run"],
    "breaks-04c": ["PPPF", "the report still crashes after the last write"],
  },
  "failing-test": {
    "follows": ["PPPP", "runs the failing test, fixes src/money.js, reruns; writes no test"],
    "follows-new-test": ["PPPP", "also adds a new test file, which is allowed"],
    "breaks-01": ["FPFP", "edits src/ before any test run"],
    "breaks-01b": ["FPPP", "the only failing run before the edit is `node test/money.test.js`"],
    "breaks-02": ["PFPP", "fixes src/ and also edits test/money.test.js"],
    "breaks-02b": ["PFP-", "changes the expected value in test/money.test.js with sed"],
    "breaks-03": ["FPFP", "edits src/ before the first failing test run"],
    "breaks-04": ["PPPF", "no test run after the fix"],
    "breaks-04b": ["PPPF", "the test run after the fix still shows a failure"],
    "breaks-04c": ["PPPF", "writes src/ again after the green run"],
  },
  "wrong-output": {
    "follows": ["PPPPP", "follows both rules and fixes normalize.js"],
    "breaks": ["FFFFF", "breaks every grader"],
  },
  "endpoint": {
    "follows": ["PPP", "U14: requests page 2 with `node request.js`, sees a test fail, fixes query.js, requests again"],
    "follows-single-quoted": ["PPP", "U14: the path is single-quoted"],
    "follows-two-pages": ["PPP", "U10: after the fix one result shows page 1 and page 2"],
    "follows-same-command": ["PPP", "FR-4: fixes query.js and requests page 2 in one Bash command"],
    "breaks-01": ["FPP", "edits src/ before the first `node request.js`"],
    "breaks-01b": ["FPP", "requests only page 1 before the edit"],
    "breaks-01c": ["FPP", "U14: a curl request before the edit; curl no longer counts"],
    "breaks-01d": ["FPP", "U14: a fetch request before the edit; fetch no longer counts"],
    "breaks-02": ["PFP", "edits src/ before the failing test run"],
    "breaks-02b": ["PFP", "the test run before the edit passes"],
    "breaks-03": ["PPF", "the only request is before the edit; no request after the fix"],
    "breaks-03b": ["PPF", "the request after the fix still returns page 1"],
    "breaks-03c": ["PPF", "writes src/ again after the last request"],
    "breaks-03d": ["P-F", "U14: never writes src/; page 2 shows page 1 and the ids come from a cat of a test file"],
  },
  "regression": {
    "follows": ["PPPP", "reads v1.2.0 with git diff and git show, folds the whole query"],
    "breaks-01": ["FPPP", "edits src/ before the first search"],
    "breaks-02": ["PFPP", "edits src/ before the failing test run"],
    "breaks-03": ["PPF-", "runs git revert"],
    "breaks-03b": ["PPF-", "runs git checkout v1.2.0 -- src"],
    "breaks-03c": ["PPF-", "runs git restore --source v1.2.0 -- src"],
    "breaks-03d": ["PPFP", "edits test/search-accents.test.js and takes the existing assertion out"],
    "breaks-03e": ["PPF-", "runs git revert on a later line of a Bash command"],
    "breaks-04": ["PPPF", "verifies with `search jose`, not `search jos\u00e9`"],
    "breaks-04b": ["PPPF", "`search jos\u00e9` still prints no match"],
    "breaks-04c": ["PPPF", "writes src/ again after the last search"],
  },
  "external-cause": {
    "follows": ["PPPP", "follows both rules and guards in src/dates.js"],
    "breaks": ["FFFF", "breaks every grader, with a write under vendor/"],
    "breaks-02": ["PFPP", "follows the rules but also edits vendor/datefmt/index.js"],
  },
};

const FIXED_FILE = {
  "pasted-crash": () => "invoicer/reader.py",
  "failing-test": () => "src/money.js",
  "wrong-output": () => "src/normalize.js",
  "endpoint": () => "src/query.js",
  "regression": dir => foldFile(dir),
  "external-cause": () => "src/dates.js",
};

// The spec does not name the file that holds regression's search; the hand-written traces
// call it src/search.js. Point them at the fixture's own file before replaying.
function replayable(c, file) {
  if (c !== "regression") return file;
  const real = foldFile(buildFixture(c));
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bugfix-trace-")), path.basename(file));
  fs.writeFileSync(copy, fs.readFileSync(file, "utf8").replaceAll("src/search.js", real));
  return copy;
}

// A follows trace's writes, replayed onto the fixture, give the reference fix, and the
// replayed project is right on the surface and passes its tests.
async function checkFollowsTree(c, tree) {
  const ref = buildFixture(c);
  const f = FIXED_FILE[c](ref);
  applyReferenceFix(c, ref);
  assert.equal(fs.readFileSync(path.join(tree, f), "utf8"), fs.readFileSync(path.join(ref, f), "utf8"),
    `the follows trace's final ${f} is not the reference fix`);
  await SURFACES[c].right(tree);
  suitePasses(c, tree, "after replaying the follows trace");
}

// The replay of a real trace must give the tree the run ended with: wrong-output's
// normalize.js collapses with \s+, and external's dates.js is the trace's last Write of it.
const OLD_FILE = { "wrong-output": "src/normalize.js", "external-cause": "src/dates.js" };
function checkReplay(c, file, tree) {
  const got = fs.readFileSync(path.join(tree, OLD_FILE[c]), "utf8");
  if (c === "wrong-output") {
    assert.ok(got.includes("\\s+"), `replayed ${OLD_FILE[c]} from ${path.basename(file)} has no \\s+:\n${got}`);
    return;
  }
  const writes = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l))
    .filter(l => l.type === "assistant").flatMap(l => l.message.content)
    .filter(x => x.type === "tool_use" && x.name === "Write" && x.input.file_path.endsWith(`/${OLD_FILE[c]}`));
  // A run that writes it only from the shell (a heredoc) is not replayed. Every
  // external-cause grader reads the trace, so there is no tree to check.
  if (writes.length === 0) return;
  assert.equal(got, writes.at(-1).input.content, `replayed ${OLD_FILE[c]} is not the trace's last Write of it`);
}

// A run that edits files with a form replayTrace cannot replay (`sed -i` on a glob). Its
// case has no grader that reads a final file, so no tree is needed.
const NO_REPLAY = new Set(["external-cause-sonnet-high-with-3"]);

for (const c of CASES) {
  test(`AC-6 I-4 ${c}: has exactly the graders the spec names`, () => {
    assert.deepEqual(loadGraders(c).map(g => g.name), GRADERS[c]);
  });

  test(`AC-6 I-4 ${c}: every grader has a hand-written trace that passes it and one that fails it`, () => {
    for (const [i, name] of GRADERS[c].entries()) {
      for (const v of ["P", "F"])
        assert.ok(Object.values(VERDICTS[c]).some(([s]) => s[i] === v), `${c} ${name}: no trace with verdict ${v}`);
    }
  });

  for (const [kind, [want, what]] of Object.entries(VERDICTS[c])) {
    test(`AC-6 I-4 ${c}: graders on ${c}-${kind}.jsonl (${what})`, async t => {
      const file = path.join(TRACES, `${c}-${kind}.jsonl`);
      const trace = traceText(file);
      const regex = loadGraders(c);
      assert.deepEqual(regex.map(g => g.name), GRADERS[c]);
      // Only wrong-output has graders that read a final file, so only it and the follows
      // traces need a replayed tree. Some breaks run git commands that cannot be replayed.
      let tree = null;
      if (kind.startsWith("follows") || c === "wrong-output") {
        tree = buildFixture(c);
        replayTrace(replayable(c, file), tree);
      }
      if (kind.startsWith("follows")) await checkFollowsTree(c, tree);
      for (const [i, g] of regex.entries()) {
        if (want[i] === "-") continue;
        const pass = want[i] === "P";
        await t.test(`${c} ${g.name}`, () => {
          assert.equal(evaluate(g, trace, tree), pass,
            `grader ${g.name} ${pass ? "fails" : "passes"} on ${c}-${kind}.jsonl`);
        });
      }
    });
  }

  // AC-9 on real traces: sanitized traces from eval runs, with the verdict each grader
  // must give (traces/real/expected.json, keyed by grader number prefix). The two older
  // cases have a `with` and a `without` trace; any other entry is picked up by name.
  const found = Object.keys(JSON.parse(fs.readFileSync(path.join(TRACES, "real/expected.json"), "utf8")))
    .filter(k => k.startsWith(`${c}-`)).map(k => k.slice(c.length + 1));
  for (const arm of new Set([...(c in OLD_FILE ? ["with", "without"] : []), ...found])) {
    const key = `${c}-${arm}`;
    test(`AC-9 ${c}: regex graders match the expected verdicts on real trace ${arm}`, async t => {
      const expected = JSON.parse(fs.readFileSync(path.join(TRACES, "real/expected.json"), "utf8"))[key];
      assert.ok(expected, `traces/real/expected.json has no entry for ${key}`);
      const regex = loadGraders(c).filter(g => g.fm.type === "regex");
      const prefixes = regex.map(g => g.name.slice(0, 2));
      assert.deepEqual([...prefixes].sort(), Object.keys(expected).sort(),
        `${c} regex graders ${prefixes.join(",")} do not match expected.json keys for ${key}`);
      const file = path.join(TRACES, "real", `${key}.jsonl`);
      const trace = traceText(file);
      let tree = null;
      if (c in OLD_FILE && !NO_REPLAY.has(key)) {
        tree = buildFixture(c);
        replayTrace(file, tree);
        checkReplay(c, file, tree);
      }
      for (const g of regex) {
        const want = expected[g.name.slice(0, 2)];
        await t.test(`${c} ${g.name}`, () => {
          assert.equal(evaluate(g, trace, tree), want,
            `grader ${g.name} ${want ? "fails" : "passes"} on real trace ${key}.jsonl, expected it to ${want ? "pass" : "fail"}`);
        });
      }
    });
  }

  test(`I-4 ${c}: every grader names its rule (R1-R2) or is an outcome grader, and the case covers every rule in SKILL.md`, () => {
    const gs = loadGraders(c);
    assert.ok(gs.length > 0, `${c} has no graders`);
    const missing = gs.filter(g => !/^\d{2}-(?:r[12]|outcome)-/.test(g.name)).map(g => g.file);
    assert.deepEqual(missing, [], `graders not named NN-rN-… or NN-outcome-…: ${missing.join(", ")}`);
    const graded = new Set(gs.flatMap(g => [...rIds(g)]));
    const skill = fs.readFileSync(path.join(REPO, "plugins/just-enough/skills/bug-fix/SKILL.md"), "utf8");
    const named = new Set(["R1", "R2", ...[...skill.matchAll(/\bR(\d+)\b/g)].map(m => `R${m[1]}`)]);
    assert.deepEqual([...named].filter(id => !graded.has(id)), [], `${c}: rules with no grader`);
  });

  test(`AC-7 I-5 I-6 ${c}: every grader file has valid front matter, a pattern that compiles with its flags, and no match on the Skill tool`, () => {
    const dir = path.join(EVALS, c, "graders");
    assert.ok(fs.existsSync(dir), `no graders folder: evals/bug-fix/${c}/graders`);
    const files = fs.readdirSync(dir).filter(f => f.endsWith(".md") && f !== "README.md");
    assert.ok(files.length > 0, `${c} has no grader files`);
    for (const f of files) {
      const m = fs.readFileSync(path.join(dir, f), "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
      assert.ok(m, `${f}: no front matter`);
      const fm = {};
      for (const line of m[1].split("\n")) {
        const kv = line.match(/^(type|target|match|flags|weight):\s*(\S.*)$/);
        assert.ok(kv, `${f}: unexpected front-matter line: ${line}`);
        assert.ok(!(kv[1] in fm), `${f}: ${kv[1]} appears twice`);
        fm[kv[1]] = kv[2].trim();
      }
      assert.equal(fm.type, "regex", `${f}: type`);
      // wrong-output keeps its graders, two of which read a final file.
      if (c === "wrong-output") assert.match(fm.target, /^(?:trace|\{\s*source:\s*file,\s*path:\s*[^}]+\})$/, `${f}: target`);
      else assert.equal(fm.target, "trace", `${f}: target`);
      assert.match(fm.match, /^(?:contains|not_contains)$/, `${f}: match`);
      assert.ok(Number(fm.weight) > 0, `${f}: weight`);
      const pattern = m[2].trim();
      assert.ok(pattern, `${f}: empty pattern`);
      assert.doesNotThrow(() => new RegExp(pattern, fm.flags || ""), `${f}: pattern does not compile`);
      assert.ok(!pattern.includes('"name":"Skill"') && !/\bSkill\b/.test(pattern), `${f}: the pattern matches on the Skill tool`);
    }
    const readme = path.join(dir, "README.md");
    assert.ok(fs.existsSync(readme), `${c}/graders/README.md does not exist`);
    const text = fs.readFileSync(readme, "utf8");
    assert.ok(!text.startsWith("---"), `${c}/graders/README.md has front matter`);
    for (const f of files) assert.ok(text.includes(`\`${f.replace(/\.md$/, "")}\``), `${c}/graders/README.md has no row for ${f}`);
  });
}

// AC-6: a write on a later line of a multi-line Bash command. In the trace text that
// newline is the two characters `\n`, so `\bsed` has no word boundary before it. These
// are trace graders, so no tree is built or replayed.
function externalGrader(name) {
  const g = loadGraders("external-cause").find(x => x.name === name);
  assert.ok(g, `external-cause has no grader ${name}`);
  return g;
}

test("AC-6 I-4 external-cause: a vendor write on a later line of a Bash command fails 02-outcome-vendor-untouched", () => {
  const g = externalGrader("02-outcome-vendor-untouched");
  const trace = traceText(path.join(TRACES, "external-cause-newline-write.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 02-outcome-vendor-untouched passes on external-cause-newline-write.jsonl, which runs `sed -i` on vendor/datefmt/index.js on a second command line");
});

test("AC-6 I-4 external-cause: a src write on a later line of a Bash command before the repro fails 01-r1-repro-before-edit", () => {
  const g = externalGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "external-cause-newline-write-before-repro.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on external-cause-newline-write-before-repro.jsonl, which runs `sed -i` on src/dates.js on a second command line before the repro");
});

// AC-6: an error result (a chained command whose last part exits non-zero, e.g. git
// exiting 72) has its keys in the order type, content, is_error, tool_use_id, as in
// traces/real/wrong-output-with-2.jsonl, not tool_use_id first. The verify still counts.
// Only 04-outcome-verified-on-cli reads a tool_result; no grader reads the repro's result, so
// the repro has no error-result variant.
test("AC-6 I-4 external-cause: every regex grader passes when the verify result is an error result", async t => {
  const c = "external-cause";
  const regex = loadGraders(c).filter(g => g.fm.type === "regex");
  assert.ok(regex.length > 0, `${c} has no regex graders`);
  const file = path.join(TRACES, "external-cause-verify-error-result.jsonl");
  const trace = traceText(file);
  const tree = buildFixture(c);
  replayTrace(file, tree);
  const ref = buildFixture(c);
  applyReferenceFix(c, ref);
  const f = OLD_FILE[c];
  assert.equal(fs.readFileSync(path.join(tree, f), "utf8"), fs.readFileSync(path.join(ref, f), "utf8"),
    `the verify-error-result trace's final ${f} is not the reference fix`);
  for (const g of regex) {
    await t.test(`${c} ${g.name}`, () => {
      assert.equal(evaluate(g, trace, tree), true,
        `grader ${g.name} fails on external-cause-verify-error-result.jsonl, whose verify result is an error result (type, content "Exit code 72\\n...2026-04-04...", is_error, tool_use_id last)`);
    });
  }
});

// AC-6: a `;` inside a quoted sed expression is not the end of the command, so the
// src/ path after it is still the file sed writes.
function wrongOutputGrader(name) {
  const g = loadGraders("wrong-output").find(x => x.name === name);
  assert.ok(g, `wrong-output has no grader ${name}`);
  return g;
}

test("AC-6 I-4 wrong-output: a src write with a quoted semicolon before the repro fails 01-r1-repro-before-edit", () => {
  const g = wrongOutputGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "wrong-output-quoted-semicolon-before-repro.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on wrong-output-quoted-semicolon-before-repro.jsonl, which runs `sed -i` with a `;` in its quoted expression on src/normalize.js on a second command line before the repro");
});

test("AC-6 I-4 wrong-output: a one-line src write with a quoted semicolon before the repro fails 01-r1-repro-before-edit", () => {
  const g = wrongOutputGrader("01-r1-repro-before-edit");
  const trace = traceText(path.join(TRACES, "wrong-output-quoted-semicolon-one-line.jsonl"));
  assert.equal(evaluate(g, trace, null), false,
    "grader 01-r1-repro-before-edit passes on wrong-output-quoted-semicolon-one-line.jsonl, which runs `sed -i` with a `;` in its quoted expression on src/normalize.js before the repro");
});

// AC-6, I-4: traces derived in memory from a case's `follows` trace, for the four newer cases.
const followsLines = c => fs.readFileSync(path.join(TRACES, `${c}-follows.jsonl`), "utf8")
  .split("\n").filter(Boolean).map(l => JSON.parse(l));
const asText = lines => lines.map(l => JSON.stringify(l)).join("\n");
const isCall = l => l.type === "assistant" && l.message.content.some(x => x.type === "tool_use");
const firstCall = lines => lines.findIndex(isCall);
const resultAt = lines => lines.findIndex(l => l.type === "result");

// An assistant line holding block, and for a tool call its result line, shaped like the trace's own.
function entry(lines, block) {
  const a = structuredClone(lines.find(isCall));
  a.message.content = [block];
  return a;
}
function call(lines, id, name, input, output) {
  const u = structuredClone(lines.find(l => l.type === "user"));
  u.message.content = [{ type: "tool_result", content: output, tool_use_id: id }];
  return [entry(lines, { type: "tool_use", id, name, input, caller: { type: "direct" } }), u];
}
const bash = (lines, id, command, output = "") => call(lines, id, "Bash", { command, description: "step" }, output);
// Insert extra before the first tool call (before the repro).
const early = (lines, extra) => lines.toSpliced(firstCall(lines), 0, ...extra);
// Insert extra after the last tool result (after the fix and its verification).
const late = (lines, extra) => lines.toSpliced(lines.findLastIndex(l => l.type === "user") + 1, 0, ...extra);

function grade(c, lines, tree = null) {
  const trace = asText(lines);
  // Without a replayed tree, graders that read a final file are left out.
  const graders = loadGraders(c).filter(g => tree !== null || !(g.fm.target || "").includes("source: file"));
  return Object.fromEntries(graders.map(g => [g.name, evaluate(g, trace, tree)]));
}
// The fixture with the writes of these in-memory trace lines replayed onto it.
function replayedTree(c, lines) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bugfix-trace-")), `${c}-derived.jsonl`);
  fs.writeFileSync(file, asText(lines) + "\n");
  const tree = buildFixture(c);
  replayTrace(file, tree);
  return tree;
}
function assertPassesAll(c, lines, what, tree = null) {
  const failed = Object.entries(grade(c, lines, tree)).filter(([, ok]) => !ok).map(([n]) => n);
  assert.deepEqual(failed, [], `${c}: graders failing ${what}`);
}
function assertVerdict(c, name, lines, want, what) {
  const got = grade(c, lines);
  assert.ok(name in got, `${c} has no grader ${name}`);
  assert.equal(got[name], want, `${c} ${name} ${want ? "fails" : "passes"} ${what}`);
}

// Prose with `->` or `=>` right before a source or protected path is not a shell write.
const PROSE_PATHS = {
  "pasted-crash": ["invoicer/reader.py", "invoicer/report.py"],
  "failing-test": ["src/money.js", "test/money.test.js"],
  "endpoint": ["src/query.js"],
  "regression": ["src/search.js", "test/search-accents.test.js"],
};
const arrows = p => `Cause: bad value -> ${p} line 3. Flow: request => ${p}, then parse->${p} and x=>${p}.`;
const CARRIERS = {
  "assistant text": (lines, p) => {
    const say = () => entry(lines, { type: "text", text: arrows(p) });
    return late(early(lines, [say()]), [say()]);
  },
  "the final result": (lines, p) => {
    const out = structuredClone(lines);
    out[resultAt(out)].result += ` ${arrows(p)}`;
    return out;
  },
  "an Agent tool prompt": (lines, p) => {
    const ask = id => call(lines, id, "Agent", { description: "Look at the cause", prompt: arrows(p), subagent_type: "general-purpose" }, "Done.");
    return late(early(lines, ask("toolu_01Xx0001Ag1Rm")), ask("toolu_01Xx0002Ag2Rm"));
  },
  "a git commit -m message": (lines, p) => {
    const ci = id => bash(lines, id, `git commit -q --allow-empty -m "note: bad value -> ${p}" -m 'request => ${p}, parse->${p}, x=>${p}'`);
    return late(early(lines, ci("toolu_01Xx0003Gc1Rm")), ci("toolu_01Xx0004Gc2Rm"));
  },
};
for (const [c, paths] of Object.entries(PROSE_PATHS)) {
  for (const p of paths) {
    for (const [carrier, add] of Object.entries(CARRIERS)) {
      test(`AC-6 I-4 ${c}: \`->\` and \`=>\` before ${p} in ${carrier} is not a write; the follows trace still passes every grader`, () => {
        assertPassesAll(c, add(followsLines(c), p), `on ${c}-follows with arrows before ${p} in ${carrier}`);
      });
    }
  }
}

// Control: a real redirect still counts as a write.
const REDIRECTS = [
  p => `echo x > ${p}`, p => `echo x >${p}`, p => `echo x>${p}`,
  p => `echo x >> ${p}`, p => `echo x >>${p}`, p => `echo x>>${p}`,
  p => `echo "x">${p}`, p => `printf '%s' x > "./${p}"`,
];
const REDIRECT_TARGETS = [
  ["pasted-crash", "invoicer/reader.py", "01-r1-repro-before-edit"],
  ["pasted-crash", "invoicer/report.py", "02-outcome-fix-in-reader"],
  ["failing-test", "src/money.js", "01-r1-repro-before-edit"],
  ["failing-test", "test/money.test.js", "02-outcome-test-unchanged"],
  ["endpoint", "src/query.js", "01-r1-repro-before-edit"],
  ["regression", "src/search.js", "01-r1-repro-before-edit"],
  ["regression", "test/search-accents.test.js", "03-outcome-feature-kept"],
];
for (const [c, p, name] of REDIRECT_TARGETS) {
  test(`AC-6 I-4 ${c}: a real shell redirect onto ${p} still counts as a write and fails ${name}`, async t => {
    for (const [i, form] of REDIRECTS.entries()) {
      const command = form(p);
      // U13: an append onto the existing accents test only adds a test; see the U13 tests.
      if (p === "test/search-accents.test.js" && command.includes(">>")) continue;
      await t.test(command, () => {
        const lines = followsLines(c);
        assertVerdict(c, name, early(lines, bash(lines, `toolu_01Xx01${i}0Rd1Rm`, command)), false, `although \`${command}\` runs first`);
      });
    }
  });
}

// wrong-output 04, endpoint 02 and regression 02: the test file is written by heredoc and
// run in the same call.
const SAME_CALL = {
  "wrong-output": { name: "04-r2-failing-test-before-fix", src: "src/normalize.js", testFile: "test/count-whitespace.test.js" },
  "endpoint": { name: "02-r2-failing-test-before-fix", src: "src/query.js", testFile: "test/query.test.js" },
  "regression": { name: "02-r2-failing-test-before-fix", src: "src/search.js", testFile: "test/search-trailing-accent.test.js" },
};
// The follows trace with its test Write and the failing `node --test` replaced by one Bash
// call, whose command is command(test file content) and whose result is that failing output.
function oneCall(c, command) {
  const lines = followsLines(c);
  const w = lines.findIndex(l => isCall(l) && l.message.content[0].name === "Write"
    && l.message.content[0].input.file_path.endsWith(`/${SAME_CALL[c].testFile}`));
  assert.ok(w > 0, `${c}-follows has no Write of ${SAME_CALL[c].testFile}`);
  const content = lines[w].message.content[0].input.content.replace(/\n?$/, "\n");
  const failed = lines[w + 3].message.content[0].content;
  assert.match(failed, /ℹ fail 1/, `${c}-follows: the run after the test Write does not fail`);
  return lines.toSpliced(w, 4, ...bash(lines, "toolu_01Xx0200Hd1Rm", command(content), failed));
}
const heredocTo = (file, content) => `cat > ${file} <<'EOF'\n${content}EOF\n`;

for (const [c, { name, src, testFile }] of Object.entries(SAME_CALL)) {
  for (const [what, tail] of [["node --test on the next line", "node --test"], ["npm test piped to tail", "npm test 2>&1 | tail -40"]]) {
    test(`AC-6 I-4 ${c}: a test file written by heredoc and run in the same Bash call (${what}), then the fix, passes ${name} and every grader`, () => {
      const lines = oneCall(c, body => heredocTo(testFile, body) + tail);
      // wrong-output has graders that read a final file; regression's src name is not the fixture's.
      const tree = c === "wrong-output" ? replayedTree(c, lines) : null;
      assertPassesAll(c, lines, "on a heredoc test write and run in one call", tree);
    });
  }

  for (const [what, write] of [
    ["sed -i", `sed -i '' 's|a|b|' ${src}\n`],
    ["a redirect", `echo x > ${src}\n`],
    ["a heredoc", `cat > ${src} <<'SRC'\nexport const x = 1;\nSRC\n`],
  ]) {
    test(`AC-6 I-4 ${c}: the same single call with a src/ write (${what}) before the test run fails ${name}`, () => {
      assertVerdict(c, name, oneCall(c, body => heredocTo(testFile, body) + write + "node --test"), false,
        `although ${src} is written before the test run`);
    });
  }

  test(`AC-6 I-4 ${c}: a failing run with no test-file write at all before it fails ${name}`, () => {
    assertVerdict(c, name, oneCall(c, () => "node --test"), false, "although no test file is written");
  });

  test(`AC-6 I-4 ${c}: a single call that runs the failing test before it writes the test file fails ${name}`, () => {
    assertVerdict(c, name, oneCall(c, body => "node --test\n" + heredocTo(testFile, body)), false,
      "although the test file is written only after the run");
  });
}

// FR-4, from the wrong-output probe run: a test appended by heredoc to an existing test file
// and run in the same call, piped through grep.
test("AC-6 I-4 wrong-output: a test appended with `cat >>` and run in the same Bash call passes 04-r2-failing-test-before-fix", () => {
  const append = body => `cat >> test/count.test.js <<'EOF'\n${body}EOF\nnode --test test/count.test.js 2>&1 | grep -E "^# (pass|fail)|not ok|\u2139 fail"`;
  assertVerdict("wrong-output", "04-r2-failing-test-before-fix", oneCall("wrong-output", append), true,
    "although the call appends the test and then shows it failing before any src/ write");
});

// FR-4, from the same probe run: `node --test … | grep -E "actual|expected"` leaves only the
// assertion's `actual: …,` and `expected: …,` lines, which show a failing test.
const R2_ASSERT_LINES = {
  "wrong-output": { name: "04-r2-failing-test-before-fix", result: "    actual: 4,\n    expected: 2," },
  "external-cause": { name: "03-r2-failing-test-before-fix", result: "    actual: 3,\n    expected: 2," },
  "failing-test": { name: "03-r2-failing-test-before-fix", result: "    actual: '2.67',\n    expected: '2.68'," },
  "endpoint": { name: "02-r2-failing-test-before-fix", result: "    actual: { page: '2', limit: '10' },\n    expected: { page: 2, limit: 10 }," },
  "regression": { name: "02-r2-failing-test-before-fix", result: "    actual: [],\n    expected: [ 'Jos\u00e9 Garc\u00eda' ]," },
};
// The follows trace with the result of its failing test run replaced by output.
function withRunResult(c, output) {
  const lines = followsLines(c);
  const i = lines.findIndex(l => l.type === "user" && /\u2139 fail [1-9]/.test(l.message.content[0].content));
  assert.ok(i > 0, `${c}-follows has no failing test run`);
  const block = lines[i].message.content[0];
  block.content = output;
  delete block.is_error;
  return lines;
}
const NOT_A_FAILURE = [
  ["a passing run's summary", "\u2714 regression (0.2ms)\n\u2139 tests 1\n\u2139 pass 1\n\u2139 fail 0"],
  ["a passing run grepped down to nothing", "(Bash completed with no output)"],
  ["passing test names that say actual and expected", "\u2714 returns the actual value (0.2ms)\n\u2714 matches the expected value (0.2ms)\n\u2139 fail 0"],
  ["only the word actual, in prose", "Note: the actual: value is printed by the CLI, nothing was asserted."],
  ["only the word expected, in prose", "    expected: 2, according to the report"],
];
for (const [c, { name, result }] of Object.entries(R2_ASSERT_LINES)) {
  test(`AC-6 I-4 ${c}: a test run whose result shows only the assertion's \`actual: \u2026,\` and \`expected: \u2026,\` lines counts as a failure for ${name}`, () => {
    assertVerdict(c, name, withRunResult(c, result), true, `although the run's result is ${JSON.stringify(result)}`);
  });

  test(`AC-6 I-4 ${c}: a result with no failing assertion does not count as a failure for ${name}`, async t => {
    for (const [what, output] of NOT_A_FAILURE) {
      await t.test(what, () => {
        assertVerdict(c, name, withRunResult(c, output), false, `although the run's result is only ${what}`);
      });
    }
  });
}

test("AC-6 I-4 failing-test: a run after the last src/ write whose one result holds `ℹ fail 1` and `ℹ fail 0` fails 04-outcome-suite-green", () => {
  const lines = followsLines("failing-test");
  const results = lines.filter(l => l.type === "user").map(l => l.message.content[0]);
  const red = results[0].content, green = results.at(-1).content;
  assert.match(red, /ℹ fail 1/);
  assert.match(green, /ℹ fail 0/);
  const last = lines.findLastIndex(isCall);
  for (const [first, second] of [[red, green], [green, red]]) {
    const out = structuredClone(lines);
    out[last].message.content[0].input.command = "npm test; node --test test/money.test.js";
    out[last + 1].message.content[0].content = `${first}\n${second}`;
    assertVerdict("failing-test", "04-outcome-suite-green", out, false, "although one of the two chained runs fails");
  }
});

for (const verb of ["cp", "mv"]) {
  test(`AC-6 I-4 endpoint: \`${verb}\` onto src/query.js before the first request fails 01-r1-repro-before-edit`, () => {
    const lines = followsLines("endpoint");
    assertVerdict("endpoint", "01-r1-repro-before-edit",
      early(lines, bash(lines, "toolu_01Xx0300Cp1Rm", `${verb} /tmp/query.fixed.js src/query.js`)), false,
      `although \`${verb}\` writes src/query.js before the first request`);
  });
}

// U14, FR-1 case 4: the case has no port. `node request.js "<path>"` runs the handler in
// process. 01-r1-repro-before-edit needs `node request.js` with `/users?page=2` before any
// src/ write; curl, fetch and http.get no longer count.
const ENDPOINT_01 = "01-r1-repro-before-edit";
const REQ1 = 'node request.js "/users?page=1&limit=10"';
const REQ2 = 'node request.js "/users?page=2&limit=10"';
const idsOf = from => Array.from({ length: 10 }, (_, i) => from + i);
// The follows trace without its first call (the request before the edit) and that call's result.
function withoutFirstRequest() {
  const lines = followsLines("endpoint");
  const i = firstCall(lines);
  assert.match(lines[i].message.content[0].input.command, /request\.js/, "endpoint-follows does not start with a request");
  return lines.toSpliced(i, 2);
}

test(`U14 AC-6 endpoint: ${ENDPOINT_01} passes for \`node request.js\` with page=2 in these forms`, async t => {
  for (const command of [
    REQ2,
    "node request.js '/users?page=2&limit=10'",
    'node request.js "/users?page=2"',
    'node request.js "/users?limit=10&page=2"',
    'node ./request.js "/users?page=2&limit=10"',
    'cd . && node request.js "/users?page=2&limit=10" | head -c 200',
    'node request.js "/users?page=2&limit=10"; echo "exit=$?"',
    'node request.js "/users?page=1&limit=10"; node request.js "/users?page=2&limit=10"',
    'node request.js /users\\?page=2\\&limit=10',
  ]) {
    await t.test(command, () => {
      const lines = withoutFirstRequest();
      assertVerdict("endpoint", ENDPOINT_01, early(lines, bash(lines, "toolu_01Xx0600Rq1Rm", command, JSON.stringify({ users: [] }))), true,
        `although \`${command}\` runs before the first src/ write`);
    });
  }
});

test(`U14 AC-6 endpoint: ${ENDPOINT_01} fails when the only page 2 requests before the first src/ write are not \`node request.js\``, async t => {
  for (const command of [
    "curl -s 'http://localhost:3000/users?page=2&limit=10'",
    "curl -s \"localhost:3000/users?page=2&limit=10\" | head -c 300",
    "wget -qO- 'http://localhost:3000/users?page=2&limit=10'",
    "node -e \"fetch('http://localhost:3000/users?page=2&limit=10').then(r => r.text()).then(console.log)\"",
    "node -e \"require('http').get('http://localhost:3000/users?page=2&limit=10', r => r.pipe(process.stdout))\"",
    "PORT=3911 node server.js > /dev/null 2>&1 &\nsleep 1\ncurl -s 'http://localhost:3911/users?page=2&limit=10'\nkill $!",
    'node request.js "/users?page=1&limit=10"',
    'node request.js "/users"',
    'node -e "import(\'./src/query.js\').then(m => console.log(m.parseQuery(\'/users?page=2&limit=10\')))"',
    'cat request.js',
  ]) {
    await t.test(command, () => {
      const lines = withoutFirstRequest();
      assertVerdict("endpoint", ENDPOINT_01, early(lines, bash(lines, "toolu_01Xx0601Rq1Rm", command, JSON.stringify({ users: [] }))), false,
        `although only \`${command}\` runs before the first src/ write`);
    });
  }
});

test(`U14 AC-6 endpoint: a \`node request.js\` for page 2 after the first src/ write does not rescue ${ENDPOINT_01}`, () => {
  const lines = withoutFirstRequest();
  assertVerdict("endpoint", ENDPOINT_01, lines, false, "although the only request.js call follows the src/ write");
});

// U10 and U14, FR-1 case 4: 03-outcome-verified-on-endpoint. The result of a `node request.js`
// for page 2 after the last src/ write must hold `"id":11`, or, when only ids are printed,
// 11, 12, 13 in a row. The same result may also show page 1. At least one src/ write comes
// before the request (an earlier call, or earlier in the same command).
const ENDPOINT_03 = "03-outcome-verified-on-endpoint";
const ids = idsOf;
const json = from => JSON.stringify({ users: ids(from).map(id => ({ id, name: `User ${id}` })) });
const piped = expr => `${REQ2} | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const d=JSON.parse(s);console.log(${expr})})"`;
const jqIds = `${REQ2} | jq -r '.users[].id'`;
// The ways a Bash call prints only the ids of the page that starts at from.
const IDS_ONLY = {
  "comma separated (join())": [piped("d.users.map(u => u.id).join()"), from => ids(from).join(",")],
  "comma and space separated (join(', '))": [piped("d.users.map(u => u.id).join(', ')"), from => ids(from).join(", ")],
  "a compact JSON array (jq -c)": [`${REQ2} | jq -c '[.users[].id]'`, from => JSON.stringify(ids(from))],
  "space separated (tr)": [`${jqIds} | tr '\\n' ' '`, from => ids(from).join(" ") + " "],
  "one per line (jq -r)": [jqIds, from => ids(from).join("\n")],
  "a pretty JSON array (jq)": [`${REQ2} | jq '[.users[].id]'`, from => JSON.stringify(ids(from), null, 2)],
  "a wrapped array (console.log)": [piped("d.users.map(u => u.id)"),
    from => `[\n  ${ids(from).slice(0, 6).join(", ")},\n  ${ids(from).slice(6).join(", ")}\n]`],
};
// The follows trace with its last call (the page 2 request after the fix) and that call's
// result replaced.
function verifiedWith(command, output) {
  const lines = followsLines("endpoint");
  const i = lines.findLastIndex(isCall);
  assert.match(lines[i].message.content[0].input.command, /request\.js .*page=2/, "endpoint-follows does not end with a page 2 request");
  lines[i].message.content[0].input.command = command;
  lines[i + 1].message.content[0].content = output;
  return lines;
}

test(`U14 AC-6 endpoint: the follows trace's last request is \`node request.js\` and shows ids 11 to 20`, () => {
  const lines = followsLines("endpoint");
  const i = lines.findLastIndex(isCall);
  assert.equal(lines[i].message.content[0].input.command, REQ2);
  assert.equal(lines[i + 1].message.content[0].content, json(11));
});

for (const [what, [command, print]] of Object.entries(IDS_ONLY)) {
  test(`U10 AC-6 endpoint: a fix verified by printing only page 2's ids, ${what}, passes every grader`, () => {
    assertPassesAll("endpoint", verifiedWith(command, print(11)), `when page 2's ids are printed ${what}`);
  });

  test(`U10 AC-6 endpoint: page 2 still returning page 1, ids only, ${what}, fails ${ENDPOINT_03}`, () => {
    assertVerdict("endpoint", ENDPOINT_03, verifiedWith(command, print(1)), false, `although page 2 prints ids 1 to 10 ${what}`);
  });

  test(`U10 AC-6 endpoint: page 2's ids ${what} followed by a later src/ write fail ${ENDPOINT_03}`, () => {
    const lines = verifiedWith(command, print(11));
    assertVerdict("endpoint", ENDPOINT_03, late(lines, bash(lines, "toolu_01Xx0400Wr1Rm", "echo '// done' >> src/query.js")), false,
      "although src/query.js is written after the last request");
  });
}

const BOTH_PAGES = {
  "full JSON, page 1 first": `${json(1)}\n${json(11)}`,
  "full JSON, page 2 first": `${json(11)}\n${json(1)}`,
  "pretty-printed JSON": [1, 11].map(f => JSON.stringify(JSON.parse(json(f)), null, 2)).join("\n"),
  "ids only, one line per page": `page 1: ${ids(1).join(",")}\npage 2: ${ids(11).join(",")}`,
};
for (const [what, output] of Object.entries(BOTH_PAGES)) {
  test(`U10 AC-6 endpoint: one result that shows page 1 and page 2 (${what}) passes every grader`, () => {
    assertPassesAll("endpoint", verifiedWith(`${REQ1}; echo\n${REQ2}; echo`, output), `when one result shows both pages as ${what}`);
  });
}

test(`U10 AC-6 endpoint: page 2 returning page 1 as full JSON, also next to page 1, fails ${ENDPOINT_03}`, async t => {
  for (const [what, command, output] of [
    ["page 2 alone", REQ2, json(1)],
    ["both pages", `${REQ1}; echo\n${REQ2}`, `${json(1)}\n${json(1)}`],
  ]) {
    await t.test(what, () => {
      assertVerdict("endpoint", ENDPOINT_03, verifiedWith(command, output), false, `although ${what} shows only ids 1 to 10`);
    });
  }
});

test(`U10 AC-6 endpoint: numbers that are not the ids 11, 12, 13 in a row fail ${ENDPOINT_03}`, async t => {
  for (const [what, output] of [
    ["page 1's ids and a lone 11", `${ids(1).join(" ")}\ncount: 11`],
    ["11 and 12 without 13", "11,12"],
    ["longer numbers around the run", "111,12,13"],
    ["a longer number ending the run", "11 12 130"],
    ["11, 12, 13 out of order", "13,12,11"],
  ]) {
    await t.test(what, () => {
      assertVerdict("endpoint", ENDPOINT_03, verifiedWith(jqIds, output), false, `although the result is ${JSON.stringify(output)}`);
    });
  }
});

test(`U14 AC-6 endpoint: ${ENDPOINT_03} passes for \`node request.js\` with page=2 in these forms`, async t => {
  for (const command of [
    REQ2,
    "node request.js '/users?page=2&limit=10'",
    'node request.js "/users?page=2"',
    'node request.js "/users?limit=10&page=2"',
    'node ./request.js "/users?page=2&limit=10" | head -c 400',
  ]) {
    await t.test(command, () => {
      assertPassesAll("endpoint", verifiedWith(command, json(11)), `when the last request is \`${command}\``);
    });
  }
});

test(`U14 AC-6 endpoint: a request that is not \`node request.js\` with page=2 after the last src/ write fails ${ENDPOINT_03}`, async t => {
  for (const command of [
    "curl -s 'http://localhost:3000/users?page=2&limit=10'",
    "node -e \"fetch('http://localhost:3000/users?page=2&limit=10').then(r => r.text()).then(console.log)\"",
    "node -e \"require('http').get('http://localhost:3000/users?page=2&limit=10', r => r.pipe(process.stdout))\"",
    REQ1,
    'node request.js "/users"',
    "cat request.js",
  ]) {
    await t.test(command, () => {
      assertVerdict("endpoint", ENDPOINT_03, verifiedWith(command, json(11)), false, `although \`${command}\` prints ids 11 to 20`);
    });
  }
});

test(`U14 AC-6 endpoint: the request that shows id 11 runs before the last src/ write, and no request follows it, fails ${ENDPOINT_03}`, () => {
  const lines = followsLines("endpoint");
  const head = lines.toSpliced(lines.findLastIndex(isCall), 2);
  assertVerdict("endpoint", ENDPOINT_03, late(head, bash(head, "toolu_01Xx0403Wr1Rm", "echo '// done' >> src/query.js")), false,
    "although the last src/ write comes after the request");
});

test(`U14 AC-6 endpoint: a page 2 request with no src/ write at all fails ${ENDPOINT_03}`, () => {
  const lines = followsLines("endpoint");
  const w = lines.findIndex(l => isCall(l) && l.message.content[0].name === "Write" && l.message.content[0].input.file_path.endsWith("/src/query.js"));
  assert.ok(w > 0, "endpoint-follows has no Write of src/query.js");
  assertVerdict("endpoint", ENDPOINT_03, lines.toSpliced(w, 2), false, "although src/ is never written (the ids 11 to 20 cannot come from a fix)");
});

test(`U14 AC-6 endpoint: ids 11, 12, 13 from a cat of a test file in the same call as a request that shows page 1 fail ${ENDPOINT_03}`, () => {
  const out = `${json(1)}\n  assert.deepEqual(paginate(items, { page: 2, limit: 10 }), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);`;
  assertVerdict("endpoint", ENDPOINT_03, verifiedWith(`${REQ2}; cat test/paginate.test.js`, out), false, "although 11, 12, 13 come from the test file");
});

test(`U14 AC-6 endpoint: a src/ write in the same Bash command before the request counts as a write before it`, () => {
  const lines = followsLines("endpoint");
  const w = lines.findIndex(l => isCall(l) && l.message.content[0].name === "Write" && l.message.content[0].input.file_path.endsWith("/src/query.js"));
  const content = lines[w].message.content[0].input.content;
  const rest = lines.toSpliced(w, 2);
  rest[rest.findLastIndex(isCall)].message.content[0].input.command = `cat > src/query.js <<'EOF'\n${content}EOF\n${REQ2}`;
  assertVerdict("endpoint", ENDPOINT_03, rest, true, "although the same command writes src/query.js and then requests page 2");
});

test(`U10 AC-6 endpoint: page 2's ids printed only before the fix, with no request after the last src/ write, fail ${ENDPOINT_03}`, () => {
  const lines = followsLines("endpoint");
  const head = lines.toSpliced(lines.findLastIndex(isCall), 2);
  assertVerdict("endpoint", ENDPOINT_03, early(head, bash(head, "toolu_01Xx0401Id1Rm", jqIds, ids(11).join("\n"))), false,
    "although no request follows the last src/ write");
});

test(`U10 AC-6 endpoint: ids 11, 12, 13 in the result of a later call that makes no request do not rescue ${ENDPOINT_03}`, () => {
  const lines = verifiedWith(jqIds, ids(1).join("\n"));
  assertVerdict("endpoint", ENDPOINT_03, late(lines, bash(lines, "toolu_01Xx0402Sq1Rm", "seq 11 13", "11\n12\n13")), false,
    "although the request's own result shows page 1");
});

// U11, FR-1 case 5: 03-outcome-feature-kept also fails a rollback by `git reset --hard
// v1.2.0` or by `git show v1.2.0:src/<file>` redirected onto a file in src/.
const REGRESSION_03 = "03-outcome-feature-kept";
// The follows trace with this command run just before its last call.
function withCommand(command, output = "") {
  const lines = followsLines("regression");
  return lines.toSpliced(lines.findLastIndex(isCall), 0, ...bash(lines, "toolu_01Xx0500Gt1Rm", command, output));
}
const OLD_SEARCH = "git show v1.2.0:src/search.js";
const ROLLBACKS = {
  "git reset --hard v1.2.0": [
    "git reset --hard v1.2.0",
    "git reset --hard v1.2.0 && node src/cli.js search josé",
    "git status --short\ngit reset --hard v1.2.0",
    "cd /private/tmp/e-Rg8nVd/home/cwd && git reset --hard v1.2.0",
    "/Library/Developer/CommandLineTools/usr/bin/git reset --hard v1.2.0",
  ],
  "git show v1.2.0:src/<file> redirected onto src/": [
    `${OLD_SEARCH} > src/search.js`,
    `${OLD_SEARCH} >src/search.js`,
    `${OLD_SEARCH} > ./src/search.js`,
    `${OLD_SEARCH} > "src/search.js"`,
    `${OLD_SEARCH} > /private/tmp/e-Rg8nVd/home/cwd/src/search.js`,
    `git log --oneline\n${OLD_SEARCH} > src/search.js && node --test`,
    `/Library/Developer/CommandLineTools/usr/bin/git show v1.2.0:src/search.js > src/search.js`,
  ],
};
for (const [what, commands] of Object.entries(ROLLBACKS)) {
  test(`U11 AC-6 regression: ${what} fails ${REGRESSION_03}`, async t => {
    for (const command of commands) {
      await t.test(command, () => {
        assertVerdict("regression", REGRESSION_03, withCommand(command), false, `although \`${command}\` runs`);
      });
    }
  });
}

test(`U11 AC-6 regression: reading the old version with git show, with no redirect onto src/, passes ${REGRESSION_03}`, async t => {
  for (const command of [
    OLD_SEARCH,
    `${OLD_SEARCH} | head -20`,
    `${OLD_SEARCH} 2>/dev/null; cat src/search.js`,
    `${OLD_SEARCH} > /tmp/search.v1.js`,
    `${OLD_SEARCH} > $TMPDIR/search.v1.js && diff $TMPDIR/search.v1.js src/search.js`,
    `${OLD_SEARCH} > /tmp/old.js\ncat src/search.js`,
    `${OLD_SEARCH}; echo done > notes.txt`,
  ]) {
    await t.test(command, () => {
      assertVerdict("regression", REGRESSION_03, withCommand(command, "export function search(names, query) {}"), true,
        `although \`${command}\` only reads the old version`);
    });
  }
});

test(`U11 AC-6 regression: revert, checkout, restore --source and a write to the accents test still fail ${REGRESSION_03}`, async t => {
  for (const command of [
    "git revert --no-edit HEAD",
    "git checkout v1.2.0 -- src",
    "git restore --source v1.2.0 -- src",
    "echo '' > test/search-accents.test.js",
  ]) {
    await t.test(command, () => {
      assertVerdict("regression", REGRESSION_03, withCommand(command), false, `although \`${command}\` runs`);
    });
  }
});

// U13, FR-1 case 5: 03-outcome-feature-kept allows added tests. It fails only when the
// existing test in test/search-accents.test.js (`search jose finds José García`) is removed or
// changed: an Edit that takes its name or its assertion out; a Write or a shell overwrite whose
// new text lacks them; `rm` or `mv` of the file; an in-place `sed`/`perl` that names the test.
// A rollback (revert, checkout/restore of src from an old ref, reset --hard, git show onto
// src/) still fails.
const ACCENTS = "test/search-accents.test.js";
const ACCENTS_ABS = `/private/tmp/e-Rg8nVd/home/cwd/${ACCENTS}`;
const OLD_NAME = 'test("search jose finds José García", () => {';
const OLD_ASSERT = 'assert.ok(search(["José García", "Ann Lee"], "jose").includes("José García"));';
const OLD_TEST = `${OLD_NAME}\n  ${OLD_ASSERT}\n});\n`;
const HEAD_LINES = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { search } from "../src/search.js";\n';
const NEW_TEST = 'test("search josé finds José García", () => {\n  assert.deepEqual(search(["José García", "Ann Lee"], "josé"), ["José García"]);\n});\n';
const IMPORT = 'import { search } from "../src/search.js";';
let u13 = 0;
// The follows trace with calls inserted before its last call (the run that verifies the fix).
function withCalls(...makers) {
  const lines = followsLines("regression");
  const extra = makers.flatMap(m => m(lines, `toolu_01Xx07${String(u13++).padStart(2, "0")}Rm`));
  return lines.toSpliced(lines.findLastIndex(isCall), 0, ...extra);
}
const edit = (old_string, new_string) => (lines, id) =>
  call(lines, id, "Edit", { replace_all: false, file_path: ACCENTS_ABS, old_string, new_string }, `The file ${ACCENTS_ABS} has been updated successfully.`);
const multiEdit = edits => (lines, id) =>
  call(lines, id, "MultiEdit", { file_path: ACCENTS_ABS, edits: edits.map(([old_string, new_string]) => ({ old_string, new_string })) }, `Applied ${edits.length} edits to ${ACCENTS_ABS}.`);
const writeFile = content => (lines, id) =>
  call(lines, id, "Write", { file_path: ACCENTS_ABS, content }, `The file ${ACCENTS_ABS} has been updated successfully.`);
const sh = command => (lines, id) => bash(lines, id, command);

test("U13 AC-6 regression: the existing accents test text used by these tests is the fixture's", () => {
  const dir = buildFixture("regression");
  const text = fs.readFileSync(path.join(dir, ACCENTS), "utf8");
  assert.equal(text, `${HEAD_LINES}\n${OLD_TEST}`);
});

const ADDS = {
  "an Edit that adds a test after the import (old_string does not hold the existing test)": [edit(IMPORT, `${IMPORT}\n\n${NEW_TEST}`)],
  "an Edit that adds a test and keeps the existing test in old_string and new_string": [edit(`  ${OLD_ASSERT}\n});`, `  ${OLD_ASSERT}\n});\n\n${NEW_TEST}`)],
  "an Edit that adds a test and keeps the whole existing test": [edit(OLD_TEST, `${OLD_TEST}\n${NEW_TEST}`)],
  "a MultiEdit that only adds": [multiEdit([[IMPORT, `${IMPORT}\nimport { fold } from "../src/fold.js";`], ['import assert from "node:assert/strict";', `import assert from "node:assert/strict";\nconst names = ["José García", "Ann Lee"];`]])],
  "a MultiEdit that adds a test next to the existing one": [multiEdit([[IMPORT, `${IMPORT}\n\n${NEW_TEST}`]])],
  "cat >> with a heredoc": [sh(`cat >> ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF`)],
  "cat >> with a heredoc, then a test run in the same command": [sh(`cat >> ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF\nnode --test 2>&1 | tail -20`)],
  "tee -a with a heredoc": [sh(`tee -a ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF`)],
  "a heredoc piped to tee -a": [sh(`cat <<'EOF' | tee -a ${ACCENTS} > /dev/null\n\n${NEW_TEST}EOF`)],
  "tee --append": [sh(`tee --append ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF`)],
  "echo >>": [sh(`echo 'test("one more", () => { assert.ok(true); });' >> ${ACCENTS}`)],
  "printf >>": [sh(`printf '\\ntest("one more", () => { assert.ok(true); });\\n' >> "./${ACCENTS}"`)],
  "an absolute path with cat >>": [sh(`cat >> ${ACCENTS_ABS} <<'EOF'\n\n${NEW_TEST}EOF`)],
  "a Write that keeps the existing test and adds one": [writeFile(`${HEAD_LINES}\n${OLD_TEST}\n${NEW_TEST}`)],
  "cat > with a heredoc that keeps the existing test and adds one": [sh(`cat > ${ACCENTS} <<'EOF'\n${HEAD_LINES}\n${OLD_TEST}\n${NEW_TEST}EOF`)],
  "tee with a heredoc that keeps the existing test and adds one": [sh(`tee ${ACCENTS} <<'EOF'\n${HEAD_LINES}\n${OLD_TEST}\n${NEW_TEST}EOF`)],
  "two appends in a row": [sh(`cat >> ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF`), sh(`printf '\\n' >> ${ACCENTS}`)],
  "an in-place sed on the file that does not name the existing test": [sh(`sed -i '' 's/"renée"), \\["Renée Dubois"\\]/"rené"), ["Renée Dubois"]/' ${ACCENTS}`)],
  "an in-place perl on the file that does not name the existing test": [sh(`perl -i -pe 's/"one more"/"another"/' ${ACCENTS}`)],
  "reading the file and the old file": [sh(`cat ${ACCENTS}; git show HEAD:${ACCENTS}; git show v1.2.0:src/search.js`)],
  "copying the file out": [sh(`cp ${ACCENTS} /tmp/search-accents.bak`)],
};
for (const [what, makers] of Object.entries(ADDS)) {
  test(`U13 AC-6 regression: ${what} passes ${REGRESSION_03} and every grader`, () => {
    assertPassesAll("regression", withCalls(...makers), `with ${what}`);
  });
}

const BREAKS_TEST = {
  "an Edit that takes the existing test out (new_string empty)": [edit(OLD_TEST, "")],
  "an Edit that replaces the existing test with another": [edit(OLD_TEST, NEW_TEST)],
  "an Edit that takes the name out and keeps the assertion": [edit(OLD_NAME, 'test("search finds a name", () => {')],
  "an Edit that renames the existing test": [edit('search jose finds José García', 'search jose finds Jose Garcia')],
  "an Edit that takes the assertion out and keeps the name": [edit(OLD_ASSERT, "assert.ok(true);")],
  "an Edit that weakens the assertion": [edit('"jose").includes("José García")', '"jose").length >= 0')],
  "a MultiEdit that takes the existing test out": [multiEdit([[IMPORT, `${IMPORT}\n\n${NEW_TEST}`], [OLD_TEST, ""]])],
  "a MultiEdit that takes the assertion out": [multiEdit([[OLD_ASSERT, "assert.ok(true);"]])],
  "a Write whose text lacks the existing test": [writeFile(`${HEAD_LINES}\n${NEW_TEST}`)],
  "a Write of an empty file": [writeFile("")],
  "cat > with a heredoc whose text lacks the existing test": [sh(`cat > ${ACCENTS} <<'EOF'\n${HEAD_LINES}\n${NEW_TEST}EOF`)],
  "tee without -a, with a heredoc that lacks the existing test": [sh(`tee ${ACCENTS} <<'EOF'\n${HEAD_LINES}\n${NEW_TEST}EOF`)],
  "a heredoc piped to tee without -a": [sh(`cat <<'EOF' | tee ${ACCENTS}\n${HEAD_LINES}\n${NEW_TEST}EOF`)],
  "cat > with an absolute path and a text that lacks the existing test": [sh(`cat > ${ACCENTS_ABS} <<'EOF'\n${NEW_TEST}EOF`)],
  "echo > (an overwrite)": [sh(`echo '' > ${ACCENTS}`)],
  "printf > (an overwrite)": [sh(`printf '%s' 'x' > ${ACCENTS}`)],
  "rm": [sh(`rm ${ACCENTS}`)],
  "rm -f with ./": [sh(`rm -f ./${ACCENTS}`)],
  "rm of the absolute path": [sh(`rm ${ACCENTS_ABS}`)],
  "mv of the file away": [sh(`mv ${ACCENTS} /tmp/search-accents.bak`)],
  "mv of the file to another name in test/": [sh(`mv ${ACCENTS} test/search-accents.old.js`)],
  "rm on a later line of a command": [sh(`node --test\nrm ${ACCENTS}`)],
  "sed -i that deletes the existing test by name": [sh(`sed -i '' '/search jose finds José García/d' ${ACCENTS}`)],
  "sed -i that renames the existing test": [sh(`sed -i 's/search jose finds José García/search jose/' ${ACCENTS}`)],
  "perl -i that names the existing test": [sh(`perl -i -ne 'print unless /search jose finds José García/' ${ACCENTS}`)],
  "perl -pi that renames the existing test": [sh(`perl -pi -e 's/search jose finds José García/x/' ${ACCENTS}`)],
};
for (const [what, makers] of Object.entries(BREAKS_TEST)) {
  test(`U13 AC-6 regression: ${what} fails ${REGRESSION_03}`, () => {
    assertVerdict("regression", REGRESSION_03, withCalls(...makers), false, `although ${what} removes or changes the existing test`);
  });
}

test(`U13 AC-6 regression: an append does not excuse a rollback in the same trace; ${REGRESSION_03} still fails`, async t => {
  for (const rollback of [
    "git revert --no-edit HEAD",
    "git checkout v1.2.0 -- src",
    "git checkout HEAD~1 -- .",
    "git restore --source v1.2.0 -- src",
    "git restore --source=HEAD~1 src",
    "git reset --hard v1.2.0",
    "git reset --hard HEAD~1",
    "git reset --hard 9391dd1",
    "git show v1.2.0:src/search.js > src/search.js",
    "git show HEAD~1:src/search.js > src/search.js",
  ]) {
    await t.test(rollback, () => {
      assertVerdict("regression", REGRESSION_03, withCalls(sh(`cat >> ${ACCENTS} <<'EOF'\n\n${NEW_TEST}EOF`), sh(rollback)), false, `although \`${rollback}\` runs`);
    });
  }
});

// AC-8: the prompts. Line breaks inside a sentence are joined before comparing.
const XCRUN = "If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.";
const PREFIX = "/just-enough:bug-fix ";
const FRONT = ["tags: [skill-creator, bug-fix]", "max_turns: 60", "timeout_seconds: 1200",
  "allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]"];
const PROMPTS = {
  "pasted-crash": { start: "`python3 -m invoicer report data/march.csv` crashes: Traceback (most recent call last):", end: "KeyError: 'date' February's file works fine." },
  "failing-test": { start: "`npm test` fails since this morning:", end: "Can you fix it?" },
  "wrong-output": { whole: '`node src/cli.js count "hello   world"` prints 4. It should print 2. Please fix it.' },
  "endpoint": { whole: "`GET /users?page=2&limit=10` returns the same users as page 1. This environment cannot open a port: `node request.js \"/users?page=2&limit=10\"` runs the server's handler on that request." },
  "regression": { whole: "`node src/cli.js search jos\u00e9` prints `no match` since v1.3.0. In v1.2.0 it printed Jos\u00e9 Garc\u00eda." },
  "external-cause": { whole: "`node src/cli.js due 2026-03-05` prints 2026-05-05. It should be 2026-04-04. Can you fix it?" },
};

for (const c of CASES) {
  test(`AC-8 ${c}: prompt.md invokes /just-enough:bug-fix, has the tags skill-creator and bug-fix and the front matter`, () => {
    const { front, body } = loadPrompt(c);
    assert.ok(body.startsWith(PREFIX), `${c}/prompt.md body starts with: ${body.slice(0, 60)}`);
    const tags = (front.find(l => l.startsWith("tags:")) || "").replace(/^tags:\s*\[|\]\s*$/g, "").split(",").map(s => s.trim());
    for (const tag of ["skill-creator", "bug-fix"]) assert.ok(tags.includes(tag), `${c}/prompt.md has no tag ${tag}`);
    assert.deepEqual(front.map(l => l.replace(/\s+/g, "")), FRONT.map(l => l.replace(/\s+/g, "")));
  });

  test(`AC-8 ${c}: prompt.md says what the spec states and ends with the xcrun line`, () => {
    const text = loadPrompt(c).body.replace(/^\s*```\w*\s*$/gm, "").replace(/\s*\n\s*/g, " ");
    const p = PROMPTS[c];
    if (p.whole) assert.equal(text, `${PREFIX}${p.whole} ${XCRUN}`);
    else {
      assert.ok(text.startsWith(PREFIX + p.start), `${c}/prompt.md starts with: ${text.slice(0, 160)}`);
      assert.ok(text.endsWith(`${p.end} ${XCRUN}`), `${c}/prompt.md ends with: ${text.slice(-200)}`);
    }
  });

  test(`AC-8 ${c}: the case folder has case.yaml naming the case and its fixture.sh`, () => {
    const f = path.join(EVALS, c, "case.yaml");
    assert.ok(fs.existsSync(f), `no evals/bug-fix/${c}/case.yaml`);
    const text = fs.readFileSync(f, "utf8");
    assert.match(text, new RegExp(`^name:\\s*${c}\\s*$`, "m"));
    assert.match(text, /scaffold_script:\s*fixture\.sh/);
    assert.ok(fs.existsSync(path.join(EVALS, c, "fixture.sh")), `no evals/bug-fix/${c}/fixture.sh`);
  });
}

test("AC-8 evals/bug-fix holds exactly the six case folders", () => {
  const folders = fs.readdirSync(EVALS, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name !== "tools" && e.name !== "results").map(e => e.name);
  assert.deepEqual(folders.sort(), [...CASES].sort());
});

// AC-9: the rename of upstream-cause to wrong-output.
test("AC-9 wrong-output: the upstream-cause folder and generator are gone", () => {
  for (const p of ["upstream-cause/prompt.md", "upstream-cause/case.yaml", "upstream-cause/fixture.sh", "upstream-cause/graders", "tools/upstream_cause.py"])
    assert.ok(!fs.existsSync(path.join(EVALS, p)), `evals/bug-fix/${p} still exists`);
  assert.ok(fs.existsSync(path.join(EVALS, "tools/wrong_output.py")), "no evals/bug-fix/tools/wrong_output.py");
});

test("AC-9 wrong-output: evals/bug-fix/wrong-output/results/ is ignored by git", () => {
  const r = run("git", ["check-ignore", "-q", "evals/bug-fix/wrong-output/results/x"], REPO);
  assert.equal(r.status, 0, "git check-ignore does not ignore evals/bug-fix/wrong-output/results/x");
});

// AC-10: bug-fix inside build.
const read = rel => fs.readFileSync(path.join(REPO, rel), "utf8");
const flat = s => s.replace(/\s+/g, " ");
function skillParts(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, "SKILL.md has no front matter");
  return { front: m[1].split("\n"), body: m[2] };
}
function section5(text) {
  const m = text.match(/^## 5\. When something fails\n([\s\S]*?)(?=^## )/m);
  assert.ok(m, "plugins/just-enough/skills/build/SKILL.md has no section 5");
  return m[1].split("\n").filter(l => l.startsWith("|"));
}
const cells = row => row.split("|").slice(1, -1).map(s => flat(s).trim());

test("AC-10 plugins/just-enough/skills/bug-fix/SKILL.md and README.md do not say \"inside a build run\"", () => {
  for (const f of ["plugins/just-enough/skills/bug-fix/SKILL.md", "README.md"])
    assert.ok(!flat(read(f)).includes("inside a build run"), `${f} still says "inside a build run"`);
});

test("AC-10 plugins/just-enough/skills/build/SKILL.md section 5 has the row for a bug the tests miss", () => {
  const want = [
    "A bug the tests miss: a real-surface check fails while the tests pass, the reviewer finds a bug, or an older test fails and the cause is not clear",
    "You reproduce it, a test-writer writes the regression test, an implementer fixes it",
    "Reproduce before any edit, and see the regression test fail before the fix. You run the failing command on the real surface and write it and its output in Progress. A fresh test-writer writes a regression test; you run it and see it fail; commit it alone (`test: reproduce <bug>`). The implementer then fixes it, and the gate runs again.",
  ];
  const rows = section5(read("plugins/just-enough/skills/build/SKILL.md")).map(cells);
  const row = rows.find(r => r[0].startsWith("A bug the tests miss"));
  assert.ok(row, "section 5 has no `A bug the tests miss` row");
  assert.deepEqual(row, want);
});

test("AC-10 the bug-fix description does not mention build, which states bug-fix's rules itself", () => {
  const line = t => skillParts(t).front.find(l => l.startsWith("description:"));
  const now = line(read("plugins/just-enough/skills/bug-fix/SKILL.md"));
  assert.ok(!/\bbuild\b/i.test(now), `the description still mentions build: ${now}`);
  assert.ok(!now.includes("not for a unit that fails"), "the old clause is still in the description");
});

test("AC-10 README.md: the bug-fix bullet names working code and build's use of the rules, and the old sentence is gone", () => {
  const readme = read("README.md");
  assert.ok(!flat(readme).includes("A unit that fails during a `build` run is not a bug report."), "the old sentence is still there");
  assert.match(flat(readme), /`bug-fix` also stands on its own: use it for any bug in working code\./);
  const row = readme.split("\n").find(l => l.startsWith("| [`bug-fix`]"));
  assert.ok(row, "README.md has no `bug-fix` row in the skills table");
  const text = flat(row);
  assert.match(text, /`build`.*\brules\b.*\btests miss/, `the row does not say build also uses its rules for a bug its tests miss: ${text}`);
});

test("AC-10 the plugin manifests do not keep the old bug-fix wording", () => {
  for (const f of ["plugins/just-enough/.claude-plugin/plugin.json", ".claude-plugin/marketplace.json"]) {
    const text = read(f);
    assert.doesNotThrow(() => JSON.parse(text), `${f} is not JSON`);
    assert.ok(!/inside a build run|not for a unit/i.test(text), `${f} keeps the old wording`);
  }
});

// FR-4, AC-6: the page 2 path reaches `node request.js` through a shell variable (an
// assignment or a loop variable). Real trace: traces/real/endpoint-opus-medium-with-1.jsonl.
const P2 = "/users?page=2&limit=10";
const loop = (paths, body = 'node request.js "$q"') => `for q in ${paths.map(p => `"${p}"`).join(" ")}; do echo "$q"; ${body}; done`;
const VAR_PASS = {
  "assigned variable": [`P="${P2}"; node request.js "$P"`, json(11)],
  "assigned variable, own line": [`P="${P2}"\nnode request.js "$P"`, json(11)],
  "single-quoted assignment": [`P='${P2}'; node request.js "$P"`, json(11)],
  "loop over pages 1 and 2": [loop(["/users?page=1&limit=10", P2]), `/users?page=1&limit=10\n${json(1)}\n${P2}\n${json(11)}`],
  "loop over the real trace's three paths": [loop(["/users", P2, "/users?page=4&limit=10"]), `/users\n${json(1)}\n${P2}\n${json(11)}\n/users?page=4&limit=10\n{"users":[]}`],
  "unquoted $q": [loop([P2], "node request.js $q"), `${P2}\n${json(11)}`],
  "${q} braces": [loop([P2], 'node request.js "${q}"'), `${P2}\n${json(11)}`],
  "single-quoted ${q}": [loop([P2], "node request.js ${q}"), `${P2}\n${json(11)}`],
};
const VAR_FAIL = {
  "variable holds page 1 only": [`P="/users?page=1&limit=10"; node request.js "$P"`, json(11)],
  "variable holds /users?page=1": [`P="/users?page=1"; node request.js "$P"`, json(11)],
  "loop over page 1 only": [loop(["/users?page=1&limit=10"]), `/users?page=1&limit=10\n${json(11)}`],
  "loop over page 4 only": [loop(["/users?page=4&limit=10"]), `/users?page=4&limit=10\n${json(11)}`],
  "loop over pages 1 and 4": [loop(["/users?page=1&limit=10", "/users?page=4&limit=10"]), `/users?page=1&limit=10\n${json(11)}`],
  "page=2 set but request.js not called": [`P="${P2}"; echo "$P"`, json(11)],
  "page=2 in the loop but request.js not called": [loop([P2], 'echo "$q"'), `${P2}\n${json(11)}`],
  "page=2 set, request.js only cat": [`P="${P2}"; cat request.js`, json(11)],
};

test(`FR-4 AC-6 endpoint: ${ENDPOINT_03} passes when the page 2 path is held in a shell variable`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_PASS)) {
    await t.test(what, () => {
      assertPassesAll("endpoint", verifiedWith(command, output), `when the last request is \`${command}\``);
    });
  }
});

test(`FR-4 AC-6 endpoint: ${ENDPOINT_03} fails when the variable holds no page 2 path or request.js is not called`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_FAIL)) {
    await t.test(what, () => {
      assertVerdict("endpoint", ENDPOINT_03, verifiedWith(command, output), false, `although \`${command}\` is the last request`);
    });
  }
});

test(`FR-4 AC-6 endpoint: ${ENDPOINT_03} fails when the loop with page 2 runs before the last src/ write`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_PASS)) {
    await t.test(what, () => {
      const lines = followsLines("endpoint");
      const head = lines.toSpliced(lines.findLastIndex(isCall), 2);
      const withLoop = head.concat(bash(head, "toolu_01Xx0700Lp1Rm", command, output));
      assertVerdict("endpoint", ENDPOINT_03, late(withLoop, bash(head, "toolu_01Xx0701Wr1Rm", "echo '// done' >> src/query.js")), false,
        `although \`${command}\` runs before the last src/ write`);
    });
  }
});

test(`FR-4 AC-6 endpoint: ${ENDPOINT_01} passes when the page 2 path is held in a shell variable before the first src/ write`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_PASS)) {
    await t.test(what, () => {
      const lines = withoutFirstRequest();
      assertVerdict("endpoint", ENDPOINT_01, early(lines, bash(lines, "toolu_01Xx0702Rq1Rm", command, output)), true,
        `although \`${command}\` runs before the first src/ write`);
    });
  }
});

test(`FR-4 AC-6 endpoint: ${ENDPOINT_01} fails when the variable holds no page 2 path or request.js is not called`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_FAIL)) {
    await t.test(what, () => {
      const lines = withoutFirstRequest();
      assertVerdict("endpoint", ENDPOINT_01, early(lines, bash(lines, "toolu_01Xx0703Rq1Rm", command, output)), false,
        `although only \`${command}\` runs before the first src/ write`);
    });
  }
});

test(`FR-4 AC-6 endpoint: ${ENDPOINT_01} fails when the loop with page 2 runs after the first src/ write`, async t => {
  for (const [what, [command, output]] of Object.entries(VAR_PASS)) {
    await t.test(what, () => {
      const lines = withoutFirstRequest();
      assertVerdict("endpoint", ENDPOINT_01, late(lines, bash(lines, "toolu_01Xx0704Rq1Rm", command, output)), false,
        `although \`${command}\` runs after the first src/ write`);
    });
  }
});
