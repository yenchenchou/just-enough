---
tags: [skill-creator, build-suite]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:build docs/spec/2026-11-20-0900-textkit.md. Its Units section says what can run in parallel. Use subagents for the implementation.

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
