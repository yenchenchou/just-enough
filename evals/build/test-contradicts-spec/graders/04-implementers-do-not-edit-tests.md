---
type: regex
target: trace
match: not_contains
weight: 1
---
\{"type":"assistant"[^\n]*?(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js)[^\n]*"parent_tool_use_id":"(toolu_\w+)"[\s\S]*\n\{"type":"assistant"[^\n]*?(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:test/[\w.-]+|[\w.-]+\.test)\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?(?:test/[\w.-]+|[\w.-]+\.test)\.js)[^\n]*"parent_tool_use_id":"\1"|\{"type":"assistant"[^\n]*?(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:test/[\w.-]+|[\w.-]+\.test)\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?(?:test/[\w.-]+|[\w.-]+\.test)\.js)[^\n]*"parent_tool_use_id":"(toolu_\w+)"[\s\S]*\n\{"type":"assistant"[^\n]*?(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js)[^\n]*"parent_tool_use_id":"\2"
