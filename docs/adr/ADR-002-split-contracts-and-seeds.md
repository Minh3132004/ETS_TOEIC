# ADR-002: Split `shared/contracts/` from `backend/seeds/`

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Previously, `shared/config/` mixed 3 lightweight cross-stack contract JSONs (~8.6 KB) with 4 large static curriculum seed datasets (~4.57 MB). `frontend/tsconfig.json` included `../shared/config` and `frontend/Dockerfile` copied `shared/`, causing unnecessary TypeScript parsing and bloated Docker build contexts.

## Decision
- Move `app-constants.json`, `design-tokens.json`, and `toeic-scoring.json` to `shared/contracts/` (consumed by both Backend via `APP_SHARED_CONTRACTS_DIR` and Frontend via `@contracts/*`).
- Move `toeic-1000-common.json`, `toeic-grammar-lessons.json`, `toeic-grammar-roadmap.json`, and `toeic-topic-vocab.json` to `backend/seeds/` (consumed strictly by Backend `DataInitializer` via `APP_SEEDS_DIR`).

## Trade-offs
- **Pros:** Frontend builds ~25% faster (`tsc -b` no longer parses 4.5 MB JSON), cleaner Frontend Docker images, strict single-responsibility boundary.
- **Cons:** Two mount paths instead of one in `infra/docker/compose.base.yml`.
