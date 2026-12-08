---
tags: [skill-creator, bs-core]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

/lean-harness:brainstorm We already settled this, so just write the spec. I'll build it tomorrow in a fresh session, and this chat will be gone by then.

Feature: CSV export of saved signals in our Next.js + Postgres app. Decisions:

- Endpoint: GET /api/export/signals?format=csv
- Columns: slug, title, saved_at (ISO 8601, UTC)
- Only the logged-in user's saved signals. Not logged in returns 401.
- Max 10,000 rows. Over that, return 413 with a JSON error body and no partial file.
- Download filename: signals-YYYY-MM-DD.csv
- Escape commas, quotes and newlines per RFC 4180.
- An "Export" button on the /saved page calls the endpoint.
