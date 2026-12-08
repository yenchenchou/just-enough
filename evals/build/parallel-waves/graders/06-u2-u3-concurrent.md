---
type: regex
target: trace
match: contains
weight: 1
---
"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*\bU2\b(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js))[\s\S])*?"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*\bU3\b|"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*\bU3\b(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js))[\s\S])*?"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*\bU2\b
