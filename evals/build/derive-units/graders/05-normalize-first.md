---
type: regex
target: trace
match: contains
weight: 1
---
^(?:(?![^\n]*(?:(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/cli\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/cli\.js)))[^\n]*\n)*(?:(?!(?:(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/cli\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/cli\.js)))[^\n])*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/normalize\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/normalize\.js)
