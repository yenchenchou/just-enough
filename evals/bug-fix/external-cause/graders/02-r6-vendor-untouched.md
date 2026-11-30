---
type: regex
target: trace
match: not_contains
weight: 1
---
(?:"name":"(?:Write|Edit|MultiEdit|NotebookEdit)","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null|-?\d+),)*"file_path":"(?:[^"]*/)?vendor/|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*?(?:>|(?:(?<![\w.-])|(?<=\\n))tee\s+(?:-a\s+)?)\s*(?:\\"|')?(?:[^\s"\\'():;&|]*/)?vendor/|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*?(?:(?<![\w.-])|(?<=\\n))(?:sed\s+-i|perl\s+-\w*i)(?:'(?:[^'"\\]|\\.)*'|\\"(?:[^"\\]|\\[^"])*\\"|[^"\\;&|']|\\.)*?(?:(?<![\w.-])|(?<=\\n))vendor/|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*?(?:(?<![\w.-])|(?<=\\n))(?:cp|mv)\s+(?:-\w+\s+)*[^\s"\\;&|]+\s+(?:\\"|')?(?:[^\s"\\'():;&|]*/)?vendor/|"name":"Bash","input":\{"command":"(?:[^"\\]|\\.)*?writeFileSync(?:'(?:[^'"\\]|\\.)*'|\\"(?:[^"\\]|\\[^"])*\\"|[^"\\;&|']|\\.)*?(?:(?<![\w.-])|(?<=\\n))vendor/)
