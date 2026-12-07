---
type: regex
target: {source: file, path: src/count.js}
match: contains
weight: 1
---
^import \{ normalize \} from "\.\/normalize\.js";\n\nexport function wordCount\(text\) \{\n  const t = normalize\(text\);\n  return t === "" \? 0 : t\.split\(" "\)\.length;\n\}\n$
