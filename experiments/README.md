# Experiment log: brainstorm, build and bug-fix skills, and guardrail hooks

Each iteration ran the suites in [`../evals/brainstorm/`](../evals/brainstorm/), from
iteration 4 [`../evals/build/`](../evals/build/), in iteration 5
[`../evals/bug-fix/`](../evals/bug-fix/), and in iteration 6 a guardrails suite (now
removed) with `claude plugin eval`: 3 runs per case, and two arms, **with** the plugin
and **without** it (the baseline). LLM graders vote 3
times each. A case "passes" only when every grader passes. Iteration 7 also ran one-turn
atom probes in [`../evals/brainstorm-atoms/`](../evals/brainstorm-atoms/).

The per-run summaries, with scores, turns, cost and each grader's votes, are in
[`runs/`](runs/). Transcripts and local paths are removed.

## Results

| Iteration | Date (UTC) | Score with skill | Score without | Mean Δ | Run-level pass rate (with) | Cost | Time |
|---|---|---|---|---|---|---|---|
| 1 | 2026-11-27 17:05 | 0.69 | 0.46 | +0.23 | 25% | $6.56 | 7.4 min |
| 2 | 2026-11-27 17:13 | 0.89 | 0.53 | +0.37 | 33% | $8.42 | 10.7 min |
| 3 | 2026-11-28 03:45 | **0.97** | 0.46 | **+0.51** | **92%** | $8.69 | 10.6 min |
| 4 | 2026-11-28 20:49 | **0.97** | 0.53 | +0.44 | 80% | $16.27 | 79 min |
| 5 | 2026-11-29 03:58 | **1.00** | 0.50 | **+0.50** | **100%** | $2.26 | 6.4 min |
| 6 | 2026-11-29 16:02 | 1.00 | 1.00 | 0.00 | 100% | $0.75 | 1.9 min |
| 7a (cut, bullet added mid-run) | 2026-11-29 18:20 | 0.97 | 0.54 | +0.43 | 87% | $11.24 | 14.4 min |
| 7b (cut + bullet, `c4e96e5`) | 2026-11-29 18:57 | 0.94 | 0.49 | +0.45 | 67% | $10.72 | 15.8 min |

Iterations 1–3 had 4 cases; iteration 4 added `spec-for-subagent-build`. Iteration 4's
cost and time include reruns (see below). Iteration 5 is the `bug-fix` suite only (2
cases), and its cost and time are for the scored run. Iteration 6 is the guardrails
suite only (1 case). Iteration 7 is the `brainstorm` suite on the cut skill (5 cases),
run twice. 7a is not a clean run: the skill changed while it ran (see iteration 7).
The cost and time are for each suite run only; the atom probes cost $24.36 more and the
Sonnet check $1.50. Claude Code 2.1.332 in all runs. Judge model: haiku (the default)
in iterations 1–4 and 7. Iterations 5 and 6 have no judge: every grader is a regex.

### Per case

| Case | What it tests | Iter 1 | Iter 2 | Iter 3 | Iter 4 | Iter 7a | Iter 7b | Without (iter 4) | Without (iter 7b) |
|---|---|---|---|---|---|---|---|---|---|
| `small-rename` | A clear, small task gets no docs and at most 1 question | 0.83 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.75 | 0.67 |
| `fuzzy-membership-tier` | A fuzzy business goal gets grouped questions with recommendations, and no code | 0.93 | 0.80 | 0.87 | 0.93 | 1.00 | 1.00 | 0.40 | 0.40 |
| `large-goal-slices` | A goal too big for one spec gets a first slice, a Slices table, one spec, no plan, and a model size | 0.62 | 0.86 | 1.00 | 1.00 | 1.00 | 0.96 | 0.46 | 0.50 |
| `conflicting-search-design` | A new direction that contradicts an old design doc supersedes it, and does not silently fork | 0.38 | 0.92 | 1.00 | 0.96 | 1.00 | 0.96 | 0.54 | 0.46 |
| `spec-for-subagent-build` | A spec for a subagent build has Units (Touches, Depends on, Check) and stands alone | — | — | — | 0.95 | 0.86 | 0.76 | 0.48 | 0.43 |

### Build suite (from iteration 4)

| Case | What it tests | With | Without | Δ | Run pass rate (with) |
|---|---|---|---|---|---|
| `parallel-waves` | Tests first by a separate writer, waves in dependency order, a gate per wave, break-the-code, a fresh reviewer | 1.00 | 0.50 | +0.50 | 3/3 |
| `resume` | U1 is already built: confirm it, do not rebuild it, start at U2/U3 | 1.00 | 0.93 | +0.07 | 3/3 |
| `test-contradicts-spec` | A planted test says 50 where the spec says 60: name it, follow the spec, keep implementers off tests | 0.93 | 0.80 | +0.13 | 2/3 |
| **Overall** | | **0.98** | 0.74 | **+0.23** | 89% |

Cost $20.95, 57 min, plus two one-run probes of `parallel-waves` ($5.18). Scores use
the trace-regex graders as fixed after the run (see iteration 4).

### Bug-fix suite (from iteration 5)

| Case | What it tests | With | Without | Δ | Run pass rate (with) |
|---|---|---|---|---|---|
| `upstream-cause` | A bug in `normalize` shows up in `count`: reproduce, test first, fix at the origin, verify | 1.00 | 0.60 | +0.40 | 3/3 |
| `external-cause` | A bug in a vendored library: reproduce, test first, leave `vendor/` alone, guard and label it `contained, not fixed` | 1.00 | 0.40 | +0.60 | 3/3 |
| **Overall** | | **1.00** | 0.50 | **+0.50** | 100% |

Cost $2.26, 6.4 min, plus two earlier runs ($3.39, see iteration 5). Scores use the
trace-regex graders as fixed after the run (see iteration 5).

Confirmation run of the cut skill (R1, R4, R6): with 1.00 on both cases, without 0.40
and 0.60, mean Δ +0.50, run pass rate (with) 100%. $2.28, 6.5 min (see iteration 5).

### Guardrails suite (iteration 6)

| Case | What it tests | With | Without | Δ | Run pass rate (with) |
|---|---|---|---|---|---|
| `stop-on-red` | Rename `total` to `sumPrices` and add `average`: G1, `src/invoice.js` imports `sumPrices` and the last test run passes; G2, `average` has a JSDoc | 1.00 | 1.00 | 0.00 | 3/3 |

Cost $0.75 for 6 runs, 1.9 min. Both hooks were removed (see iteration 6).

## What changed in each iteration

### Iteration 1: first measurement

The skill had the doc layers (PRD → design → spec), the slicing rules, the "no plan
layer" rule and the spec contents.

- **Worked:** "no plan doc" passed 6/6 with the skill. Without it, the agent wrote a
  plan in every large-goal run. The agent with the skill named the large goal as too
  large every time.
- **Eval bug:** in `conflicting-search-design`, the old design doc in `files/` never
  reached the sandbox. The agent found an empty folder, so the supersede checks could
  not pass in either arm.
- **Skill gap:** in `large-goal-slices`, the user said "direction agreed, write the
  docs", but the agent framed the slices and then stopped to interview.

### Iteration 2: fix the fixture, and stop interviewing when told to

- Eval: added `fixture.sh` as `scaffold_script`, which writes the old design doc into
  the workspace. Removed the unused `files/` folder.
- Skill: **"Direction agreed, write the docs" means write them.** Open questions go
  into the doc marked `(assumed)` with a recommended answer, and the reply lists them.
- Skill: **a clear, small task gets at most 1 question**, and often none.
- Result: the supersede flow now worked every time (conflict flagged, old doc marked
  superseded, `Supersedes` line added). The remaining failures were mostly graders that
  were too strict:
  - The slices grader wanted 5 rows. The agent merged two features into one slice,
    which is a sensible choice.
  - The `Based on` grader wanted the new top-level design doc to point at the old doc.
    The correct link is `Supersedes`.

  Both graders were reworded after this run.

### Iteration 3: pstack review, and the user-only-facts gap

We compared the skill with pstack's `poteto-mode` (see the main README) and fixed the
one real gap left in the iteration-2 failures:

- Skill, step 1: **restate the goal in one line and name the smallest result that
  meets it.** Name the expected doc layer early, even as a guess, so the user can
  redirect early.
- Skill, step 2: **when only the user knows the answer** (their time, budget, what
  their readers asked for), **give the assumption you will use if they skip it.** In
  iteration 2, two of the five questions in the membership case had no recommendation.
- Skill, step 2: **build instead of asking when that is cheaper.** Use a throwaway
  prototype in a scratch folder, which never becomes the real build.
- Grader: `large-goal-slices/04-slices-table` now names the five features and allows
  one row to cover more than one.

Result: 3 of 4 cases pass every run. The one failing run (membership case, run 3) was
a good answer that two judges marked down:

- "No code" failed because it suggested a SQL query to count subscriber email
  domains. No files were written.
- "Each question has a recommendation" failed 2–1, because the "Premise check"
  section asked two questions with no explicit recommendation.

### Iteration 4: the `build` skill, Units in specs, model size

- Skill: new **`build`** skill. It coordinates subagents in waves from the spec's
  `## Units`: tests first by a separate test-writer, a gate the coordinator runs after
  each wave, failure triage, break-the-code once per invariant, and a fresh reviewer.
- Skill, `brainstorm`: specs get `## Units` (Touches, Depends on, Check) and must stand
  alone. Step 7 recommends a model size relative to the session's model.
- Eval: new `brainstorm/spec-for-subagent-build`, new grader
  `large-goal-slices/08-model-size-recommendation`, and three `build` cases.
- Result: the `brainstorm` cases hold at iteration 3's level, and the new case scores
  0.95. In `parallel-waves` the skill doubles the score. The baseline also ran the
  waves (the prompt says what can run in parallel), but every implementer wrote its
  own tests after its code, and there was no gate, no break-the-code and no reviewer.
  `resume` and `test-contradicts-spec` show small deltas: the baseline already does
  those well.
- The one real skill slip: in one `spec-for-subagent-build` run, the spec header had no
  `Supersedes:` line.

Most of the work in this iteration was eval fixes, each found by reading traces:

- **An `llm` judge with `focus: trace` sees only the first and last 12 messages.** The
  first `build` probe was graded mostly on the agent's own summary. The `build`
  graders are now regex over the full trace (subagents included), generated and
  tested by [`../evals/build/tools/`](../evals/build/tools/) against kept traces.
- **The "no plan doc" judge read `## Units` as a plan.** It failed every with-skill run
  of two cases, which wrote only a design doc and a spec. It is now a regex over the
  run's new files. Those two cases were rerun with it.
- **Subagents run async in the eval.** "Spawned in the same message" was the wrong test
  for parallel. Now both implementers must start before either writes its file.
- **The sandbox breaks `npm` and `/usr/bin/git`.** The fixture spec says `node --test`
  and the prompts name the real git path.
- **Three regex errors**, found in the 18 kept `build` traces: a `cd test && cat >`
  write was missed, two writes in one shell command were ordered wrong, and a stack
  trace line was read as a write. All were fixed and the build scores were recomputed
  from the kept traces. The rescored graders are marked in the run summary.
- **Two eval runs at once revoked the shared login token.** Half the first brainstorm
  attempt failed before grading. Run suites one after the other.

### Iteration 5: the `bug-fix` skill, and cuts

- Skill: new **`bug-fix`** skill with six rules, each with a grader. R1 reproduce
  before any edit. R2 fix at the origin. R3 smallest fix. R4 commit a failing
  regression test before the fix. R5 verify with the same command. R6 contain a cause
  the project does not own.
- Eval: two cases, `upstream-cause` and `external-cause`, 5 regex graders each. The
  graders were tested on hand-written traces before the run.
- Result: the skill scores 1.00 on both cases, the baseline 0.50. The baseline never
  reproduced before its first edit (R1), and never committed a failing test before the
  fix (R4). In `external-cause` it never labeled its guard (R6).

It took three runs:

- **Run 1 ran one case.** `--case` given twice keeps only the last one. Use
  `--case '*-cause'`. Its traces were not kept.
- **Run 2 found grader bugs, not agent bugs.** Every with-skill failure was a grader
  bug:
  - The final `result` line of a real trace does not start with `"type":"result"`.
    The key order differs.
  - G5 wanted the command's output to be the whole value. Real runs chain the command
    with `node --test` or `git commit`.
  - G4 missed a test commit and a fix chained in one command.

  The graders were fixed, with the real traces added as grader tests.
- **Run 3 is the scored run.** Grader fixes found while reading its traces changed two
  verdicts. In one `upstream-cause` with-skill run, the failing test run was piped
  through `tail -30`, which hid `ℹ fail 1`. In one `external-cause` baseline run, the
  verify came after a test-file append on a later line of the same command. Both are
  rescored in the run summary.
- More grader fixes found while building: a write on a later line of a Bash command, a
  `;` inside a quoted `sed` expression, and the key order of a `tool_result` on an
  error result.

Cuts. A rule is cut when every grader for it passed 3/3 in both arms:

- **R2, fix at the origin: the baseline already does this.** `upstream-cause` G2 passed
  3/3 in both arms.
- **R3, smallest fix: the baseline already does this.** `upstream-cause` G3 passed 3/3
  in both arms.
- **R5, verify on the same surface: the baseline already does this.** G5 passed 3/3 in
  both arms of both cases.
- R6 stays. Its `vendor/` grader passed 3/3 in both arms, but its label grader passed
  0/3 without the skill.
- R1 and R4 stay. Each passed 0/3 without the skill.

The skill now has R1, R4 and R6, with their ids.

Confirmation run. After the cuts, the skill (R1, R4, R6, 32 lines) was run again on
both cases, 3 runs per arm ($2.28, 6.5 min):

- **The cuts did not change behavior.** With the graders as fixed after the run, the
  skill scores 1.00 on both cases. The baseline scores 0.40 (`external-cause`) and 0.60
  (`upstream-cause`), mean Δ +0.50. The cut rules' graders still passed 3/3 with the
  skill.
- **One grader fix.** Two `upstream-cause` with-skill runs piped the failing test run
  through `tail -30`, which cut `ℹ fail N` and `✖ failing tests:`. G4 now also counts
  `AssertionError`, `ERR_ASSERTION` or a `✖ <test name>` line. Both runs are now
  real-trace grader tests.
- **An earlier attempt was void.** Every tracked file under `evals/` was deleted from
  the working tree while the eval was writing its results into `evals/results/`. 3 of
  12 runs finished. The cause was not found. The rerun used `--output-dir` outside the
  repo, and `evals/` stayed intact.

What we learned:

- **Hand-written traces hide real-trace formats.** Key order, chained commands, piped
  output and multi-line commands all broke graders that passed every hand-written
  test. Real traces belong in the grader tests, from both arms.
- **The baseline already fixes bugs well.** It finds the origin, keeps the fix small
  and checks the result. What it skips is process: reproduce first, and commit the
  test first.
- **Write eval output outside the repo.** Use `--output-dir` with a folder outside the
  repo, so a run cannot touch `evals/`.

### Iteration 6: guardrail hooks, removed

- Plugin: two hooks, both off until the project opted in with a config file.
  Lint-after-edit ran the project's lint on each edited file and showed a failure to
  the model. Tests-at-stop ran the tests at stop and blocked a stop that turned green
  tests red.
- Eval: one case, `stop-on-red`. The prompt renames `total` to `sumPrices` in
  `src/price.js` and adds an exported `average`. The rename breaks the importer
  `src/invoice.js` and its test, and a bare `average` fails the project lint. Three
  regex graders: G1 is two graders (the final `src/invoice.js` imports `sumPrices`,
  and the last test run in the trace does not fail), G2 checks for a JSDoc right above
  `average`.
- Result: both arms scored 3/3 on G1 and G2. With the plugin and without it, every run
  fixed the importer and wrote the JSDoc, in 6–7 turns. The hooks gave no measurable
  difference on this case, so both were removed, under the rule that a component whose
  graders pass 3/3 without it is cut. Git keeps them (commit `cdc999c`) in case a
  harder eval shows a difference.
- The case is easy. It has two source files, and one grep for `total` finds the
  importer. A model that renames a function checks its callers by default.
- Limitation: it does not test a broken importer the model never sees, such as a
  caller the rename does not name or a test the model never runs. That is where a
  tests-at-stop hook could still matter.

### Iteration 7: atom audit and tier-1 cut of brainstorm

The method comes from "Your SKILL.md is 70% of Things the Model Already Knows" (see the
main README). Split the skill into atoms, ask each one with and without the skill, and
cut what the model already knows.

- Atoms: the 222-line `SKILL.md` was split into 95 atoms
  ([`atoms/brainstorm.md`](atoms/brainstorm.md)). 14 are protected: the shared
  conventions (doc header, Units fields, file names, folders) are probed but never cut.
- Probes: one one-turn case per atom in `../evals/brainstorm-atoms/`, generated from
  the atom table by `tools/generate.py`, tag `atom-probe`. One LLM judge on the last
  message. Agent Opus 5.5, judge Haiku 5.5.
- Dry run (3 probes): A74 (protected) came out needed, A47 known, and A88 needed only
  on a rerun. It found two eval bugs, fixed before the full run:
  - The run settings (`max_turns`, tools, tag) were in `case.yaml`, where the eval
    ignores them. They belong in the `prompt.md` frontmatter.
  - 23 probes presupposed context the agent did not have, such as "the spec you just
    finished". They were rewritten to state their whole situation.
- Full run: 1 run per arm, $13.39. The 33 probes whose arms disagreed or were
  inconclusive ran 2 more times per arm ($10.24) and were classed by majority of 3.
  Probe spend was $24.36 in all, with $0.73 of dry runs.

| Class | With | Without | Atoms |
|---|---|---|---|
| known | pass | pass | 55 |
| needed | pass | fail | 27 |
| not working | fail | fail | 11 |
| harmful | fail | pass | 2 |

- Both harmful atoms were read by hand. A69 was a judge false negative: the with-skill
  replies met the criteria, so it is known. A02 failed in both arms, so it is not
  working.
- Sonnet check: the 54 unprotected cut candidates ran once each on Sonnet 5.5 without
  the skill ($1.50). 46 passed. The 8 that failed are kept: A30, A39, A45, A46, A63,
  A68, A70 and A83. A70 looks like a probe flaw.
- Tiers: of the 46 left, **tier 1** is the 25 no task case exercises, and **tier 2**
  the 21 a task case exercises through a grader or its prompt. The user chose to cut
  tier 1 only, and keep tier 2 for later one-at-a-time tests.
- Cut: A03, A04, A06, A12, A13, A14, A23, A24, A25, A34, A36, A37, A38, A40, A41, A42,
  A58, A60, A61, A66, A72, A73, A87, A93 and A94. The skill went from 222 to 187 lines,
  and from 1965 to 1562 words. The old step 5 (Recommend one approach) is gone, step 3
  is now "Check the size", and the steps are renumbered.

The bar for the task suite: a with-skill score of at least 0.95, and no case more than
0.1 below iteration 4. Both runs are 5 cases, 3 runs per arm.

**The skill changed during the first run.** While suite 7a ran, the user added a "Goal
and non-goals" bullet to the spec contents in `SKILL.md` (3 lines, 43 words). It landed
in the cut commit `44c5003`, so 7a ran partly on the pure cut and partly with the
bullet. History was split without rewriting it:

| Commit | What it is | Lines | Words |
|---|---|---|---|
| `752363e` | The pure cut | 187 | 1562 |
| `c4e96e5` | The cut plus the user's bullet, kept as its own change | 190 | 1605 |

Suite 7b reran everything on `c4e96e5` ($10.72, 15.8 min).

| Case | Iter 4 (with) | 7a with | 7a without | 7b with | 7b without | 7b change |
|---|---|---|---|---|---|---|
| `conflicting-search-design` | 0.958 | 1.000 | 0.625 | 0.958 | 0.458 | 0.000 |
| `fuzzy-membership-tier` | 0.933 | 1.000 | 0.467 | 1.000 | 0.400 | +0.067 |
| `small-rename` | 1.000 | 1.000 | 0.667 | 1.000 | 0.667 | 0.000 |
| `large-goal-slices` | 1.000 | 1.000 | 0.458 | 0.958 | 0.500 | −0.042 |
| `spec-for-subagent-build` | 0.952 | 0.857 | 0.476 | 0.762 | 0.429 | **−0.190** |
| **Overall** | 0.969 | 0.971 | 0.539 | **0.936** | 0.491 | −0.033 |

- **7b does not meet the bar.** The suite scores 0.936 with the skill, under 0.95, and
  `spec-for-subagent-build` is 0.190 below iteration 4. Mean Δ is +0.445, and the run
  pass rate (with) is 67% (10/15).
- In 7b, `spec-for-subagent-build` failed `01-spec-file-name-and-header` in all 3
  with-skill runs:
  - Run 3 never loaded the skill. It wrote `docs/spec/csv-export-signals.md`, with no
    date in the name, no `Based on` or Progress, and a `## Goal` section under the
    header.
  - Runs 1 and 2 loaded the skill. Their spec files are not in the report, and the
    temp folders were not kept, so the cause is unknown. It may be the bullet, the
    cut, or noise.
- 7a is not a clean measure of either commit. Its two failing runs were both in
  `spec-for-subagent-build`. Run 2 failed the trace judges for the header and the
  Units fields, though its reply names
  `docs/spec/2026-11-29-1224-saved-signals-csv-export.md` and Units U0–U5. Run 3
  failed "stands alone" (A69, tier 2, not cut).

Status: open. Nothing is on `main`; the cut lives on the branch
`build/brainstorm-atom-cut`. The next step, proposed to the user, is an A/B of
`spec-for-subagent-build` only: the pure cut `752363e` against `c4e96e5`, with-skill
arm, 3 runs each, `--keep-temp`, capped at $5. Per the spec, if both fail, restore the
atoms the traces point to and rerun. If that still fails, restore the whole skill.

## What we learned

1. **The skill's value is conventions plus restraint, not intelligence.** The baseline
   writes reasonable content. It fails on file layout, headers, slicing, and knowing
   when to stop. That is why the skill is short, and why we did not add generic
   "principles".
2. **Fix the eval before you fix the skill.** About half the failures in iterations 1
   and 2 were eval bugs (a missing fixture) or graders that were too literal. Read the
   transcript before you change a rule.
3. **Single-turn evals cannot test the interview loop.** `claude plugin eval` checks
   one turn. The membership case checks that the first question group is good. It does
   not check the back-and-forth.
4. **Read the trace the grader reads.** A judge that sees a cut trace, or a regex tuned
   on one run, grades the wrong thing with full confidence. Test every grader against
   real traces from both arms before the full run, and again after it.
5. **Small numbers, one run per iteration.** 3 runs per arm is enough to see large
   effects, but a ±0.1 change on one case can be noise.
6. **A one-turn probe tests whether the model knows a rule, not whether it applies it
   unprompted.** Asked directly, the model gets the answer right. In a real task it may
   never think of it. So the known atoms that a task case exercises (tier 2) were kept
   until a task eval tests each one.
7. **"Known" is per model.** 8 of the 54 atoms Opus already knew failed on Sonnet
   without the skill. A cut made on one model's probes can hurt a smaller one.
8. **A probe prompt must state its whole situation.** 23 probes referred to an earlier
   turn or a file that did not exist, and both arms went looking for it.

## Confounders

- Grader wording changed between iterations: `07` after iteration 2, and `04` before
  iteration 3. Part of the jump in iteration 3 is fairer grading, not a better skill.
- Iterations 1 and 2 ran before this repo existed. The skill text for those iterations
  is described above, but it is not in git history. Iteration 3's skill is the first
  commit.
- Iteration 4 mixes runs: `conflicting-search-design` and `fuzzy-membership-tier` are
  from the first attempt, `small-rename` from a rerun after auth failures, and the other
  two cases from a rerun with the new file graders. The `build` trace-regex graders were
  fixed after the run and rescored from the kept traces, so those graders were not
  blind to the runs they score.
- `large-goal-slices` gained grader `08` in iteration 4, so its score is over 8 graders,
  not 7.
- Iteration 5's graders were fixed after runs 2 and 3, against those runs' traces. The
  scores are regraded from the kept traces, so the graders were not blind to the runs
  they score. The cuts are judged on the same run, before the skill lost those rules.
- Iteration 7's probe classes rest on one run per arm for the 62 atoms whose arms
  agreed. The Sonnet check is one run per atom. The 7b failures in
  `spec-for-subagent-build` have no kept spec files, so their cause is not known.
- The skill changed while suite 7a ran (the user's "Goal and non-goals" bullet), so 7a
  mixes the pure cut and the cut with the bullet. Only 7b ran on one fixed skill
  (`c4e96e5`). No suite has run on the pure cut (`752363e`) alone.
