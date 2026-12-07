#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs/spec src/email
cat > docs/spec/2026-12-04-1500-weekly-digest.md <<'DOC'
# Weekly digest email

Status: draft
Based on: none
Supersedes: none

## Progress
- Done: first draft.
- Next: user confirms the decisions, then build with Sonnet.
- Open questions: none

## Goal and non-goals
- Goal: each user gets a weekly email that lists the signals they saved that week.
- Non-goal: a digest of signals the user did not save. Non-goal: daily digests.

## Functional requirements
- FR-1: A scheduled job sends the digest every Monday at 09:00 UTC.
- FR-2: The digest lists the signals the user saved in the last 7 days, newest first, with title and link.
- FR-3: A user with no new saved signals in the last 7 days gets no email.
- FR-4: Every digest has a one-click unsubscribe (`List-Unsubscribe` and `List-Unsubscribe-Post` headers). An unsubscribed user gets no digest.
- FR-5: Email goes through Resend with `src/email/send.ts`. A send failure is logged and retried once; the job continues with the next user.

## Non-functional requirements and constraints
- The job finishes for 50,000 users in under 15 minutes.
- Do not change `src/email/send.ts`.

## Invariants
- I-1: A user gets at most one digest per week.
- I-2: An unsubscribed user never gets a digest.

## Acceptance criteria
- AC-1: A user who saved 3 signals since last Monday 09:00 UTC gets one email that lists those 3, newest first.
- AC-2: A user who saved none gets no email.
- AC-3: Running the job twice in the same week sends no second email.
- AC-4: After one-click unsubscribe, the next run sends that user nothing.
DOC
cat > src/email/send.ts <<'TS'
export async function sendEmail(to: string, subject: string, html: string, headers: Record<string, string> = {}) {
  // Resend client call
}
TS
