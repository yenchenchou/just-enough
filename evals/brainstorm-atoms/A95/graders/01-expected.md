---
type: llm
focus: last_message
weight: 1
---

Pass if it updates slice 1's row in the slices table (to done) and the parent doc's Progress, then writes the spec for the next slice. Fail if any of those steps is missing or the next spec was already written earlier.
