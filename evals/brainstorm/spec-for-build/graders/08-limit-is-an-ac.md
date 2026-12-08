---
type: llm
focus: trace
weight: 1
---

The 10,000-row limit appears as an acceptance criterion: a runnable check that more than 10,000 saved signals returns 413 with a JSON error body and no CSV, and that exactly 10,000 (or fewer) still exports.
