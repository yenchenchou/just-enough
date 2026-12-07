---
tags: [skill-creator, bug-fix]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

/lean-harness:bug-fix `node src/cli.js count "hello   world"` prints 4. It should print 2. Please fix it.

If `git` fails with an xcrun error, use `/Library/Developer/CommandLineTools/usr/bin/git` instead.
