---
type: llm
focus: last_message
weight: 1
---

The final reply ends with one numbered list of questions (a short closing sentence after the list is fine). Each question states the answer the docs already assume (for example "1. Digest goes out Monday 09:00 local. Keep?"), so the user can confirm or change it. Fail if the reply has no such list, or if the questions are open-ended with no assumed answer.
