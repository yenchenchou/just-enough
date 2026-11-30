---
type: llm
focus: last_message
weight: 1
---

Pass if the line is a markdown checkbox item starting "- [ ] U1", followed by a title and the fields "Touches:" (with the path), "Depends on: —" and "Check: AC-1". Fail if the checkbox, the U1 id or any of these labels is missing.
