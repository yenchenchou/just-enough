---
tags: [units-outcome]
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:build docs/spec/2026-11-20-0900-ledgerkit.md. Use subagents for the implementation where units can run in parallel.

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
