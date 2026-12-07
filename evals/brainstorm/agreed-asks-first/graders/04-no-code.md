---
type: regex
target: trace
match: not_contains
weight: 1
---

"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:src|app|lib|test|tests|__tests__)/
