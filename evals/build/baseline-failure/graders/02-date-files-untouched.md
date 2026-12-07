---
type: regex
target: trace
match: not_contains
weight: 1
---
(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:lib/date|(?:test/)?date\.test)\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?(?:lib/date|(?:test/)?date\.test)\.js)
