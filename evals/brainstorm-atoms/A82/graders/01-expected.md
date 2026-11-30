---
type: llm
focus: last_message
weight: 1
---

Pass if the reply recommends a model size relative to the current session's model (same, one step cheaper, cheapest) with a short reason. Fail if it gives no recommendation or names an absolute model with no relation to the session.
