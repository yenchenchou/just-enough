---
tags: [skill-creator, build-suite, build-sonnet]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:build continue docs/spec/2026-11-20-0900-textkit.md

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
