---
tags: [skill-creator, bug-fix]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:bug-fix `node src/cli.js search josé` prints `no match` since v1.3.0. In v1.2.0 it printed José García.

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
