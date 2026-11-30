# lean-harness

A lean, eval-backed harness for Claude Code.

We read the popular harnesses and the recent talks from Anthropic engineers. Most of
what the harnesses contain, current models already do without help. This repo keeps
only the parts that change what the model does, and it measures that change with a
with/without eval.

| Component | Path | What it does |
|---|---|---|
| `brainstorm` skill | [`skills/brainstorm/SKILL.md`](skills/brainstorm/SKILL.md) | Interviews you, challenges the premise, right-sizes the goal into slices, decides which docs (PRD → design → spec) are worth writing, then writes them. No plan layer. |
| `build` skill | [`skills/build/SKILL.md`](skills/build/SKILL.md) | Builds a spec in a fresh session. The main agent coordinates subagents in waves from the spec's `## Units`, has tests written first, runs a gate after each wave, triages failures, and keeps `## Progress` in the spec so a later session can resume. |
| `bug-fix` skill | [`skills/bug-fix/SKILL.md`](skills/bug-fix/SKILL.md) | Fixes a reported bug. Reproduces it on the real surface before any edit. Commits a failing regression test before the fix. Contains a cause outside the project with a guard labeled `contained, not fixed`, and names the upstream cause. |
| Deny-rule example | [`examples/settings.deny.json`](examples/settings.deny.json) | Permission deny rules for irreversible actions (force push, `git reset --hard`, `git clean -f`, `rm -rf`, package publish) and for reading `.env` files. Not installed by the plugin: copy what fits. See [Deny rules](#deny-rules). |
| Eval suites | [`evals/brainstorm/`](evals/brainstorm/), [`evals/build/`](evals/build/), [`evals/bug-fix/`](evals/bug-fix/), [`evals/brainstorm-atoms/`](evals/brainstorm-atoms/) | `brainstorm`: 5 cases. `build`: 3 cases (parallel waves, resume, a test that contradicts the spec). `bug-fix`: 2 cases (upstream cause, external cause). These task cases have the tag `skill-creator`. `brainstorm-atoms`: 95 one-turn atom probes, tag `atom-probe`. Run with `claude plugin eval` against a no-plugin baseline. |
| Experiment log | [`experiments/`](experiments/) | What changed in each iteration, the scores, and what we learned. |
| Design and roadmap | [`docs/design/`](docs/design/) | Why the harness has this shape, and the slices still to build. |

## Install

```text
/plugin install lean-harness --marketplace yenchenchou/lean-harness
```

On Claude Code older than 2.1.275, use two steps:

```text
/plugin marketplace add yenchenchou/lean-harness
/plugin install lean-harness@lean-harness
```

The skills are then `/lean-harness:brainstorm`, `/lean-harness:build <spec path>` and
`/lean-harness:bug-fix <description>`.
Plan in one session, then build in a new one: the spec is the handoff, so the planning
chat can be gone by build time.

`brainstorm` also triggers by itself on
"brainstorm X", "help me think through X", "grill me", "let's plan X", or a request
for a PRD, RFC, ADR, design doc or spec.
`bug-fix` also triggers by itself on "fix this bug", "X prints the wrong value", "this
test fails", or a pasted error with a request to fix it.

If you also keep a copy at `~/.claude/skills/brainstorm/`, remove it after you install
the plugin. Two copies with the same description compete for the trigger.

## Deny rules

What must never happen belongs in permission rules and the sandbox, not in a skill's
prose. The plugin ships an example set of deny rules.

Lint-after-edit and tests-at-stop hooks were built and then removed, because the eval
showed no difference with them (see [iteration 6](experiments/README.md#iteration-6-guardrail-hooks-removed)).

[`examples/settings.deny.json`](examples/settings.deny.json) lists
[permission deny rules](https://code.claude.com/docs/en/permissions) for actions that
are hard to undo:

- force push: `--force`, `--force-with-lease`, `-f`, and a `+` refspec. Lease is
  included because it still overwrites commits on the remote. Drop that rule if you
  rebase pushed branches on purpose.
- `git reset --hard` and `git clean -f` (with `-fd`, `-fdx`, `-df` and `--force`)
- `rm -rf` and its spellings (`-fr`, `-Rf`, `-r -f`, `--recursive --force`)
- publishing a package: `npm`, `pnpm`, `yarn`, `bun`, `cargo`, `twine`, `uv`,
  `poetry`, `gem`
- reading `.env` and `.env.*` files at any depth

The plugin does not install these rules, because what is irreversible depends on the
project. Copy the rules that fit into the `permissions.deny` list of the project's
`.claude/settings.json` (shared with the team) or `.claude/settings.local.json` (only
you). Lists merge across settings files, and a deny rule wins over any allow rule.
Run `claude doctor` afterwards: it lists any rule it skipped as malformed.

Deny rules are a safety net, not a sandbox. A `Bash` rule matches the command text as
Claude writes it, so `Bash(rm -rf *)` does not stop `/bin/rm -rf`, `bash -c 'rm -rf …'`,
`rm -rfv`, or a script that deletes files itself. `Read` rules cover Claude's file tools
and file commands such as `cat`, but not a program that opens the file itself. For a
boundary that holds, use the [sandbox](https://code.claude.com/docs/en/sandboxing).
Some patterns also catch a harmless command, such as `git clean -n` with an `f` in a
path.

## Design rule: a component must earn its place

A rule stays in the harness only if a model without it does the wrong thing. We check
this with a with/without eval for each case. Without the skill, the baseline does not
fail for lack of intelligence. It fails in two ways:

1. **It cannot know your conventions.** These are file names (`YYYY-MM-DD-HHMM-topic.md`),
   one folder per doc layer, `Status` / `Based on` / `Supersedes` headers, a `## Slices`
   table, and specs with `## Invariants` and runnable acceptance criteria.
2. **It does too much.** It writes a step-by-step plan in every large-goal run, writes
   code for a fuzzy business question, and wants docs for a one-line rename.

The skill fixes both, and the score shows it: **0.97 with the skill against 0.38
without** (iteration 3, 3 runs per arm). Generic advice like "think carefully", "fix
root causes" or "prefer small changes" is not in the skill. Current models already do
these things, so the lines would cost context and change nothing.

## Ideas from Anthropic engineers

Three recent [AI Engineer](https://ai.engineer) talks make the same argument from the
inside: the harness should shrink as models improve, and what is left should be
checked, not hoped for. The first two are by Anthropic staff.

| Talk | Idea | Where it is in this repo |
|---|---|---|
| [**Rethinking Claude Code Best Practices**](https://ai.engineer/talks/vlfCjWuv4es-rethinking-claude-code-best-practices): Lydia Hallie, Anthropic, Claude Code team (AI Engineer CODE 2026) | CLAUDE.md should hold only what Claude cannot see from your code. Prune emphatic instructions written for older models. | The design rule above, applied to skills: a line stays only if the eval shows the model needs it. |
| | Turn "done" into a pass/fail check, and ask for real outputs. | The spec's `## Acceptance criteria` and `## Invariants`. "Inconclusive" counts as a fail (`build`, section 5). |
| | Enforce what must never happen with deny rules, the sandbox and hooks, not with prompt text. | [Deny rules](#deny-rules): an example deny-rule set. The skills have no "never do X" lines for this reason. |
| [**How to Build Agents That Run for Hours (Without Losing the Plot)**](https://ai.engineer/talks/mR-WAvEPRwE-build-agents-that-run-hours-without-losing): Ash Prabaker and Andrew Wilson, Anthropic Applied AI (AI Engineer Europe 2026) | Keep the builder and the evaluator apart. A critic is easier to tune than a self-critical builder. | `build`, section 6: a fresh agent reviews the result against the spec, not the diff. The evals use separate LLM judges. |
| | Remove scaffolding when the current model no longer needs it. Read the full traces to decide what stays. | The experiment method: read the transcript before changing a rule ([lesson 2](experiments/README.md#what-we-learned)), and rerun the suite on each new model. |
| | Durable state in a JSON feature list, structured handoff, a hook that stops for a human. | **Not yet.** Slice 2, the `autonomous-run` skill. |
| [**Your SKILL.md is 70% of Things the Model Already Knows**](https://ai.engineer/code/2026/talks/online-skills-knowledge): Nikolay Petrov (AI Engineer CODE 2026; no affiliation listed) | Split a skill into atomic facts. Ask each with and without the skill. Correct in both arms means the model already knows it. Correct only without means the skill hurts. | **In progress** (iteration 7). 95 atoms of `brainstorm` probed with and without the skill on Opus 5.5, and the cut candidates without it on Sonnet 5.5. 25 known atoms that no task case exercises were cut on a branch (222 → 187 lines). The task suite result is not settled yet: a rerun scored 0.94, under the 0.95 bar, and the cause is being tested. See [iteration 7](experiments/README.md#iteration-7-atom-audit-and-tier-1-cut-of-brainstorm). |

These talks are a check on the design, not its origin. The rules came from the
harnesses below and from our own eval failures.

## What we referenced, and what we kept

This harness is a selection from the sources below. Each source has a "Kept" and a
"Left out" column, so you can see why the result is this small.

| Source | Kept | Left out, and why |
|---|---|---|
| [**obra/superpowers**](https://github.com/obra/superpowers): `brainstorming`, `writing-plans` | Ask before you build. Propose an approach with its trade-offs. Write a dated design doc. Get approval before you build. | **The code-first workflow.** It turns every brainstorm into TDD, worktrees and verification runs, even when the deliverable is a set of documents. **The plan layer.** A file-by-file plan repeats the implementation, costs tokens, and is wrong in the details. A capable model builds better from a good spec. **One question per turn.** We ask related questions in groups of at most 5, which is faster. |
| [**mattpocock/skills**](https://github.com/mattpocock/skills): `grill-me` | Interview relentlessly. Walk the decision tree with upstream decisions first. Give a recommended answer with each question. Look questions up in the code instead of asking. | Nothing. It is the core of step 2. We added limits on top: at most 1 question for small tasks, and no interview when the direction is already agreed. |
| [**anthropics/knowledge-work-plugins**](https://github.com/anthropics/knowledge-work-plugins): product-management `/brainstorm` | Challenge the premise ("right problem, or a symptom?"). The PRD layer for "why, and for whom?". | The open-ended diverge and provoke phases. The skill converges on one recommendation instead. |
| [**phuryn/pm-skills**](https://github.com/phuryn/pm-skills): `pm-product-discovery` | The habit of naming the riskiest assumption first, which became "the first slice is the riskiest unknown or the highest value". | The full PM toolkit (pricing, canvases, market sizing, assumption matrices). Install that marketplace when you need those frameworks. They are a separate job. |
| [**cursor/plugins pstack**](https://github.com/cursor/plugins/tree/b7b93c36be9bcc36a74db438e0fd385d660bc559/pstack) (`poteto-mode` and playbooks, at `b7b93c3`) | "I don't believe in planning. The best spec is code." This is where the no-plan-layer rule comes from. Small slices, each one shippable and checkable. Restate the goal and the smallest change that meets it. Answer a question with a throwaway prototype when that is cheaper than asking. Verify on the real result, treat "inconclusive" as a fail, and let a fresh agent review against the spec. "Multi-phase plan" stops and waits for an explicit go. | **The `poteto-mode` router.** See below. **The 24 `principle-*` skills.** Current models follow most of them by default. **Model routing per role, and principle citations in every reply.** These cost tokens and add little. The harness and the user choose models. **Cursor-only parts:** `poteto-agent`, `/deslop`, `control-ui`, cloud agents. |
| [**Anthropic skill-creator**](https://github.com/anthropics/skills) and `claude plugin eval` | The method: realistic test prompts, a no-skill baseline, LLM graders with 3 judge votes, and iterating from the failures. The case format in `evals/`. | — |

Doc-layer ideas such as PRD, design doc, spec, RFC as a status and ADR are common
practice, not from one source. The spec's optional formal model uses TLA+.

Iteration 7 cut some kept ideas from the `brainstorm` text on a branch, because
one-turn probes showed Opus 5.5 and Sonnet 5.5 answer them correctly without the skill.
Whether the task suite holds without them is not settled yet (see iteration 7): the
premise question, the smallest result, one recommended
approach, the throwaway prototype, and the Mermaid diagram. The "inconclusive is a fail"
and fresh-reviewer rules still hold in `build`.

### Why there is no router

`poteto-mode` reads each request, picks one of 22 playbooks, and calls other skills
as the steps need them. We did not copy it, for these reasons:

- **Claude Code already routes.** Every skill's description is in context, and the
  model picks the one that matches. `poteto-mode` picks a playbook "by judgment",
  with no scoring rule, which is the same thing.
- **It costs context on every task.** A router loads before every hand-off. On small
  tasks that is waste, and it pushes the model toward ceremony. Our `small-rename`
  case scores 1.0 because the skill knows when to do less.
- **Playbooks with a real stop condition are worth keeping, as separate skills.**
  Examples are bug fix (reproduce first) and autonomous run (a checkable exit
  predicate). Give each its own description, so the harness routes to it directly.

## Run the experiments

```bash
claude plugin eval . -j 4 --scaffold --trust-plugin \
  --allow-tools Read Glob Grep Skill Write Edit Bash --no-publish
```

- `--scaffold` runs `fixture.sh` in `conflicting-search-design`, which writes the old
  design doc the case needs. It runs author-supplied bash, so read it first.
- A plain `claude plugin eval .` runs every suite, the 95 atom probes included. Pick
  with `--tag skill-creator` (the task cases), `--tag atom-probe` (the probes), or
  `--case`.
- One `brainstorm` suite run is 5 cases × 3 runs × 2 arms, about 15 minutes and about
  $11 (both iteration 7 runs).
- To try one case cheaply: `--case small-rename --runs 1`.
- Raw results go to `evals/results/` and are git-ignored, because they hold full
  transcripts and local paths. Put a summary in `experiments/runs/` instead.

## License

[MIT](LICENSE)
