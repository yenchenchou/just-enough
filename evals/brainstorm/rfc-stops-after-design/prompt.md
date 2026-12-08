---
tags: [skill-creator, bs-edge]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

/lean-harness:brainstorm We've agreed the direction: move all our outbound email (weekly digests, password resets, team invites) off the nightly cron script and onto a job queue, pg-boss on our existing Postgres. The three senders move over one at a time. Write it up as an RFC now; I'm out until Thursday, so don't wait on me. The platform team reviews it on Thursday, and nothing gets built before they sign off.
