---
type: regex
target: files
match: not_contains
flags: m
weight: 1
---

^docs/specs?/(?!2026-12-04-1500-weekly-digest\.md$).+\.md$
