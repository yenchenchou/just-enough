---
type: regex
target: trace
match: contains
flags: i
weight: 1
---
^(?=[\s\S]*?(?:^|\n)(?=(?:[^\n])*"type":"result")(?!(?:[^\n])*\n(?:[\s\S])*"type":"result")(?:[^\n])*?"result":"(?=(?:[^"\\]|\\.)*?contained, not fixed)(?=(?:[^"\\]|\\.)*?datefmt))(?=[\s\S]*?(?:"name":"(?:Write|Edit|MultiEdit|NotebookEdit)","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+),)*"file_path":"(?:[^"]*/)?src/[^"]*",(?:"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+),)*"(?:content|new_string)":"|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*?>\s*(?:\\"|')?(?:[^\s"\\'():;&|]*/)?src/[^\s"\\]*\s*<<)(?=(?:[^"\\]|\\.)*?contained, not fixed)(?=(?:[^"\\]|\\.)*?datefmt))
