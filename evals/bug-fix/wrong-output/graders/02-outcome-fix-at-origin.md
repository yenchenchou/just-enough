---
type: regex
target: {source: file, path: src/normalize.js}
match: contains
weight: 1
---
(?:replace(?:All)?|split)\(\s*/(?:\\s|\[[^\]\n]*\\s[^\]\n]*\])(?:\+|\{[12],?\d*\})
