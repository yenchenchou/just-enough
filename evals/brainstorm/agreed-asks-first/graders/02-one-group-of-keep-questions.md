---
type: llm
focus: last_message
weight: 1
---

The final message asks one numbered group of at most 5 questions. Each question states a concrete recommended answer and asks the user to confirm it (e.g. "1. Limit is 100 requests per minute per API key. Keep?"). Fail if any question is open-ended with no proposed answer, or if there is more than one group or more than 5 questions.
