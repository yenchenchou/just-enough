---
type: regex
target: {source: file, path: docs/design/2026-11-20-0900-accounts.md}
match: contains
flags: m
weight: 1
---
^(?=[\s\S]*^\|\s*1\s*\|[^\n]*\|\s*`?done`?\s*\|)(?=[\s\S]*^\|\s*3\s*\|[^\n]*\|\s*`?later`?\s*\|)(?=[\s\S]*^\|\s*4\s*\|[^\n]*\|\s*`?later`?\s*\|)(?=[\s\S]*^\|\s*5\s*\|[^\n]*\|\s*`?later`?\s*\|)
