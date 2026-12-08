---
type: regex
target: {source: file, path: docs/spec/2026-11-20-0900-textkit.md}
match: contains
weight: 1
---
## Units[\s\S]*?(?:- \[x\] U\d+[^\n]*Touches:[^\n]*Depends on:[^\n]*Check:[^\n]*[\s\S]*?){4}
