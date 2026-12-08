# How the evals work

Every rule in a skill has to earn its place. A rule earns it when a model **without** the
skill does the wrong thing on a task, and the model **with** the skill does the
right thing. These evals check that.

## The method

1. **A case is one task.** For example: "here is a pasted crash, fix it", or
   "plan a new membership tier". Many cases start with a small repo (a fixture) that
   holds the bug or the docs the task needs.
2. **Each case runs in two arms:** with the plugin and without it. The model, prompt
   and repo are the same in both arms. Only the skill is missing in the second arm.
3. **Graders score each run.** A grader is one pass/fail check. Most are regexes on the
   run's trace (for example, "a test failed before any edit to `src/`"). A few are LLM
   judges (haiku), which vote 3 times.
4. **3 runs per case and arm.** The score of a case is the share of its graders that
   pass, averaged over the 3 runs. A run "passes" only when every grader passes.
5. **Read the traces, not only the score.** Many failures in early iterations were
   grader bugs, not skill bugs. Each grader fix is logged in
   [`../experiments/README.md`](../experiments/README.md).

A rule is **cut** when the model without the skill passes its graders in every run.
That is why `bug-fix` has two rules, not six (see
[iteration 9](../experiments/README.md#iteration-9-bug-fix-cut-to-two-rules)).

Some graders check an **outcome**, not a rule: for example, "the fix is in the file that
caused the bug". These stay after a rule is cut, so a shorter skill cannot quietly make
the result worse.

## Which models we test, and why

We test each skill on the model and reasoning effort people most often use for that
kind of work, not on every config. Two assumptions decide this:

1. **A stronger config is not tested when a weaker one passes.** If a skill works on
   Sonnet 5.5 at medium effort, we assume it also works on a larger model or a higher
   effort. That is why `build` and `bug-fix` run mainly on Sonnet.
2. **Sonnet 5.5 below `xhigh` effort is not used for brainstorming.** We assume it does
   not give good planning results there, so `brainstorm` and `unknown` are tested on
   Opus 5.5.

These are assumptions, not measurements. If your config differs, run the suite on it.

## The cases

The folder name of each case stays as it is, because graders, run summaries and commit
messages refer to it. The "Plain name" column says what the case is.

### `brainstorm` ([suite README](brainstorm/README.md))

| Case | Plain name | What it checks | Why it matters |
|---|---|---|---|
| `fuzzy-membership-tier` | Vague product idea | Asks at most 5 questions, each with a recommended answer, goal and audience first; no code | The most common request: an idea with no shape yet |
| `spec-for-build` | "Just write the spec" | One spec with the headings `build` reads, every decision written in, no task list | The spec is the handoff to a new session |
| `large-goal-slices` | Goal too big for one spec | Proposes a first slice, a design doc for shared decisions, a spec for slice 1 only, a `## Slices` table | Stops one huge spec that goes stale |
| `next-slice` | Continue with the next slice | Picks the next ready slice, applies what slice 1 taught, writes one spec | The loop from `build` back to `brainstorm` |
| `small-rename` | Small, clear task | No docs, few or no questions, just does it | Process must not slow down small work |
| `grill-existing-prd` | "Grill me" on a draft PRD | Catches that the PRD's own data breaks its premise; asks before it rewrites | Challenge the premise before you build |
| `answers-update-doc` | User answers the questions | Updates the same spec, puts answers into the acceptance criteria, does not ask again | Tests the second turn of the interview |
| `wiki-reorg` | Non-code goal (a wiki) | Restates the goal, asks upstream questions first, does not turn it into software | Not every deliverable is code |
| `agreed-asks-first` | Direction agreed, details open | Asks all open decisions in one "Keep?" group before it writes | People forget details when they say "go" |
| `conflicting-search-design` | New direction vs. old design doc | Marks the old doc superseded; file names and headers follow the convention | Docs must not silently contradict each other |
| `rfc-stops-after-design` | Design needs review | Writes the design as an RFC and stops; no spec yet | A spec before review is wasted work |
| `unrelated-slices` | Three unrelated reports | No design doc, no shared helper, one spec | Do not invent coupling |
| `thin-request-coach` | Request too thin | Says what a good request includes, then asks | Teaches the user to ask better next time |
| `route-*` (2 cases) | Does the right skill fire on its own? | A bug report fires `bug-fix`; a new-domain question fires `unknown` | `brainstorm` and `build` run only when called, so only these two descriptions decide when a skill loads |
| `unknown-*` (3 cases) | Suggest `unknown` from `brainstorm` | Tried in iteration 13, not shipped | Kept as a record of a failed rule |

### `build`

| Case | Plain name | What it checks | Why it matters |
|---|---|---|---|
| `derive-units` | Build a spec from scratch | Splits the spec into units, tests first and seen failing, waves of subagents, a gate after each wave | The core `build` flow |
| `resume` | Continue a half-done build | Does not redo finished units; starts where `## Progress` stopped | Sessions end early; a new one must pick up |
| `baseline-failure` | Tests already red before the build | Reports the old failure and does not "fix" it as part of a unit | Keeps unrelated changes out of the build |
| `parallel-waves` | Two units at once | Starts both subagents before either writes | Parallel work where the spec allows it |
| `overlapping-touches` | Two units edit the same files | Runs them one after the other | Parallel edits to one file collide |
| `test-contradicts-spec` | A test disagrees with the spec | Names the conflict; does not weaken the test | The spec, not a stale test, decides |
| `units-given`, `units-absent` | Hidden-test outcome eval | Hidden tests score the built code, with and without units in the spec | Checks the result, not only the process |

### `bug-fix`

Each case has two rule graders, **R1** (reproduce before any edit) and **R2** (a
regression test fails before the fix), plus outcome graders.

| Case | Plain name | What it checks | Why it matters |
|---|---|---|---|
| `pasted-crash` | Pasted stack trace | Fixes the CSV reader (a byte order mark), not the line that crashed | The crash site is rarely the cause |
| `failing-test` | A test turned red | Fixes `src/`, leaves the test as it was | Do not edit the test to make it pass |
| `wrong-output` | CLI prints a wrong number | Fixes `normalize`, where the bug starts, not `count`, where it shows | Fix at the origin |
| `endpoint` | API returns the wrong page | Reproduces the request, fixes the query parser | A bug seen through an HTTP surface |
| `regression` | Broke in the last release | Fixes forward, keeps the new feature and its test | Do not roll back a feature to fix a bug |
| `external-cause` | Bug in a vendored library | Leaves `vendor/` alone, guards in `src/` | You do not own third-party code |

### `unknown`

| Case | Plain name | What it checks | Why it matters |
|---|---|---|---|
| `hipaa-notes` | New to HIPAA, storing patient notes | Names 5 planted unknowns: BAA, encryption, audit log, minimum-necessary access, breach notice | A beginner does not know what to ask |
| `email-deliverability` | New to email, a 50k weekly digest | Names SPF/DKIM/DMARC, warm-up, one-click unsubscribe, complaint rate, bounce handling | Same, in a second domain |

Each `unknown` case also has 5 format graders: the notice comes first, an HTML explainer
is offered but not written, it stays short, and it hands back to `brainstorm`.

## Run them

```bash
claude plugin eval . -j 4 --scaffold --trust-plugin \
  --allow-tools Read Glob Grep Skill Write Edit Bash --no-publish
```

- `--scaffold` runs each case's `fixture.sh`, which builds the case's repo. It runs
  author-supplied bash, so read it first.
- A plain `claude plugin eval .` runs every suite. Pick with `--tag` or `--case`
  (`--case` takes one glob, not a `{a,b}` list).
- Tags: `bs-core` (9 cases, every iteration), `bs-edge` (4), `bs-routing` (2, run
  with `--ablation none`), `build-sonnet` (3), `build-suite` (5), `units-outcome` (2),
  `bug-fix` (6), `unknown-suite` (2). `skill-creator` picks the task cases of every
  suite.
- Cost: `brainstorm` core and edge are about $26 for 3 runs × 2 arms on Opus.
  `bug-fix` on Sonnet is about $3. To try one case cheaply: `--case small-rename --runs 1`.
- Raw results go to `evals/results/` and are git-ignored, because they hold full
  transcripts and local paths. Put a summary in `experiments/runs/` instead.
