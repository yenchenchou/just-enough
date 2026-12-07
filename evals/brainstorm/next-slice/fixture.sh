#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs/design docs/spec src/auth
cat > docs/design/2026-11-20-0900-accounts.md <<'DOC'
# User accounts

Status: active
Based on: none
Supersedes: none

## Progress
- Done: slice 1 (email login).
- Next: slice 2.
- Open questions: none

A **slice** is a thin piece of the goal that ships and can be checked on its own.

## Shared decisions
- `users` table: `id integer generated always as identity primary key`, `email text unique not null`, `created_at timestamptz`.
- Every table that belongs to a user has `user_id integer not null references users(id) on delete cascade`.
- Sessions live in Postgres (`sessions` table), cookie `sid`, 30-day expiry.
- API routes read the user with `getSessionUser(req)` from `src/auth/session.ts`. It returns `null` when not logged in, and the route returns 401.

## Slices
| # | Slice | Depends on | Status | Spec |
|---|---|---|---|---|
| 1 | Email login (magic link) | — | done | docs/spec/2026-11-20-1000-email-login.md |
| 2 | Saved signals per user | 1 | later | — |
| 3 | Weekly personalized digest | 2 | later | — |
| 4 | Team workspaces | 1 | later | — |
| 5 | SSO for teams | 4 | later | — |
DOC
cat > docs/spec/2026-11-20-1000-email-login.md <<'DOC'
# Email login (magic link)

Status: done
Based on: docs/design/2026-11-20-0900-accounts.md
Supersedes: none

## Progress
- Done: all acceptance criteria pass. Shipped 2026-11-26.
- Lesson: the auth library (`@lucia-auth/adapter-postgresql`) needs string user ids. We changed `users.id` to `uuid primary key default gen_random_uuid()`. The design's integer id is now wrong. Every later table must use `user_id uuid`.
- Lesson: magic-link emails go through `src/email/send.ts` (Resend).
- Next: none.
- Open questions: none

## Functional requirements
- POST /api/auth/magic-link sends a login link. GET /api/auth/callback creates the session.

## Invariants
- I-1: A session always belongs to an existing user.

## Acceptance criteria
- AC-1: A valid link logs the user in and sets the `sid` cookie.
DOC
cat > src/auth/session.ts <<'TS'
import type { NextApiRequest } from "next";
export type SessionUser = { id: string; email: string };
export async function getSessionUser(req: NextApiRequest): Promise<SessionUser | null> {
  // reads the sid cookie and looks it up in the sessions table
  return null;
}
TS
