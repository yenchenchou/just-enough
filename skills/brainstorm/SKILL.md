---
name: brainstorm
description: Use when the user wants to brainstorm, plan, design, organize, or build anything new — documents, knowledge structure, a project, a decision, a PRD/RFC/ADR/design doc/spec, or code. Interview relentlessly, challenge the premise, right-size the scope into slices, decide which docs (PRD → design → spec) are worth writing, then produce it. Use it even when the user just says "help me think through X", "grill me", "brainstorm X", or "let's plan X".
---

# Brainstorm

Agree on the shape before producing anything. Building the wrong thing well wastes more
time than a few sharp questions.

## 1. Name the real deliverable

Restate the goal in one line, in your own words. A wrong restatement is cheap to correct
now and expensive to find later.

Name the doc layer you expect, even if you are not sure yet ("probably a short PRD, then
a spec"), so the user can redirect early.

## 2. Interview relentlessly

Interview the user until no decision in the shape is left open.

- **Walk the decision tree.** Settle the upstream decisions first (goal, audience, scope).
  The downstream ones depend on them, so asking those early wastes questions.
- **Look things up instead of asking.** If the code, the files, or earlier docs can answer
  a question, read them.
- **Give your recommended answer with each question.** Then the user can just confirm it,
  and your view shows. When only the user knows the answer (their time, budget, what
  their readers asked for), give the assumption you will use if they skip it ("I'll
  assume ~2 h/week"). Every question then has an answer the user can accept.
- **Group related questions. Ask at most 5 per group, one group per turn.** More than
  that is hard to answer well.
- **Check for conflict with past docs.** Skim the doc folders in step 5 for the same
  topic. If an older doc disagrees with where this is going, say so in a question
  ("The 2026-10-02 design says X; this would say Y. Which wins?").

**Clear, small tasks get at most 1 question.** A rename, a one-file fix, or a task with
one obvious approach: look it up, state your defaults, and ask at most one question
whose answer would change the result. Often ask none.

**"Direction agreed, write the docs" means write them.** If the user says the decisions
are made and asks for the docs, do not stop to interview. Write the docs now. Put each
open question in the doc's `Open questions` with your recommended answer, mark it
`(assumed)`, and list those assumptions in your reply so the user can correct them.
Stop to ask only when an answer would change which docs or slices you write.

**Too many questions means the request was too thin.** If you see you need more than
about 10 questions in total, stop and coach the user first. Tell them, in a few
bullets, what to put in a request like this next time (e.g. "say who reads it", "say
what done looks like", "name the constraints").

## 3. Check the size

**Too small.** A clear, local change needs no docs. Say so and do it (see step 5).

**Too large.** The goal is too large when it needs more than one independently
shippable result, or when one spec would not fit in a single build session. Then:

1. Say so. Propose a **first slice**: the riskiest unknown, or the highest value, that
   ships and can be checked on its own.
2. Settle the **shared decisions** (interfaces, schema, names, data shapes) before you
   split, in one design doc. Pieces that each decide a shared thing drift apart and
   break at integration.
3. Write the spec **only for the current slice**. Specs for later slices go stale,
   because building the first slice teaches you things. Write each one just in time.
4. List all slices in a `## Slices` table in the parent doc (PRD or design):

   ```markdown
   ## Slices
   | # | Slice | Depends on | Status | Spec |
   |---|---|---|---|---|
   | 1 | Session auth | — | active | docs/spec/2026-11-27-1430-auth-session.md |
   | 2 | SSO | 1 | later | — |
   ```

   Status is `active`, `later`, `done`, or `dropped`.
5. **Two unrelated problems are two projects.** Ask which comes first. Do not write two
   PRDs at once.

## 4. Research with subagents when it pays

- Clearly useful and cheap (1–3 focused agents) → just do it, and say so.

## 5. Decide which docs to write

Write only the layers whose question is still open. Stop once whoever does the work has
no decision left.

- **PRD:** why, and for whom. Write it when the problem or audience is unclear, or
  stakeholders must agree.
- **Design doc:** what shape. Write it when there are real options, or slices share
  decisions. It holds the shared decisions and the `## Slices` table.
- **Spec:** exactly what behavior. Write it when someone else, a cheaper model, or a
  later session must build it without guessing.
- A clear bug fix gets no docs: say so and do the work. A solo feature gets a spec. A
  new product area gets PRD, design, then one spec per slice, just in time.
- An RFC is a design doc marked `Status: RFC — open for review`. An ADR records one
  decision: context, options, decision, consequences.

**No plan layer.** Do not write step-by-step plans that list files and code changes. A
capable model builds better from a good spec. Slice order goes in the Slices table,
checks go in acceptance criteria, and where work stopped goes in `## Progress`.

### Spec contents

- **Goal and non-goals** (a few lines): what this slice is for and what it leaves out,
  so the builder can settle small calls. Take them from the parent doc if there is one.
  Success criteria go in `## Acceptance criteria`, not here.
- **Behavior:** interfaces, data and schema, edge cases.
- **`## Invariants`** (always): rules that must hold at all times, e.g. "a published
  signal always has a verdict". Each one becomes a test or an assertion.
- **`## Acceptance criteria`** (always): runnable checks against the real result, not
  "it compiles". They are written as tests before the implementation, by a different
  agent when possible.
- **Formal model** (only for concurrency, retries, ordering, or several writers on one
  thing): a TLA+ model of that part, with its invariants turned into property-based tests
  or runtime assertions. Skip it for CRUD and UI work.
- **`## Units`** (when subagents, a cheaper model, or an unattended run will build it):
  an ordered list of small units, each with what it touches, what it depends on (unit
  ids, or `—`), and its check (AC or I ids, or a command).

  ```markdown
  ## Units
  - [ ] U1 Session schema and types. Touches: `src/auth/types.ts`. Depends on: —. Check: AC-1.
  - [ ] U2 Login endpoint. Touches: `src/auth/login.ts`. Depends on: U1. Check: AC-2, AC-3.
  - [ ] U3 Logout endpoint. Touches: `src/auth/logout.ts`. Depends on: U1. Check: AC-4.
  ```

  Units that touch the same files must depend on each other, so units with no shared
  files can run in parallel.

**The spec must stand alone.** It is usually built in a new session that never saw this
conversation. A fresh agent with only the repo and the spec must have no decision left.
Write every decision from the conversation into the spec. Never write "as discussed" or
"the approach above".

### Where to save

- `docs/prd/`, `docs/design/`, `docs/spec/`, `docs/adr/` in the current project.
- File name: `YYYY-MM-DD-HHMM-<topic>.md` (24-hour local time, kebab-case topic), e.g.
  `docs/spec/2026-11-26-1430-auth-session.md`.
- Header of every doc:

  ```markdown
  # <Title>

  Status: draft | active | done | superseded by <path>
  Based on: <path of the parent doc, or "none">
  Supersedes: <path, if any>

  ## Progress
  - Done: …
  - Next: …
  - Open questions: …
  ```

  Keep `## Progress` current as the work moves.
- When a new doc conflicts with an old one: if it is the same work and still active,
  update the old doc and note the change in Progress. If the direction changed, write a
  new doc with `Supersedes: <old path>` and a line on what changed, and set the old doc's
  status to `superseded by <new path>`. Leave the rest of the old doc alone. Never let a
  new doc silently contradict an old one.

## 6. Recommend a model size

Recommend a size relative to the model running this session, with a one-line reason:

- Same as this session → work that still needs judgment or design decisions.
- One step cheaper → building from a clear spec; most implementation and exploration
  subagents.
- The cheapest → narrow, mechanical steps (rename, reformat, simple lookups). Needs
  `## Units`.

Never recommend a model above this session's unless the user asks. The user decides.

When the spec has `## Units`, tell the user to build it in a fresh session with the
`build` skill and the spec path.

## 7. Wait for agreement, then produce it

Skip the wait when the user already agreed the direction and asked for the docs (see
step 2). Then produce the docs with assumptions marked.

## 8. Verify in the deliverable's own terms

- Documents or structure → walk the user through it. Check links, names, the
  `Based on` / `Supersedes` paths, and the Slices table.
- Code → run the acceptance tests and the invariant tests against the real result.
- After a slice is done, update its row in the Slices table and the parent doc's
  Progress. Then write the next slice's spec.
