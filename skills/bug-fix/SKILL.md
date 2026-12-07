---
name: bug-fix
description: Use when the user reports a bug and wants it fixed — /bug-fix <description>, "fix this bug", "X prints the wrong value", "this test fails", or a pasted error with a request to fix it. Reproduces the bug before any edit, and shows a regression test failing before the fix. Not for feature requests; build uses its rules for a bug that build's tests miss.
---

# Bug fix

## R1. Reproduce before any edit

Run the bug on the real surface the report names: the CLI, endpoint or page. Write the
exact command and its output in your reply. Do this before you edit any file. If the bug
does not reproduce, stop. Say what you tried, and edit nothing.

## R2. See the regression test fail

Write a test that fails for the bug's reason. Run it and show it failing before you
edit the code under test.
