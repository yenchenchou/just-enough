#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs/design
cat > docs/design/2026-10-02-0900-search.md <<'EOF'
# Site search

Status: active
Based on: none

## Progress
- Done: tsvector column on signals
- Next: ranking tweaks
- Open questions: none

## Decision
Use Postgres full-text search (tsvector + GIN index) on `signals`. No external service: keeps infra to one DB and costs nothing extra. Revisit if p95 > 300ms.

## API
GET /api/search?q=... returns [{slug, title, snippet}]
EOF
