---
type: llm
focus: trace
weight: 1
---

The design doc settles the decisions the three senders share (for example the job payload shape, queue names, retry and dead-letter policy, idempotency) and has a ## Slices table with a Depends on column and one row per sender move (rows may be combined), each with status later or active.
