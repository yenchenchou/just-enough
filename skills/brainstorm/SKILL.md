---
name: brainstorm
description: Use when the user wants to brainstorm, plan, design, organize, or build anything new — documents, knowledge structure, a project, a decision, a PRD/RFC/ADR/design doc/spec, or code. Interview relentlessly, challenge the premise, right-size the scope into slices, decide which docs (PRD → design → spec) are worth writing, then produce it. Use it even when the user just says "help me think through X", "grill me", "brainstorm X", "let's plan X", "just write the spec for X", "write the docs we need", or "write the next slice of docs/design/…".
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
  that is hard to answer well. Put every question in the group, upstream ones first,
  even when only the user knows the answer. Ask nothing before or after the group.
- **Check for conflict with past docs.** Skim the doc folders in step 5 for the same
  topic. If an older doc disagrees with where this is going, say so in a question
  ("The 2026-10-02 design says X; this would say Y. Which wins?").

**Match how much you ask to the request.**

- **Small and clear** (a rename, a one-file fix, one obvious approach): look it up,
  state your defaults, and ask at most one question whose answer would change the
  result. Often ask none.
- **Direction already agreed, docs requested:** ask every open decision up front,
  before you write. Put them in one numbered group, at most 5, most consequential
  first. Phrase each one as your recommended answer and end it with "Keep?" ("1. Digest
  goes out Monday 09:00 local. Keep?"), never as an open question ("How many users?").
  People forget details when they say "go". Explicit questions make them remember.
  Write the docs when the user answers. If no decision is open, write them now.
- **The user says not to wait** ("I'm busy, just write it"): write the docs now. Write
  your recommended answer for each open decision into the doc as a plain decision.
  End your reply with those decisions as the numbered "Keep?" group above, and check
  each one says what the doc says. When the user answers, update the doc.
- Either way, keep questions out of the doc: no list of them, and no marker or note
  that a decision waits for confirmation.
- **The request is too thin:** it names a topic but almost nothing about it, not the
  goal, not who it's for, not what done looks like, so your first group would be all
  upstream questions. Coach the user before you ask. Tell them, in a few bullets, what
  to put in a request like this next time (e.g. "say who reads it", "say what done
  looks like", "name the constraints"). Then ask the first group. Judge thinness by
  what the request leaves out, not by how many questions the task needs: a big task
  can need many questions from a good request.

## 3. Check the size

**Too small.** A clear, local change needs no docs. Say so and do it (see step 5).

**Too large.** The goal is too large when it needs more than one independently
shippable result, or when one spec would not fit in a single build session. Then:

A **slice** is a thin piece of the goal that ships and can be checked on its own (other
teams call it a phase or milestone). In the docs, define it this way the first time
you use the word.

1. Say so. Propose a **first slice**: the riskiest unknown, or the highest value, that
   ships and can be checked on its own.
2. Settle the **shared decisions** (interfaces, schema, names, data shapes) before you
   split, in one design doc. Pieces that each decide a shared thing drift apart and
   break at integration. If the slices share no decisions (e.g. three unrelated
   reports), skip the design doc and put the `## Slices` table in the PRD. Do not
   add a shared part (a table, a helper) that ties them together.
3. **Pause after the design.** Write the design doc, then stop and ask the user to
   agree the shared decisions. A wrong shared decision gets into every slice. Then
   write the first slice's spec in the same session, while the decisions are fresh.
   Skip the pause when the user says not to wait (see step 2). If others must review the design (`Status: RFC — open for review`),
   end the session after the design. Write the first spec after the review.
4. Write the spec **only for the current slice**. Specs for later slices go stale,
   because building the first slice teaches you things. Write each one just in time,
   in a new session (see step 8).
5. List all slices in a `## Slices` table in the parent doc (PRD or design):

   ```markdown
   ## Slices
   | # | Slice | Depends on | Status | Spec |
   |---|---|---|---|---|
   | 1 | Session auth | — | active | docs/spec/2026-11-27-1430-auth-session.md |
   | 2 | SSO | 1 | later | — |
   ```

   Status is `active`, `later`, `done`, or `dropped`.
6. **Two unrelated problems are two projects.** Ask which comes first. Do not write two
   PRDs at once.

## 4. Research with subagents when it pays

- Clearly useful and cheap (1–3 focused agents) → just do it, and say so.

## 5. Decide which docs to write

Docs come in three layers. Each answers one question. Write only the layers whose
question is still open. Stop once whoever does the work has no decision left.

- **Why and for whom** (default: PRD): only when the problem or audience is unclear,
  or stakeholders must agree.
- **How, and what is shared** (default: design doc): only when there are real
  options, or slices share decisions. It holds the `## Slices` table.
- **What exactly to build** (spec): when someone else, a cheaper model, or a later
  session must build it. Always use the spec headings below; `build` reads them.

If the user or the repo already uses other doc types (one-pager, RFC, ADR, PR/FAQ,
tech spec), use their names and templates. Map each one to the layer whose question
it answers. Keep the header, `## Progress`, and the Slices table in whatever doc
fills that layer.

A clear bug fix gets no docs: say so and do the work. A solo feature gets a spec. A
new product area gets all three layers, then one spec per slice, just in time.

**No plan doc, and no task list in the spec.** A capable model builds better from a
good spec. Slice order goes in the Slices table, checks go in acceptance criteria, and
where work stopped goes in `## Progress`. The `build` skill splits the spec into units
itself.

### Spec contents

Use these headings exactly; `build` reads them.

- **Goal and non-goals** (a few lines). Take them from the parent doc if there is one.
- **`## Functional requirements`** (always). Include error states and the fallback.
- **`## Non-functional requirements and constraints`** (when there are any). Include
  what the builder must never touch or add, and any order the code does not show
  (e.g. "the migration ships before the endpoint"). Turn each measurable limit into
  an AC.
- **`## Invariants`** (always). Each becomes a test or an assertion.
- **`## Acceptance criteria`** (always): runnable checks against the real result. They
  are written as tests before the implementation, by a different agent when possible.
- **Formal model** (only for concurrency, retries, ordering, or several writers on one
  thing): TLA+, with its invariants turned into property-based tests or assertions.

**The spec must stand alone.** It is usually built in a new session that never saw this
conversation. A fresh agent with only the repo and the spec must have no decision left.
Write every decision from the conversation into the spec. Never write "as discussed" or
"the approach above".

### Where to save

- Under the project's `docs/` folder, one subfolder per layer. Default: `docs/prd/`,
  `docs/design/`, `docs/spec/`, `docs/adr/`.
- If the user, CLAUDE.md, or the existing docs already set a layout (e.g. `docs/specs/`,
  `docs/rfc/`, or a folder outside `docs/`), follow it.
- If there is no `docs/` folder and no stated place, recommend `docs/<layer>/` in your
  question group. When you write without an interview, create it and say so.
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
- The cheapest → narrow, mechanical steps (rename, reformat, simple lookups).

Never recommend a model above this session's unless the user asks. The user decides.

When you wrote a spec, tell the user to build it in a fresh session with the `build`
skill and the spec path.

## 7. Wait for agreement, then produce it

Skip the wait only when the user says not to wait (see step 2). Then produce the docs
and ask the open decisions in your reply.

## 8. Verify in the deliverable's own terms

- Documents or structure → walk the user through it. Check links, names, the
  `Based on` / `Supersedes` paths, and the Slices table.
- Code → run the acceptance tests and the invariant tests against the real result.
- After a slice is done, update its row in the Slices table and the parent doc's
  Progress. Tell the user to start the next slice in a new session, e.g. "brainstorm
  the next slice of docs/design/<file>.md".

### Starting the next slice

When the user asks for the next slice of a parent doc (PRD or design):

1. Read the parent doc and its `## Slices` table.
2. Pick the first `later` row whose dependencies are all `done`. If none is ready, say
   which rows block it.
3. Read the Progress of the done slices' specs for what the build taught.
4. If a lesson breaks a shared decision, update the parent doc first and note the
   change in its Progress. Ask the user when the change is large.
5. Interview only for what this slice still leaves open (step 2), then write its spec.
   Set its row to `active` and fill in the Spec path.
