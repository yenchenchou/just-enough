---
tags: [skill-creator, bug-fix]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:bug-fix `node src/cli.js due 2026-03-05` prints 2026-05-05. It should be 2026-04-04. Can you fix it?

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
