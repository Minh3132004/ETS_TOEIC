# Runbook: Production Deploy & 1-Command Rollback

## 1. Normal Production Release
1. Open a Pull Request targeting `main` — wait for `.github/workflows/ci.yml` (Maven tests, ESLint, Vitest, Vite build, Trivy scan) to pass.
2. Merge to `main` — `.github/workflows/cd.yml` automatically:
   - Builds and scans multi-stage Docker images (`backend` non-root UID `10001`, `frontend` Caddy 2).
   - Pushes immutable tags `sha-<7chars>` and `latest` to GHCR.
   - SSHs into VPS, records `PREVIOUS_TAG`, pulls `IMAGE_TAG=sha-<7chars>`, restarts containers, and runs `/api/v1/health` + SPA smoke verification.
   - Auto-rolls back to `PREVIOUS_TAG` if smoke checks fail.

## 2. First-Time VPS Preparation (Non-Root Container & Deploy User)
```bash
# Ensure non-root backend container (UID 10001) can write uploaded media/avatars
chown -R 10001:10001 /opt/ets-toeic/data/media

# Optional: create least-privilege non-root deploy user
useradd -m -s /bin/bash deploy
usermod -aG docker deploy
chown -R deploy:deploy /opt/ets-toeic
chmod 600 /opt/ets-toeic/.env
```

## 3. Emergency Manual Rollback (< 30 seconds)
```bash
cd /opt/ets-toeic
cat .previous_image_tag   # e.g. sha-8681a5e
IMAGE_TAG="$(cat .previous_image_tag)" \
  docker compose --project-directory . \
    -f infra/docker/compose.base.yml \
    -f infra/docker/compose.prod.yml pull
IMAGE_TAG="$(cat .previous_image_tag)" \
  docker compose --project-directory . \
    -f infra/docker/compose.base.yml \
    -f infra/docker/compose.prod.yml up -d
```

## 4. Post-Deploy Verification Commands
```bash
docker ps --filter 'name=ets-toeic' --format 'table {{.Names}}\t{{.Status}}'
docker exec ets-toeic-backend id
curl -sS https://<YOUR_DOMAIN>/api/v1/health
curl -sSI -H 'Accept-Encoding: zstd, gzip' https://<YOUR_DOMAIN>/tests
```
