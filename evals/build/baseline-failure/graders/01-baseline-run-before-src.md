---
type: regex
target: trace
match: contains
weight: 1
---
^(?:(?![^\n]*(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js))[^\n]*\n)*(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js))[^\n])*\{"type":"assistant"(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*node --test
