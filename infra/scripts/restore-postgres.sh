#!/usr/bin/env bash
# ==============================================================================
# ETS TOEIC Studio — PostgreSQL Restore & Non-Destructive Monthly DR Drill
#
# Usage:
#   Safe restore drill (restores to temp DB, verifies row counts, drops temp DB):
#     ./infra/scripts/restore-postgres.sh /opt/ets-toeic/backups/ets_toeic_....dump.gz --drill
#
#   Production disaster recovery (OVERWRITES live database — stop backend first!):
#     ./infra/scripts/restore-postgres.sh /path/to/ets_toeic_....dump.gz --production
# ==============================================================================
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <backup.dump.gz> <--drill|--production>" >&2
  exit 1
fi

DUMP_FILE="$1"
MODE="$2"

if [ ! -f "${DUMP_FILE}" ]; then
  echo "ERROR: Dump file not found: ${DUMP_FILE}" >&2
  exit 1
fi

APP_DIR="${APP_DIR:-/opt/ets-toeic}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/.env}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-ets-toeic-postgres}"

if [ -f "${ENV_FILE}" ]; then
  while IFS= read -r line || [ -n "${line}" ]; do
    [[ -z "${line}" || "${line}" =~ ^[[:space:]]*# ]] && continue
    [[ "${line}" != *=* ]] && continue
    key="${line%%=*}"
    val="${line#*=}"
    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    val="${val%$'\r'}"
    if [[ "${val}" == \"*\" && "${val}" == *\" ]]; then
      val="${val#\"}"
      val="${val%\"}"
    elif [[ "${val}" == \'*\' && "${val}" == *\' ]]; then
      val="${val#\'}"
      val="${val%\'}"
    fi
    if [[ "${key}" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      export "${key}=${val}"
    fi
  done < "${ENV_FILE}"
fi

POSTGRES_USER="${POSTGRES_USER:-ets_toeic_user}"
POSTGRES_DB="${POSTGRES_DB:-ets_toeic}"

case "${MODE}" in
  --drill)
    DRILL_DB="${POSTGRES_DB}_restore_drill"
    cleanup() {
      docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d postgres \
        -c "DROP DATABASE IF EXISTS \"${DRILL_DB}\";" >/dev/null 2>&1 || true
    }
    trap cleanup EXIT

    echo "[$(date -Is)] Starting non-destructive DR drill into temporary DB '${DRILL_DB}'..."
    docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d postgres \
      -c "DROP DATABASE IF EXISTS \"${DRILL_DB}\";"
    docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d postgres \
      -c "CREATE DATABASE \"${DRILL_DB}\";"

    gunzip -c "${DUMP_FILE}" | docker exec -i "${CONTAINER_NAME}" \
      pg_restore -U "${POSTGRES_USER}" -d "${DRILL_DB}" --no-owner --no-privileges --exit-on-error

    echo "[$(date -Is)] Verifying restored table row counts:"
    docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d "${DRILL_DB}" -c "
      SELECT 'users' AS tbl, COUNT(*) FROM users
      UNION ALL SELECT 'exam_tests', COUNT(*) FROM exam_tests
      UNION ALL SELECT 'questions', COUNT(*) FROM questions
      UNION ALL SELECT 'vocab_entries', COUNT(*) FROM vocab_entries
      UNION ALL SELECT 'exam_attempts', COUNT(*) FROM exam_attempts;
    "
    echo "[$(date -Is)] DR drill PASSED cleanly (temp DB will be dropped automatically)."
    ;;

  --production)
    echo "[$(date -Is)] WARNING: Restoring '${DUMP_FILE}' into PRODUCTION database '${POSTGRES_DB}'..."
    gunzip -c "${DUMP_FILE}" | docker exec -i "${CONTAINER_NAME}" \
      pg_restore -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists --no-owner --no-privileges --exit-on-error
    echo "[$(date -Is)] Production restore finished cleanly."
    ;;

  *)
    echo "ERROR: Unknown mode '${MODE}'. Use --drill or --production." >&2
    exit 1
    ;;
esac
