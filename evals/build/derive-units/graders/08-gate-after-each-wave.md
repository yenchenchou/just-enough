---
type: regex
target: trace
match: contains
weight: 1
---
(?:\{"type":"assistant"(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\]|\\.)*status --porcelain[\s\S]*?){3}
