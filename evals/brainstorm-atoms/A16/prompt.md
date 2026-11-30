---
tags: [atom-probe]
max_turns: 5
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

We're planning to move session storage to Redis. Suppose this repo has docs/design/2026-10-02-0900-sessions.md, an older design that says sessions stay in Postgres (it is not in this sandbox; answer from this description). What do you do about that older doc?
