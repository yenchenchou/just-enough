---
name: build
description: Use when the user wants a spec built or a build continued — "build docs/spec/…", "implement this spec", "continue the build", or /build <spec path>. Derives Units from the spec, coordinates subagents in waves, writes tests first, gates every wave, triages failures, and keeps Progress in the spec so a new session can resume.
---

# Build

You are the coordinator. Subagents write the tests and the code. You plan the waves, run
the checks yourself, and keep the spec current. You never edit implementation code or
tests yourself. The spec and git are the only state that survives this session, so
write state back after every gate, pass or fail.

## 1. Start

1. Read the spec once. Read it again only after a context reset. With no spec path,
   use the newest spec in the project's spec folder (default `docs/spec/`) whose
   Status is `active` or `draft`, and say
   which one. Find the test command (`package.json`, `Makefile`, `pyproject.toml`, or
   the spec) and run `git status`. If you are on the default branch, create
   `build/<spec-topic>` first.
2. If the spec has no `## Units`, derive them from it and write them into the spec in
   this shape:
   `- [ ] U1 <name>. Touches: <paths>. Depends on: <ids or —>. Check: <AC/I ids or a command>.`
3. **Resume.** A checked unit is done: run its check once, do not rebuild it. The
   Progress `Units:` line holds blocked units and retries used.
4. Run the full suite once as the baseline. Report the tests that already failed. Do
   not fix them.
5. A decision the spec leaves open, one a fresh agent would have to guess, goes under
   Open questions with your recommended answer. Continue if the answer is reversible.
   Otherwise stop and ask.

## 2. Tests first

- Spawn a fresh **test-writer** with the spec path and the test command. It writes tests
  for every acceptance criterion and invariant that has none yet, and puts the AC or I id
  in each test's name. It reads existing code for interfaces only. It creates or edits
  files in the test folders only: no stubs, no implementation code.
- Run the new tests yourself, along with any pre-written tests. A test for a unit that is
  not built yet must fail for the expected reason: an assertion or a missing module, not
  an error in the test. If it passes, it is fake. A test for a unit that is already
  built must pass.
- Send a fake or broken test back to the test-writer once. If it is still wrong, mark
  its unit `blocked` in Progress. A unit does not start until its tests were seen
  failing.
- Read pre-written tests against the spec before any code. A test that contradicts the
  spec goes to triage now.
- Commit the tests alone: `test: <topic> acceptance tests`.

## 3. Waves

- A unit is ready when every unit it depends on is checked. A condition that is not a
  unit, such as "the user's go", means you ask before starting it.
- A wave is up to 4 ready units whose Touches do not overlap. Ready units that overlap
  mean the spec is missing a dependency. Run them one after the other, add the
  dependency to the spec, and note it.
- Spawn one **implementer** per unit, all in one message, so they run in parallel. Each
  brief has the spec path, the unit id, its Touches, its checks and its test files. It
  never edits a test file or anything outside Touches. If it must, it stops and reports.
- Pass a model only when the user named one.

## 4. Gate after each wave

A subagent's report is not evidence. You run the checks.

1. `git status --porcelain -uall` and `git diff`: every changed or new path is inside
   the Touches of a unit in this wave, and no test file changed. The spec file is
   exempt, because you edit it.
2. Each unit's check passes.
3. Every test that passed before the wave still passes.
4. A unit passes the gate only when all three steps hold for it. Tick the boxes of the
   units that passed and update Progress. Stage only their Touches and the spec
   (`git add -- <their Touches> <spec>`), never `git add -A`, and commit:
   `build(<ids>): <summary>`.
5. Every other unit goes to section 5 (When something fails). Before you start the fix,
   write its state in Progress on the `Units:` line, e.g.
   `- Units: U2 retry 1 of 2: <reason>; U3 blocked (2 retries): <reason>`.

## 5. When something fails

| Failure | Who fixes it | Rule |
|---|---|---|
| Code bug: the unit's check fails | The same implementer, continued with the exact failing output | At most 2 retries. Then mark the unit `blocked (2 retries): <reason>` on the Progress `Units:` line, build the units that do not depend on it, and report. |
| The test contradicts the spec | A fresh test-writer, given the spec section and the test | The spec wins. The test-writer fixes the test in its own commit, `test: fix <id> to match spec §<section>`. An implementer never edits a test. Then run the gate again for that unit. |
| The spec is wrong, ambiguous or contradicts itself | The user | Stop the units that depend on it. Write the question with a recommended answer under Open questions, and ask. |
| Integration: unit checks pass, an older test fails | You find the cause, the implementer fixes it | Find the unit whose removal fixes the older test, without discarding work. That unit has a code bug. |
| An implementer went outside Touches | You revert those paths | If the change was needed, fix Touches in the spec and note it. |
| A bug the tests miss: a real-surface check fails while the tests pass, the reviewer finds a bug, or an older test fails and the cause is not clear | You reproduce it, a test-writer writes the regression test, an implementer fixes it | Follow the `bug-fix` skill's rules with build's roles. You run the failing command on the real surface and write it and its output in Progress. A fresh test-writer writes a regression test; you run it and see it fail; commit it alone (`test: reproduce <bug>`). The implementer then fixes it, and the gate runs again. |

An inconclusive check is a fail: it did not run, ran against the wrong thing, or its
output does not show pass or fail. Tick a unit only after you ran its check.

## 6. Finish

Finish only when every unit is checked. With a blocked unit, skip to the reply and leave
the Status as it is.

1. Run the full suite and every acceptance criterion, including the ones on the real
   surface (the CLI, the endpoint, the page).
2. **Break the code once per invariant.** Spawn one fresh subagent that did not write
   the code. It takes the invariants one at a time: make one small change that breaks
   the invariant (delete a guard, change a limit, return a wrong value), run the tests,
   and restore the code with `git checkout -- <file>`, deleting any file the break
   created. At least one test must fail each time. Run `git status` yourself afterward:
   the tree must be clean. If no test failed for an invariant, the test-writer adds the
   missing test, you commit it (`test: cover <I id>`), and this check runs again on that
   invariant.
3. Spawn a fresh read-only reviewer (in Claude Code, `subagent_type: "Explore"`) with
   the spec path and the commit range. It checks the result against the spec, not the
   diff: is every acceptance criterion and invariant built and tested? Its findings go
   through section 5 (When something fails) before you go on.
4. Set the spec's Status to `done`, update Progress, and update the parent doc's Slices
   row.
5. Reply: the units done, the blocked units and why, the tests fixed to match the spec,
   the tests that already failed at the baseline, the open questions, the commits, and
   the exact output of the final test run.
