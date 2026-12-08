<p align="center">
  <img src=".github/readme/icon.png" width="96" alt="">
</p>

<h1 align="center">Just Enough</h1>

<p align="center">
  <b>From product idea to working code, with just enough process.</b><br>
  Every rule earns its place in an eval.
</p>

A small, light harness (a Claude Code plugin that also installs in Codex, Copilot CLI,
Cursor and Gemini CLI) that helps you go from a product
idea to working code, including the non-coding product design in between, such as
PRDs and design docs.

It does not run the same fixed process every time. It judges how big the request is
and adjusts: a small change is just done, with no spec or plan; a feature gets a spec;
a new product area gets a PRD, a design doc and specs, split into smaller slices that
are built one at a time. It never writes a step-by-step plan, and it keeps a rule only
if a with/without eval shows the model needs it.

Four skills. `brainstorm` and `build` run only when you call them, so only about
0.8 KB of descriptions is loaded up front. Install it as is, or use
it as the start of your own harness. It builds on ideas from other harnesses and
talks; see [Credits and inspiration](#credits-and-inspiration).

## Why it exists

- **Models get better, so the harness should shrink over time.** A rule that fixed an
older model can cost context on a newer one and change nothing. Anthropic engineers
make the same argument (see [Credits and inspiration](#credits-and-inspiration)).
- **Large harnesses can be hard to take in.** Many of them are very good. But once a
harness grows to dozens of skills and playbooks, it gets hard to follow its structure,
or to tell whether the model still needs each rule. Here each rule comes with an eval
that runs with and without it, so you can see why it is there.
- **Not everyone runs the largest model at high effort.** Many plugins are written and
tuned with a lot of reasoning effort, while most people's AI budget is smaller. These
skills are also evaluated on Opus at medium effort and on Sonnet at medium (sometimes
high) effort, not only on the largest model at its highest setting.

> [!IMPORTANT]
> **Your harness should be your own.** This repo is not only something to install and
> use. Everyone's work, conventions and budget differ, so everyone should keep their
> own harness. This is a small, checked place to start: fork it, cut what your model
> does not need, add your own conventions, and let the evals tell you which is which.
> See [How the evals work](evals/README.md).

## Install

### Claude Code

```text
/plugin install just-enough --marketplace yenchenchou/just-enough
```

On Claude Code older than 2.1.275, use two steps:

```text
/plugin marketplace add yenchenchou/just-enough
/plugin install just-enough@just-enough
```

If you also keep your own copies of these skills in `~/.claude/skills/`, remove them
after you install the plugin. Two copies with the same description compete for the trigger.

### Other tools (installs, not evaluated)

The skills are evaluated on Claude only. In the tools below they install, but nobody
has run them there yet (see the [roadmap](#roadmap)). Every tool reads the same
[`plugins/just-enough/skills/`](plugins/just-enough/skills/) folder.

#### Codex CLI

```text
codex plugin marketplace add yenchenchou/just-enough
codex plugin add just-enough@just-enough
```

Or add the marketplace, then pick the plugin in `/plugins`. Start a new session
after you install.

#### GitHub Copilot CLI

```text
copilot plugin marketplace add yenchenchou/just-enough
copilot plugin install just-enough@just-enough
```

#### Gemini CLI

```text
gemini extensions install https://github.com/yenchenchou/just-enough
```

#### Cursor

The plugin is not in the Cursor marketplace yet. Until it is, install it as a
local plugin, then reload the window:

```text
git clone https://github.com/yenchenchou/just-enough
cp -R just-enough/plugins/just-enough ~/.cursor/plugins/local/just-enough
```

On a Teams or Enterprise plan, an admin can also import this repo as a team
marketplace instead.

`brainstorm` and `build` should run only when you call them. Not every tool can
keep them that way:

| Tool        | How they stay call-only                               | Call a skill as           |
| ----------- | ----------------------------------------------------- | ------------------------- |
| Claude Code | `disable-model-invocation: true` in `SKILL.md`        | `/just-enough:brainstorm` |
| Cursor      | the same field                                        | `/brainstorm`             |
| Codex CLI   | `agents/openai.yaml` with `allow_implicit_invocation` | `$brainstorm`             |
| Gemini CLI  | not supported: the model may start them on its own    | ask for the skill by name |
| Copilot CLI | not confirmed: the model may start them on its own    | `/brainstorm`             |

## Quick start

One feature, from idea to code:

1. **New to the domain?** Run `/just-enough:unknown I'm new to payments, help me plan refunds`.
 It names the few unknowns that would change the plan and hands off.
2. **Shape the work.** Run `/just-enough:brainstorm refunds`. It interviews you,
 cuts the goal into slices, and writes only the docs that are still open, for
 example `docs/spec/YYYY-MM-DD-HHMM-refunds.md`. A small task gets no docs.
3. **Build it in a new session.** Run `/just-enough:build docs/spec/…-refunds.md`.
 The spec is the handoff, so the planning chat can be gone. If the session ends
 early, run the same command again: it resumes from the spec's `## Progress`.
4. **Next slice.** Go back to `brainstorm` for the next slice, again in a new session.

For a bug in working code, run `/just-enough:bug-fix <description>`.

## Skills

| Skill                                      | What it does                                                                                                                                                                                                                                                                                | When it runs                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [`brainstorm`](plugins/just-enough/skills/brainstorm/SKILL.md) | Interviews you, challenges the premise, right-sizes the goal into slices, decides which docs (PRD → design → spec) are worth writing, then writes them. No plan layer.                                                                                                                      | Only when you call it: `/just-enough:brainstorm <goal>`                                                                                      |
| [`build`](plugins/just-enough/skills/build/SKILL.md)           | Builds a spec in a fresh session. Derives units from the spec (one line each: name, files, dependencies, check), coordinates subagents in waves, has tests written first, runs a gate after each wave, triages failures, and keeps `## Progress` in the spec so a later session can resume. | Only when you call it: `/just-enough:build <spec path>`                                                                                      |
| [`bug-fix`](plugins/just-enough/skills/bug-fix/SKILL.md)       | Reproduces the bug on the real surface before any edit, and shows a regression test failing before the fix. `build` uses its rules for a bug that its tests miss.                                                                                                                           | When you call it, or on its own for "fix this bug", "X prints the wrong value", "this test fails", or a pasted error with a request to fix it |
| [`unknown`](plugins/just-enough/skills/unknown/SKILL.md)       | A blind-spot pass before you decide something in a domain new to you. Names the few terms and decisions you didn't know to ask about, shows what a good result looks like, offers contrasting directions, then hands off.                                                                   | When you call it, or on its own for "what am I missing about X?", "I'm new to X, help me plan Y", "blind spot pass"                           |

## How it works

```mermaid
flowchart LR
  U["unknown<br/>(optional)<br/>new domain? learn first"] -.-> B["brainstorm<br/>PRD / design / spec"]
  B -->|"spec path,<br/>new session"| BU["build<br/>waves, tests first"]
  B -->|small task| D["just done,<br/>no docs"]
  BU -->|next slice| B
  BU -.->|"uses its rules for<br/>a bug its tests miss"| BF["bug-fix<br/>reproduce, failing test"]
```

`bug-fix` also stands on its own: use it for any bug in working code.

Where to start:

- **You already know the domain.** Start with `brainstorm`.
- **You know very little about it.** Start with `unknown`, so you learn what to ask
before you plan. A good sign you need it: `brainstorm` asks you questions you don't
know how to answer.

Plan in one session, then build in a new one. The spec is the handoff.

### Design rule: a component must earn its place

A rule stays in the harness only if a model without it does the wrong thing. We check
this with a with/without eval for each case. The skills aim at two gaps that more
intelligence alone does not close:

1. **Your conventions.** These are file names (`YYYY-MM-DD-HHMM-topic.md`), one folder
 per doc layer, `Status` / `Based on` / `Supersedes` headers, a `## Slices` table,
 and specs with `## Invariants` and runnable acceptance criteria.
2. **The right amount of work.** No step-by-step plan for a large goal, no code for a
 fuzzy business question, and no docs for a one-line rename.

Generic advice like "think carefully", "fix root causes" or "prefer small changes" is
not in the skills. Current models already do these things, so the lines would cost
context and change nothing.

A mistake that keeps coming back gets no skill. Ask the agent to turn it into a check
the project runs, such as a lint rule or a test, and keep memory for what a check
cannot see.

## Results

Each skill is run on realistic tasks twice: **with** the plugin and **without** it (the
same model, no skill). Checks (graders) score each run. The score is the share of
checks passed, averaged over 3 runs per case. The full method is in
[How the evals work](evals/README.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/results-dark.svg">
  <img alt="Eval scores with and without the plugin. With the plugin: brainstorm 0.98 vs 0.62, build 0.98 vs 0.48 and 0.97 vs 0.54, bug-fix 0.96 to 1.00 vs 0.53 to 0.62. unknown is mixed: 0.60 vs 0.33 on one case, 0.87 vs 1.00 on the other." src=".github/readme/results-light.svg" width="820">
</picture>

Per-case scores, costs, and the table of results with notes are in
[experiments/README.md](experiments/README.md#results-by-skill).

## Fit and limits

### When something else may fit better

- You want the same plan, test and review flow on every task.
- You want a large library of named product frameworks, such as pricing, canvases or
market sizing.
- You want a harness that is measured in a tool other than Claude Code. The skills
install in Codex, Copilot CLI, Cursor and Gemini CLI (see
[Other tools](#other-tools-installs-not-evaluated)), but they are not evaluated
there yet. See the [roadmap](#roadmap).

### What it lacks

- **No step that keeps what you learned.** Nothing in the plugin saves your
preferences or decisions for later sessions. People store these in different
places (`CLAUDE.md`, Claude Code's memory, ADRs, a wiki), and a skill would have
to pick one. Today, Claude Code's own memory keeps your preferences, and the docs
that `brainstorm` and `build` write keep the decisions made while planning or
building a spec. A decision made in a quick chat, with no spec open, has no
place. It is lost unless you ask the agent to write it down. We have not tested
whether the model saves it without being asked.
- **No check that people want the product before you build it, and no step that
judges results after you ship.** [pm-skills](https://github.com/phuryn/pm-skills)
has frameworks for both.
- **Small samples.** Each skill is checked on 2 to 13 cases with 3 runs each (see
[Results](#results)). `unknown` has only two cases so far.
- **Tested on Claude models only.** No other tool has been verified. See the [roadmap](#roadmap).

### Not in the plugin but nice to have

Some habits are too small for a skill. Add them yourself if you want them. They
are not evaluated.

- **A check over a note.** When a mistake comes back, have it caught by a lint
rule, a type or a test, not by a line in `CLAUDE.md`. A check runs every time.
A note can be forgotten. To get this every time, add it to your `CLAUDE.md`:
  > When I say a mistake keeps happening, add a lint rule, type or test that
  > catches it, and show it failing on the mistake. Add a line here only when no
  > check fits.
- **Deny rules for commands that must never run.** Put them in
`.claude/settings.json` under `permissions.deny`, for example
`"Bash(git push --force:*)"`. Claude Code enforces them. Prompt text does not.
- **Plain writing in docs.** If you want specs, Progress notes and commit messages
that are easy to scan, or that readers in a second language can follow, ask for a
light version of Simplified Technical English
([ASD-STE100](https://www.asd-ste100.org/)). The plugin used to include this rule.
It was removed because no eval checked it, and when applied strictly it swapped
precise terms for vaguer words. To use it, add it to your `CLAUDE.md`:
  > Write docs and commit messages in the spirit of Simplified Technical English,
  > as a guide, not a strict rulebook. Prefer short sentences and the active voice.
  > Use one term for one concept. Keep technical terms, code names and my own words
  > as they are: never swap a precise term for a simpler word that means something
  > else. Use a longer sentence when it keeps a cause next to its effect.
- **Code that explains itself.** A docstring at the top of every file repeats what
clear names and structure already say, and it goes stale when the code changes.
An agent that reads only the docstring can trust a summary that is no longer true.
To use it, add it to your `CLAUDE.md`:
  > Do not add a docstring or header comment at the top of a code file unless it
  > says something the code cannot, such as why the file exists or a non-obvious
  > constraint. Make the code readable through names and structure instead. When
  > you need to know what code does, read the code, not only its docstring.

## Roadmap

Today the harness is built and evaluated on Claude only. One folder,
`plugins/just-enough/skills/`, stays the source. Each tool gets a small manifest
that points at that folder, so you can install the skills there now (see
[Other tools](#other-tools-installs-not-evaluated)). A manifest only means the
skills install. A tool counts as supported only after the skills have been run
and evaluated in it.

| Stage | Work                                                                 | What it lets us say |
| ----- | -------------------------------------------------------------------- | ------------------- |
| Now   | Evals on Claude Sonnet and Opus                                      | Measured on Claude  |
| Next  | Run each skill in Codex CLI                                          | Runs in Codex       |
| Then  | An outcome eval on an OpenAI model, graded by hidden tests           | Measured on OpenAI  |
| Then  | Run each skill in Gemini CLI, then an outcome eval on a Gemini model | Measured on Gemini  |
| Later | Other tools and providers, as users ask                              | Nothing yet         |

## Credits and inspiration

This harness builds on ideas from other harnesses and engineers, many of which are
great at what they do.

### Ideas from recent talks

Three recent [AI Engineer](https://ai.engineer) talks make the same argument from the
inside: the harness should shrink as models improve, and what is left should be
checked, not hoped for. The first two are by Anthropic staff.

<details>
<summary>Talks table</summary>

| Talk                                                                                                                                                                                                                                     | Idea                                                                                                                                                                     | Where it is in this repo                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [**Rethinking Claude Code Best Practices**](https://ai.engineer/talks/vlfCjWuv4es-rethinking-claude-code-best-practices): Lydia Hallie, Anthropic, Claude Code team (AI Engineer CODE 2026)                                              | CLAUDE.md should hold only what Claude cannot see from your code. Prune emphatic instructions written for older models.                                                  | The [design rule](#design-rule-a-component-must-earn-its-place), applied to skills: a line stays only if the eval shows the model needs it.                                                       |
|                                                                                                                                                                                                                                          | Turn "done" into a pass/fail check, and ask for real outputs.                                                                                                            | The spec's `## Acceptance criteria` and `## Invariants`. "Inconclusive" counts as a fail (`build`, section 5).                                                                                    |
|                                                                                                                                                                                                                                          | Enforce what must never happen with deny rules, the sandbox, hooks and lint rules, not with prompt text.                                                                 | The skills have no "never do X" lines for this reason.                                                                                                                                            |
| [**How to Build Agents That Run for Hours (Without Losing the Plot)**](https://ai.engineer/talks/mR-WAvEPRwE-build-agents-that-run-hours-without-losing): Ash Prabaker and Andrew Wilson, Anthropic Applied AI (AI Engineer Europe 2026) | Keep the builder and the evaluator apart. A critic is easier to tune than a self-critical builder.                                                                       | `build`, section 6: a fresh agent reviews the result against the spec, not the diff. The evals use separate LLM judges.                                                                           |
|                                                                                                                                                                                                                                          | Remove scaffolding when the current model no longer needs it. Read the full traces to decide what stays.                                                                 | The experiment method: read the transcript before changing a rule ([lesson 2](experiments/README.md#what-we-learned)), and rerun the suite on each new model.                                     |
|                                                                                                                                                                                                                                          | Durable state in a JSON feature list, structured handoff, a hook that stops for a human.                                                                                 | **Not yet.**                                                                                                                                                                                      |
| [**Your SKILL.md is 70% of Things the Model Already Knows**](https://ai.engineer/code/2026/talks/online-skills-knowledge): Nikolay Petrov (AI Engineer CODE 2026; no affiliation listed)                                                 | Split a skill into atomic facts. Ask each with and without the skill. Correct in both arms means the model already knows it. Correct only without means the skill hurts. | **Not used.** Rules are cut by task evals instead: a rule goes when the baseline passes its graders in every run (see [iteration 9](experiments/README.md#iteration-9-bug-fix-cut-to-two-rules)). |

</details>

These talks are a check on the design, not its origin. The rules came from the
harnesses below and from our own eval failures.

### What we referenced, and what we kept

This harness is a selection from the sources below, with thanks to their authors. The
"Not carried over" column is about fit with this repo's use cases, not about the
quality of the source.

<details open>
<summary>Sources table</summary>

| Source                                                                                                                                                          | Kept                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Not carried over, and why                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [**obra/superpowers**](https://github.com/obra/superpowers): `brainstorming`, `writing-plans`                                                                   | Ask before you build. Propose an approach with its trade-offs. Write a dated design doc. Get approval before you build.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | **The code-first workflow.** TDD, worktrees and verification runs suit code. This repo also serves requests whose result is a set of documents. **The plan layer.** Here the spec is the handoff, and a file-by-file plan would repeat the implementation. **One question per turn.** We ask related questions in groups of at most 5, which is faster.           |
| [**mattpocock/skills**](https://github.com/mattpocock/skills): `grill-me`                                                                                       | Interview relentlessly. Walk the decision tree with upstream decisions first. Give a recommended answer with each question. Look questions up in the code instead of asking.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Nothing. It is the core of step 2. We added limits on top: at most 1 question for small tasks, and no interview when the direction is already agreed.                                                                                                                                                                                                             |
| [**anthropics/knowledge-work-plugins**](https://github.com/anthropics/knowledge-work-plugins): product-management `/brainstorm`                                 | Challenge the premise ("right problem, or a symptom?"). The PRD layer for "why, and for whom?".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | The open-ended diverge and provoke phases. The skill here aims to converge on one recommendation.                                                                                                                                                                                                                                                                 |
| [**phuryn/pm-skills**](https://github.com/phuryn/pm-skills): `pm-product-discovery`                                                                             | The habit of naming the riskiest assumption first, which became "the first slice is the riskiest unknown or the highest value".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | The full PM toolkit (pricing, canvases, market sizing, assumption matrices). Install that marketplace when you need those frameworks. They are a separate job.                                                                                                                                                                                                    |
| [**cursor/plugins pstack**](https://github.com/cursor/plugins/tree/b7b93c36be9bcc36a74db438e0fd385d660bc559/pstack) (`poteto-mode` and playbooks, at `b7b93c3`) | "I don't believe in planning. The best spec is code." This is where the no-plan-layer rule comes from. The line is in the pstack README, section "why are there no planning skills?". Poteto explains it in [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506) (X, 2026-09-09): she does plan, but through prototype code, because "abstract plans only give you the illusion of progress" and plan modes "tend to over-specify implementation details". Small slices, each one shippable and checkable. Restate the goal and the smallest change that meets it. Answer a question with a throwaway prototype when that is cheaper than asking. Verify on the real result, treat "inconclusive" as a fail, and let a fresh agent review against the spec. "Multi-phase plan" stops and waits for an explicit go. | **The `poteto-mode` router.** See below. **The 24 `principle-*` skills.** This repo keeps only rules that change results in its own cases. **Model routing per role, and principle citations in every reply.** Here the harness and the user choose models, and replies stay short. **Cursor-only parts:** `poteto-agent`, `/deslop`, `control-ui`, cloud agents. |
| [**Anthropic skill-creator**](https://github.com/anthropics/skills) and `claude plugin eval`                                                                    | The method: realistic test prompts, a no-skill baseline, LLM graders with 3 judge votes, and iterating from the failures. The case format in `evals/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                 |

</details>

Doc-layer ideas such as PRD, design doc, spec, RFC as a status and ADR are common
practice, not from one source. The spec's optional formal model uses TLA+.

<details>
<summary>Why this repo has no router</summary>

`poteto-mode` reads each request, picks one of 22 playbooks, and calls other skills
as the steps need them. We did not copy it, for these reasons:

- **Claude Code already routes.** Every skill's description is in context, and the
model picks the one that matches.
- **It adds context to every task.** A router loads before every hand-off, and this
repo wants small tasks to stay small.
- **Playbooks with a real stop condition are worth keeping, as separate skills.**
Examples are bug fix (reproduce first) and autonomous run (a checkable exit
predicate). Give each its own description, so the harness routes to it directly.

</details>

## License

[MIT](LICENSE)
