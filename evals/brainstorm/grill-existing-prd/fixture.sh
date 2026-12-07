#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs/prd
cat > docs/prd/2026-11-15-1000-annual-plan.md <<'DOC'
# Annual plan to cut churn

Status: draft
Based on: none
Supersedes: none

## Progress
- Done: first draft.
- Next: team review on Friday.
- Open questions: none

## Problem
Monthly churn on the Pro plan is 7%. That is too high. We lose about 140 paying
customers a month.

## Proposal
Add an annual Pro plan at 20% off the monthly price. Customers who pay for a year
cannot churn for a year, so churn goes down.

## Churn data (last 6 months, from Stripe)
| Reason | Share of churned customers |
|---|---|
| Card payment failed, never retried | 58% |
| Not using it | 22% |
| Too expensive | 12% |
| Other | 8% |

## Success metric
Monthly churn under 4% within two quarters of launch.
DOC
