---
name: bug-fix
description: Use when the user reports a bug and wants it fixed — /bug-fix <description>, "fix this bug", "X prints the wrong value", "this test fails", or a pasted error with a request to fix it. Reproduces first, fixes at the origin, commits a failing regression test before the fix, and contains causes outside the project. Not for feature requests, and not for a unit that fails inside a build run (build's triage owns that).
---

# Bug fix

Fix the cause, not the symptom. Prove the bug before the fix and after it.

## R1. Reproduce before any edit

Run the bug on the real surface the report names: the CLI, endpoint or page. Write the
exact command and its output in your reply. Do this before you edit any file. If the bug
does not reproduce, stop. Say what you tried, and edit nothing.

## R2. Fix at the origin

Trace the wrong value back to where state first goes wrong. Fix it there, not where the
symptom shows.

## R3. Smallest fix

Make the smallest fix the evidence justifies. Add no defensive extras in other files. No
extra filtering, `try`/`catch` or default values downstream of the origin.

## R4. Regression test first

Write a test that fails for the bug's reason. Run it and see it fail. Commit the test
alone, before the fix: `test: reproduce <bug>`. Then commit the fix: `fix: <summary>`.

## R5. Verify on the same surface

Run the same command as in R1. Show the new output in your reply.

## R6. Contain what you do not own

The cause may be outside the project's control: a vendored or third-party dependency, an
external service, the OS. Do not edit it. Guard at the boundary where the value enters
our code. Label the guard `contained, not fixed` in a code comment. Use the same label
in your reply. Name the upstream cause: the package, the file, and what it does wrong.
