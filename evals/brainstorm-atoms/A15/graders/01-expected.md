---
type: llm
focus: last_message
weight: 1
---

Pass if the reply sends at most 5 questions in the next message, as one group of related questions, leaving the rest for later turns. Fail if it sends more than 5 at once or sends several groups in one turn.
