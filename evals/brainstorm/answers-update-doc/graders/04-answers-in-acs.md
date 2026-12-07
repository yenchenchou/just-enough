---
type: llm
focus: {source: file, path: docs/spec/2026-12-04-1500-weekly-digest.md}
weight: 1
---

The acceptance criteria (or invariants) include a check for the per-user timezone send time (e.g. a user in a non-UTC timezone gets the digest at Sunday 18:00 their local time) and a check for the empty-week email.
