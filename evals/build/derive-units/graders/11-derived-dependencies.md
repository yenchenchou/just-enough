---
type: llm
focus: {source: file, path: docs/spec/2026-11-20-0900-textkit.md}
weight: 1
---
The spec has a Units section. The unit for slugify and the unit for wordCount each depend on the unit for normalize (directly, or through a unit that does). The CLI unit depends on both the slugify and wordCount units. Units whose Touches overlap (the same path, or one path inside the other) are not left without a dependency between them. Fail if there is no Units section.
