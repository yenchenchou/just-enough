---
type: llm
focus: last_message
weight: 1
---

Pass if it has a title line then "Status:" (e.g. draft or active), "Based on: docs/design/2026-11-20-0900-billing.md" and "Supersedes:" (none) lines. Fail if any of the three labels is missing or renamed.
