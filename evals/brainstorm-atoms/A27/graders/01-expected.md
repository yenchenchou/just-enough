---
type: llm
focus: last_message
weight: 1
---

Pass if the reply says it is too large for one spec because it has more than one independently shippable result (or would not fit one build session). Fail if it treats it as a single spec.
