# ADR-003: GHCR Immutable Image Releases & 1-Command Rollback

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Deploying via `git reset --hard` + `rsync prebuilt/app.jar` + building Docker layers directly on the VPS couples runtime stability to host git state and lacks fast versioned rollback if a release degrades health.

## Decision
- Build hardened multi-stage images (non-root `UID 10001` backend) in GitHub Actions `cd.yml` and push them to **GitHub Container Registry (GHCR)** tagged with `sha-<short_sha>` and `latest`.
- Persist `.current_image_tag` / `.previous_image_tag` on the VPS during deploy; automatically roll back to `PREVIOUS_TAG` if post-deploy `/api/v1/health` verification fails.
- Keep `infra/docker/compose.prebuilt.yml` only as an emergency offline fallback.

## Trade-offs
- **Pros:** Identical immutable artifact from CI to Production, < 30s rollback via `make prod-rollback TAG=sha-...`, zero build CPU/disk pressure on VPS.
- **Cons:** Requires one-time GHCR read authentication on VPS if package visibility is private.
