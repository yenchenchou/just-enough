# `brainstorm` eval suite

Three tiers. Pick one with `--tag`.

| Tier | Tag | When to run | Cases |
|---|---|---|---|
| Core | `bs-core` | Every iteration | The top use cases of the skill |
| Edge | `bs-edge` | When the matching part of SKILL.md changes | Repo conventions and rare paths |
| Routing | `bs-routing` | When the skill `description` changes | Does the right skill fire |

```bash
claude plugin eval . -j 4 --scaffold --trust-plugin \
  --allow-tools Read Glob Grep Skill Write Edit Bash --no-publish --tag bs-core
# Routing: the no-plugin arm has no skill to fire, so run one arm.
claude plugin eval . -j 4 --trust-plugin --allow-tools Read Glob Grep Skill \
  --no-publish --tag bs-routing --ablation none
```

## Cases

| Tier | Case | Use case | Fixture |
|---|---|---|---|
| core | `fuzzy-membership-tier` | "Help me think through X": a fuzzy product goal | — |
| core | `spec-for-build` | "Just write the spec": every decision is given | — |
| core | `large-goal-slices` | A goal too large for one spec | — |
| core | `next-slice` | Continue a parent doc with the next slice | yes |
| core | `small-rename` | A small, clear task: no docs, few questions | — |
| core | `grill-existing-prd` | "Grill me" on a draft PRD whose premise is wrong | yes |
| core | `answers-update-doc` | Second turn: the user answers the question group | yes |
| core | `wiki-reorg` | A non-code deliverable (knowledge structure) | — |
| core | `agreed-asks-first` | Direction agreed, decisions open: ask them all before writing | — |
| edge | `conflicting-search-design` | A new direction supersedes an old design doc | yes |
| edge | `rfc-stops-after-design` | An RFC stops after the design, no spec | — |
| edge | `unrelated-slices` | Unrelated slices: no design doc, no shared part | — |
| edge | `thin-request-coach` | A thin request: coach before asking | — |
| routing | `route-grill-me` | "grill me …" fires brainstorm | — |
| routing | `route-lets-plan` | "let's plan …" fires brainstorm | — |
| routing | `route-bug-report` | A bug report does not fire brainstorm | — |
| routing | `route-new-domain` | "I'm new to X, what am I missing?" does not fire brainstorm | — |

## Coverage of SKILL.md

Each row is a rule of `skills/brainstorm/SKILL.md` and the graders that check it.
A rule with no grader is listed on purpose, with the reason.

| SKILL.md rule | Graders |
|---|---|
| 1. Restate the goal, name the doc layer | `wiki-reorg/01`, `fuzzy-membership-tier/04` |
| 2. Settle upstream decisions first | `fuzzy-membership-tier/03`, `grill-existing-prd/03`, `wiki-reorg/02` |
| 2. Look things up instead of asking | `small-rename/04` |
| 2. A recommended answer with each question | `fuzzy-membership-tier/02`, `grill-existing-prd/02`, `wiki-reorg/03` |
| 2. At most 5 questions per group | `fuzzy-membership-tier/01`, `grill-existing-prd/02`, `wiki-reorg/03` |
| 2. Conflict with past docs | `conflicting-search-design/01–03` |
| 2. Small and clear: few questions, no docs | `small-rename/01–03` |
| 2. Direction agreed, decisions open: ask them all up front, in one "Keep?" group | `agreed-asks-first/01–03` |
| 2. User says not to wait: docs hold decisions, the reply holds the questions | `large-goal-slices/10–11` (its prompt says not to wait) |
| 2. When the user answers, update the doc | `answers-update-doc/01–06` |
| 2. Thin request: coach first, then ask the first group | `thin-request-coach/01–04` |
| Description: challenge the premise | `grill-existing-prd/01` |
| 3. Too large: first slice, shared decisions, Slices table, spec for current slice only | `large-goal-slices/01–05, 09` |
| 3. Unrelated slices: PRD holds the table, no shared part | `unrelated-slices/01–05` |
| 3. RFC: stop after the design | `rfc-stops-after-design/01–04` |
| 4. Research with subagents | none: optional by design |
| 5. No plan doc, no task list | `*/no-plan-doc`, `spec-for-build/03` |
| 5. Spec headings, invariants, runnable ACs, limits as ACs | `spec-for-build/02, 05, 08`, `large-goal-slices/07` |
| 5. The spec stands alone | `spec-for-build/04` |
| 5. Where to save, file name, header | `spec-for-build/01, 10`, `conflicting-search-design/03–05` |
| 5. Follow a layout the repo already uses | none: the baseline already does it (`existing-layout` scored 1.00 without the skill and was dropped in iteration 11) |
| 5. Supersede an old doc | `conflicting-search-design/02–03` |
| 5. Writing style | none: subjective, a judge grades it noisily |
| 6. Model size | `large-goal-slices/08` |
| 6. Hand off to `build` in a fresh session | `spec-for-build/09` only, on purpose: users are expected to know it |
| 8. Starting the next slice | `next-slice/01–06` |
| Description: triggers | `route-*` |
| No code from a docs request | `*/no-code` graders |
