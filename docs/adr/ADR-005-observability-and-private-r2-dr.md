# ADR-005: Structured JSON Logging, `X-Request-Id` & Private R2 Backup DR

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Production troubleshooting on a shared VPS requires fast request correlation without exposing secrets, while protecting learner data on a 20GB VPS disk requires automated offsite backups isolated from public CDN assets.

## Decision
1. Add `RequestIdMdcFilter` propagating `X-Request-Id` into SLF4J MDC and HTTP response headers, paired with `logback-spring.xml` outputting single-line JSON logs under the `prod` profile.
2. Run daily compressed `pg_dump -Fc` backups via `infra/scripts/backup-postgres-r2.sh` (local 7-day retention + upload strictly to a dedicated **Private** R2 bucket `R2_BACKUP_BUCKET_NAME`, refusing public media buckets).
3. Target **RPO: 24 hours**, **RTO: 30 minutes**, verified via monthly restore drills (`infra/scripts/restore-postgres.sh`).

## Trade-offs
- **Pros:** Zero external logging SaaS cost at Tier 1, zero risk of leaking DB dumps through public CDN URLs.
- **Cons:** Up to 24h data window between nightly dumps until Tier 2 Managed Postgres PITR is adopted.
