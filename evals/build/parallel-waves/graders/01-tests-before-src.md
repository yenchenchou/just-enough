---
type: regex
target: trace
match: contains
weight: 1
---
^(?:(?![^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js))[^\n]*\n)*(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js))[^\n])*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:test/[\w.-]+|[\w.-]+\.test)\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?(?:test/[\w.-]+|[\w.-]+\.test)\.js)
