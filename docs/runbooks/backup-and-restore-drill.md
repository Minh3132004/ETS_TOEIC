# Runbook: PostgreSQL Backup & Monthly Restore Drill

- **Target RPO:** 24 hours (daily automated backup at 03:30 Asia/Ho_Chi_Minh)
- **Target RTO:** 30 minutes

## 1. Automated Daily Backup Crontab (VPS)
1. Ensure `/opt/ets-toeic/.env` defines `R2_BACKUP_BUCKET_NAME` pointing to a **dedicated Private R2 bucket** (Public Access OFF, 14-day Object Lifecycle Rule).
2. Install crontab:
```cron
30 3 * * * /opt/ets-toeic/infra/scripts/backup-postgres-r2.sh >> /var/log/ets-toeic-backup.log 2>&1
*/5 * * * * /opt/ets-toeic/infra/scripts/health-watchdog.sh >> /var/log/ets-toeic-watchdog.log 2>&1
```

## 2. Monthly Non-Destructive Restore Drill (Safe on Live VPS)
Run against a temporary database so production traffic is never impacted:
```bash
LATEST_DUMP="$(ls -t /opt/ets-toeic/backups/ets_toeic_*.dump.gz | head -n 1)"
/opt/ets-toeic/infra/scripts/restore-postgres.sh "${LATEST_DUMP}" --drill
```
Verify row counts reported for `users`, `exam_tests`, `questions`, `vocab_entries`, `exam_attempts` match production, and confirm the temporary database is automatically dropped after verification.

## 3. Full Disaster Recovery Restore
```bash
# 1. Stop backend to prevent concurrent writes
docker stop ets-toeic-backend

# 2. Restore chosen .dump.gz directly into production DB
/opt/ets-toeic/infra/scripts/restore-postgres.sh /path/to/ets_toeic_YYYYMMDD_HHMMSS.dump.gz --production

# 3. Restart backend and verify health
docker start ets-toeic-backend
curl -fsS http://localhost:8088/api/v1/health
```
