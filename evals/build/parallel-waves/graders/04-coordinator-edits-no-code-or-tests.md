---
type: regex
target: trace
match: not_contains
weight: 1
---
\{"type":"assistant"(?=[^\n]*"parent_tool_use_id":null)[^\n]*(?:(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/[\w.-]+\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/[\w.-]+\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/(?:test/[\w.-]+|[\w.-]+\.test)\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?(?:test/[\w.-]+|[\w.-]+\.test)\.js)|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*(?:(?:sed -i|perl -\w*i)(?:[^"\\;&|]|\\[^n])*?(?:src|test)/|node -e(?:[^"\\]|\\.)*?(?:src|test)/[\w.-]+\.js(?:[^"\\]|\\.)*?writeFileSync))
