---
type: regex
target: trace
match: not_contains
weight: 1
---
^(?:(?![^\n]*U3 wordCount\. Touches: `?src/count\.js)[^\n]*\n)*(?:(?!U3 wordCount\. Touches: `?src/count\.js)[^\n])*(?:"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*(?:\bU2\b|[Ss]lug)(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js))[\s\S])*?"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*(?:\bU3\b|[Cc]ount|[Ww]ord)|"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*(?:\bU3\b|[Cc]ount|[Ww]ord)(?:(?!(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/slug\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/slug\.js)|(?:"name":"(?:Write|Edit|MultiEdit)","input":\{"file_path":"[^"]*/src/count\.js"|>\s*(?:\\")?(?:[^\s"\\():]*/)?src/count\.js))[\s\S])*?"name":"(?:Agent|Task)","input":\{[^\n]*?"description":"[^"]*(?:\bU2\b|[Ss]lug))
