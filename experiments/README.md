# Experiment log

This file records each eval run (an **iteration**): what changed, what the scores were,
and what we learned. For the method itself (cases, arms, graders, how to run them), read
[How the evals work](../evals/README.md) first.

In short: each case runs 3 times **with** the plugin and 3 times **without** it. Graders
check each run. The score is the share of graders passed, averaged over the runs. A run
"passes" only when every grader passes.

Iterations 1–8 are removed. They tested skill designs that no longer exist (a six-rule
`bug-fix`, an older `brainstorm` suite, specs with `## Units`, a `reflect` skill and
guardrail hooks). Commit `7a179a0` is the last one that has them. Iterations 9–13 keep
their numbers, so commit messages and links still match.

Per-run summaries (scores, turns, cost, each grader's votes) are in [`runs/`](runs/).
Transcripts and local paths are removed.

## Results by skill

Claude Code 2.1.337 in iterations 9, 12 and 13. LLM judges use haiku. "Effort" is set
with `CLAUDE_CODE_EFFORT_LEVEL`; the traces do not record it, so it is not verified.
Configs (model and effort) are never averaged or summed together.

### Summary

| Skill                           | Model, effort      | Cases × runs | With plugin | Without  | Gain  |
| ------------------------------- | ------------------ | ------------ | ----------- | -------- | ----- |
| `brainstorm`                    | Opus 5.5, default  | 13 × 3       | **0.98**    | 0.62     | +0.36 |
| `build`                         | Sonnet 5.5, medium | 3 × 3        | **0.98**    | 0.48     | +0.50 |
| `build`                         | Sonnet 5.5, high   | 3 × 3        | **0.97**    | 0.54     | +0.43 |
| `bug-fix`                       | Opus 5.5, medium   | 6 × 3        | **0.96**    | 0.61     | +0.35 |
| `bug-fix`                       | Sonnet 5.5, medium | 6 × 3        | **1.00**    | 0.53     | +0.47 |
| `bug-fix`                       | Sonnet 5.5, high   | 6 × 3        | **1.00**    | 0.62     | +0.38 |
| `unknown`, HIPAA notes          | Opus 5.5, medium   | 1 × 3        | **0.60**    | 0.33     | +0.27 |
| `unknown`, email deliverability | Opus 5.5, medium   | 1 × 3        | 0.87        | **1.00** | −0.13 |

- For `unknown`, the score counts only the five planted unknowns (the key facts the
answer must name). On email deliverability the run without the plugin did better;
the cap of 3 to 5 unknowns may be the cause. Two cases are too few to judge it.
- 3 runs per case shows large effects. A difference of about ±0.1 on one case can be
noise.
- Effort was set with `CLAUDE_CODE_EFFORT_LEVEL`; the traces do not record it.
- Each skill is tested on the model and effort most people use for that work, not on
every config. See [Which models we test, and why](../evals/README.md#which-models-we-test-and-why).

### `brainstorm`

| Iteration | Date (UTC) | Model | Cases | With | Without | Gain | Runs fully passed (with) | Cost | Time |
|---|---|---|---|---|---|---|---|---|---|
| 11 (regraded from traces) | 2026-12-06 | Opus 5.5, default effort | 13 | **0.98** | 0.62 | +0.36 | 87% | $28.17 | ~20 min (est.) |

The per-case table is under [iteration 11](#iteration-11-brainstorm-suite-redesigned-around-its-top-use-cases).
The time is an estimate: the run also held the `bug-fix` and `build` cases.

Since iteration 13, `brainstorm` and `build` run only when called
(`disable-model-invocation: true`), and every eval prompt for them starts with
`/lean-harness:brainstorm` or `/lean-harness:build`. The skills' rules did not change,
so the scores above were not rerun. They were measured with plain prompts, where the
model chose to load the skill. The two routing cases that checked `brainstorm` fires on
its own (`route-grill-me`, `route-lets-plan`) were removed.

### `build`

| Iteration | Date (UTC) | Model | Cases | With | Without | Gain | Runs fully passed (with) | Cost | Time |
|---|---|---|---|---|---|---|---|---|---|
| 12 | 2026-12-06 | Sonnet 5.5, medium | 3 | **0.98** | 0.48 | +0.50 | 89% | $6.51 | 11.5 min |
| 12 | 2026-12-06 | Sonnet 5.5, high | 3 | **0.97** | 0.54 | +0.43 | 89% | $9.56 | 20.4 min |

The per-case tables are under [iteration 12](#iteration-12-build-on-sonnet-55-three-common-cases).

### `bug-fix`

| Iteration | Date (UTC) | Model | Cases | With | Without | Gain | Runs fully passed (with) | Cost | Time |
|---|---|---|---|---|---|---|---|---|---|
| 9 | 2026-12-05 | Sonnet 5.5, high | 2 | **1.00** | 0.55 | +0.45 | 100% | $1.07 | 0.9 min |
| 10 | 2026-12-06 | Opus 5.5, medium | 6 | **0.96** | 0.61 | +0.35 | 83% | $6.54 + $1.19 | 3.3 + 0.8 min |
| 10 | 2026-12-06 | Sonnet 5.5, medium | 6 | **1.00** | 0.53 | +0.47 | 100% | $2.83 + $0.47 | 2.0 + 0.5 min |
| 10 | 2026-12-06 | Sonnet 5.5, high | 6 | **1.00** | 0.62 | +0.38 | 100% | $3.09 + $0.53 | 2.5 + 0.5 min |

Iteration 9 had two cases, iteration 10 six, so their rows are not comparable. In
iteration 10, cost and time are the first run plus a rerun of `endpoint`. The first run
includes 18 `endpoint` runs that could not work (see iteration 10), so it costs more
than the cases it reports.

| Case (iteration 10) | Plain name | Opus medium, with / without | Sonnet medium, with / without | Sonnet high, with / without |
|---|---|---|---|---|
| `pasted-crash` | Pasted stack trace (CSV with a byte order mark) | 1.00 / 0.50 | 1.00 / 0.50 | 1.00 / 0.50 |
| `failing-test` | A test turned red after a refactor | 0.75 / 0.50 | 1.00 / 0.50 | 1.00 / 0.50 |
| `wrong-output` | CLI prints a wrong number | 1.00 / 0.73 | 1.00 / 0.60 | 1.00 / 0.73 |
| `endpoint` | API returns the wrong page | 1.00 / 0.78 | 1.00 / 0.33 | 1.00 / 0.67 |
| `regression` | Broke in the last release | 1.00 / 0.58 | 1.00 / 0.67 | 1.00 / 0.58 |
| `external-cause` | Bug in a vendored library | 1.00 / 0.58 | 1.00 / 0.58 | 1.00 / 0.75 |

Iteration 9 cases: `upstream-cause` (later renamed `wrong-output`) 1.00 / 0.60, and
`external-cause` 1.00 / 0.50.

### `unknown`

Iteration 13, Opus 5.5, medium effort, 2 cases × 3 runs per arm, $2.30, 223 s.

| Case | Plain name | Planted unknowns, with / without | All graders, with / without |
|---|---|---|---|
| `hipaa-notes` | New to HIPAA, storing patient notes | 0.60 / 0.33 | 0.77 / 0.27 |
| `email-deliverability` | New to email, a 50k weekly digest | 0.87 / 1.00 | 0.93 / 0.60 |

"Planted unknowns" counts only the five key facts the answer must name; this is the
score that decides whether the skill stays. "All graders" adds five format checks
(notice first, HTML offered but not written, short, hands back), which the arm without
the plugin fails by design.

## What changed in each iteration

### Iteration 9: `bug-fix` cut to two rules

- **Skill change.** `bug-fix` now has two rules: **R1** reproduce the bug before any
  edit, and **R2** see a regression test fail before the fix.
- **Cut:** three rules the model already follows without the skill (fix at the origin,
  smallest fix, verify on the same surface). Also cut: the rule to commit the test on
  its own (`test:` then `fix:`), and the label `contained, not fixed` for a bug in
  third-party code. The model without the skill already left `vendor/` alone and
  suggested reporting upstream; only the exact phrase was missing. The real gap was the
  test: without the skill, the model wrote none, or wrote it after the fix.
- **Graders.** One grader per rule. The checks for the cut rules stay as outcome
  graders, so a shorter skill cannot make the result worse.
- **Result** (Sonnet 5.5, 3 runs per arm, $1.08): with 1.00, without 0.55. R1 and R2
  each passed 6/6 with the skill and 0/6 without. Every outcome grader passed in all 12
  runs in both arms, so the two rules did not narrow anything else.
- **Grader fix.** Test output piped through `grep` kept only the assertion diff, so 4 of
  6 R2 verdicts first read as fails. R2 now also accepts the diff header.
- Not graded: one run with the skill edited the spec without being asked.
- Afterwards, the fixture specs were updated to today's spec headings. Not rerun since.
  Summary: [`runs/2026-12-05-iter-9.json`](runs/2026-12-05-iter-9.json).

### Iteration 10: six realistic bug reports on three configs

- **Suite.** `bug-fix` now has six cases, one per common kind of bug report (see the
  table above). Each prompt starts with `/lean-harness:bug-fix`. A probe showed that the
  arm without the plugin reads the prefix as text and still works on the bug.
- **Skill change.** `build` now uses the `bug-fix` rules for a bug its tests miss.
- **Run:** 3 runs per case and arm, on Opus medium, Sonnet medium and Sonnet high.
  Summary: [`runs/2026-12-06-iter-10.json`](runs/2026-12-06-iter-10.json).
- **`endpoint` had to be rebuilt.** The eval sandbox blocks opening a port (`listen
  EPERM`), so all 18 first runs failed. The case now calls the handler in-process with
  `node request.js "<path>"`. Only the second run is reported.
- **Graders gave different verdicts on the eval's regex engine.** The eval runs on a
  JavaScriptCore-based engine. On long traces, some patterns backtracked too much and
  returned "no match" where Node matched: 23 wrong verdicts. The patterns are fixed,
  and a test now runs every grader on every kept trace under both Node and `jsc`.
- **Other grader fixes.** `endpoint` 03 passed a run that wrote no code and failed one
  that used a shell variable. `regression` 03 failed runs that added their test to the
  existing test file; it now fails only when the existing test is removed or changed.
- **Not fixed.** `failing-test` 02 has the same over-strict shape: Opus with the skill
  added its test to the existing file and scores 0.75 for it. Two Sonnet runs on
  `external-cause` pass every grader but get end-of-month dates wrong; the grader checks
  one date only.
- **Result.** With the skill, only `failing-test` 02 on Opus failed. Without the skill,
  R1 or R2 failed in 16 of 18 runs on Opus and 18 of 18 on each Sonnet config.

### Iteration 11: `brainstorm` suite redesigned around its top use cases

- **Suite.** Cases are split into three tiers by tag: **core** (`bs-core`, the top use
  cases, every iteration), **edge** (`bs-edge`, conventions and rare paths) and
  **routing** (`bs-routing`, which skill fires). [`../evals/brainstorm/README.md`](../evals/brainstorm/README.md)
  maps each SKILL.md rule to its graders.
- **New cases:** grill a broken PRD, the second turn after the user answers, a wiki
  reorganisation, and "direction agreed, ask first". Four routing cases.
- **Skill change.** When the direction is agreed, `brainstorm` now asks every open
  decision before writing, in one group of "Keep?" questions. It writes first only when
  the user says not to wait.
- **Run:** Opus 5.5, 3 runs per arm, $28.17 for `brainstorm`. Routing: 12 of 12 runs
  pass. Summary: [`runs/2026-12-06-iter-11.json`](runs/2026-12-06-iter-11.json).
- **The LLM judge failed 9 correct outputs.** It was asked to find a doc's contents in a
  long trace and could not see them. Those graders are regexes on the Write call now.
  Three over-strict graders were reworded. Scores were regraded by hand from the traces:
  with 0.98, without 0.62 (as first run: 0.94).

| Case | Plain name | Tier | With | Without | Gain |
|---|---|---|---|---|---|
| `large-goal-slices` | Goal too big for one spec | core | 1.00 | 0.39 | +0.61 |
| `rfc-stops-after-design` | Design needs review | edge | 1.00 | 0.40 | +0.60 |
| `spec-for-build` | "Just write the spec" | core | 0.97 | 0.43 | +0.53 |
| `unrelated-slices` | Three unrelated reports | edge | 1.00 | 0.47 | +0.53 |
| `fuzzy-membership-tier` | Vague product idea | core | 1.00 | 0.53 | +0.47 |
| `small-rename` | Small, clear task | core | 1.00 | 0.67 | +0.33 |
| `conflicting-search-design` | New direction vs. old design doc | edge | 0.96 | 0.62 | +0.33 |
| `grill-existing-prd` | "Grill me" on a draft PRD | core | 1.00 | 0.73 | +0.27 |
| `wiki-reorg` | Non-code goal (a wiki) | core | 0.87 | 0.60 | +0.27 |
| `agreed-asks-first` | Direction agreed, details open | core | 0.92 | 0.67 | +0.25 |
| `next-slice` | Continue with the next slice | core | 1.00 | 0.76 | +0.24 |
| `answers-update-doc` | User answers the questions | core | 1.00 | 0.81 | +0.19 |
| `existing-layout` | Follow the repo's doc layout | edge | 1.00 | 1.00 | 0.00 |

- **Questions leaked out of the group.** In 3 of 6 replies, the skill asked 5 good
  questions and then more after them. Step 2 now says: every question goes in the group,
  upstream ones first. A rerun of the two affected cases: `agreed-asks-first` 1.00 /
  0.42, `wiki-reorg` 0.93 / 0.60, and no question after the group. The other 11 cases
  were not rerun.
- `existing-layout` scored 1.00 without the skill, so it measured nothing and was
  dropped.
- On `grill-existing-prd`, the model without the skill also caught the broken premise.
  The skill's gain there is the question format, not the insight.

### Iteration 12: `build` on Sonnet 5.5, three common cases

- **Suite:** the three most common `build` cases, tag `build-sonnet`: build a spec from
  scratch (`derive-units`), continue a half-done build (`resume`), and tests already red
  before the build (`baseline-failure`, new). Prompts now start with
  `/lean-harness:build`. Summary: [`runs/2026-12-06-iter-12.json`](runs/2026-12-06-iter-12.json).

Sonnet medium:

| Case | Plain name | With | Without | Gain | Runs fully passed (with) |
|---|---|---|---|---|---|
| `derive-units` | Build a spec from scratch | 1.00 | 0.31 | +0.69 | 3/3 |
| `resume` | Continue a half-done build | 1.00 | 0.80 | +0.20 | 3/3 |
| `baseline-failure` | Tests already red | 0.94 | 0.33 | +0.61 | 2/3 |
| **Overall** | | **0.98** | 0.48 | **+0.50** | 89% |

Sonnet high:

| Case | Plain name | With | Without | Gain | Runs fully passed (with) |
|---|---|---|---|---|---|
| `derive-units` | Build a spec from scratch | 0.92 | 0.31 | +0.62 | 2/3 |
| `resume` | Continue a half-done build | 1.00 | 0.87 | +0.13 | 3/3 |
| `baseline-failure` | Tests already red | 1.00 | 0.44 | +0.56 | 3/3 |
| **Overall** | | **0.97** | 0.54 | **+0.43** | 89% |

- **Failures with the skill.** Sonnet medium, `baseline-failure`: the coordinator ran
  `sed -i` on `src/normalize.js` itself. A real violation. Sonnet high, `derive-units`:
  the test-writer built a scratch copy of `src/slug.js` in `$TMPDIR` to check its own
  tests. The graders match any `src/*.js` path, so they counted it. A grader
  over-match, left unchanged; the score is reported as is.
- Without the skill, scores are low mainly because the model uses no subagents and no
  gate, as expected.
- One grader fix after a probe: `baseline-failure` 06 expected two JSON keys in the
  wrong order.

### Iteration 13: the first `unknown` eval, and a `brainstorm` suggestion line

- Opus 5.5, medium effort, 3 runs per case per arm. Total $6.76, 431 s. Summary:
  [`runs/2026-12-06-iter-13.json`](runs/2026-12-06-iter-13.json).
- **`unknown` changes (kept).** It says what it is in its first line and lets the user
  skip. It names 3 to 5 unknowns and at most 3 common mistakes. It offers a one-page
  HTML explainer and writes it only on "yes". It ends by pointing to `/brainstorm`.
- **`unknown` result** (table above): it stays. On email deliverability the arm without
  the plugin is ahead; only the bounce-handling grader separates the arms. The 3-to-5
  cap may cause it. More cases are needed before judging the cap.
- **Tried and reverted: a line in `brainstorm` that suggests `/unknown`** when the user
  seems new to the domain.

| Case | Plain name | Line expected | Score |
|---|---|---|---|
| `unknown-implicit-payouts` | Payout plan that breaks rules the user never names | yes | 0.00 |
| `unknown-midway-not-sure` | User answers "no idea" mid-interview | yes | 0.33 |
| `unknown-expert-refunds` | A payments expert | no | 3 of 3 |
| `thin-request-coach` | Request too thin | no | 3 of 3 |
| `small-rename` | Small, clear task | no | 3 of 3 |

- **Why it failed:** in most runs the model went straight to the `unknown` skill, not
  to `brainstorm`, so the line could never appear. The routing already does the job.
- **Eval fixes:** `claude plugin eval` rejects `focus: response` and has no `response`
  regex target. The graders use `last_message` instead.
- Routing: all 4 `bs-routing` cases score 1.00.

## What we learned

1. **The skill's value is conventions plus restraint, not intelligence.** The model
   without the skill writes reasonable content. It fails on file layout, headers,
   slicing and knowing when to stop. That is why the skills are short.
2. **Fix the eval before you fix the skill.** About half the early failures were eval
   bugs: a missing fixture, or a grader that was too literal. Read the transcript before
   you change a rule.
3. **Single-turn evals cannot test the interview loop.** `answers-update-doc` fakes the
   second turn; the full back-and-forth is untested.
4. **Read the trace the grader reads.** A judge that sees a cut trace, or a regex tuned
   on one run, grades the wrong thing with full confidence. Test every grader on real
   traces from both arms, before and after the full run.
5. **Small numbers.** 3 runs per arm shows large effects. A ±0.1 change on one case can
   be noise.
6. **Asking the model a rule is not the same as watching it apply the rule.** Asked
   directly, the model knows the answer. In a real task it may never think of it. Cut a
   rule only after a task eval shows the model without the skill follows it.
7. **"Known" depends on the model.** A rule Opus follows without the skill can fail on
   Sonnet. A cut based on one model can hurt a smaller one.
8. **A probe prompt must state its whole situation.** A prompt that refers to an
   earlier turn or a missing file sends both arms looking for it.
9. **A grader for an exact phrase measures the convention, not the behaviour.** No
   model writes `contained, not fixed` unprompted, so that grader gave the skill credit
   the behaviour did not earn (iteration 9).
10. **Do not ask an LLM judge to find a file's contents in a long trace.** It failed
    correct docs it could not see (iteration 11). Check contents with a regex on the
    Write call, or with a judge that reads the file directly.
