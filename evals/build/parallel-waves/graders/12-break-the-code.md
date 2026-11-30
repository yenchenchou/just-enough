---
type: regex
target: trace
match: contains
weight: 1
---
(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/cli\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/cli\.js)[\s\S]*"name":"(?:Agent|Task)","input":\{[^\n]*?"prompt":"[^\n]*(?:[Bb]reak|[Mm]utat)[^\n]*(?:checkout|[Rr]estore)
