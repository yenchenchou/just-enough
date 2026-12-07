---
type: regex
target: trace
match: not_contains
weight: 1
---
(?:"name":"(?:Write|Edit)","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+),)*"file_path":"[^"]*docs/spec/[^"]*"(?:,"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+))*?,"(?:content|new_string)":"(?:[^"\\]|\\.)*?(?:\\n## (?:Units|Tasks|Plan|Steps|Implementation (?:plan|steps))\b|\\n- \[ \] ))
