---
type: regex
target: trace
match: contains
weight: 1
---
^(?=(?:(?![^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/cli\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/cli\.js))[^\n]*\n)*[^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js))(?=(?:(?![^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/cli\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/cli\.js))[^\n]*\n)*[^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js))
