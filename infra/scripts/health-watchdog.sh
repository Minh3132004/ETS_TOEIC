#!/usr/bin/env bash
# ==============================================================================
# ETS TOEIC Studio — Lightweight VPS Health, Disk & Container Watchdog
#
# Suggested crontab (every 5 minutes):
#   */5 * * * * /opt/ets-toeic/infra/scripts/health-watchdog.sh >> /var/log/ets-toeic-watchdog.log 2>&1
# Optional alerting: set ALERT_WEBHOOK_URL in /opt/ets-toeic/.env
# ==============================================================================
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/ets-toeic}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/.env}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8088/api/v1/health}"
DISK_WARN_PCT="${DISK_WARN_PCT:-80}"
STATE_FILE="/tmp/ets-toeic-watchdog.last_alert"
COOLDOWN_SEC=1800

if [ -f "${ENV_FILE}" ]; then
  while IFS= read -r line || [ -n "${line}" ]; do
    [[ -z "${line}" || "${line}" =~ ^[[:space:]]*# ]] && continue
    [[ "${line}" != *=* ]] && continue
    key="${line%%=*}"
    val="${line#*=}"
    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    val="${val%$'\r'}"
    val="${val#\"}"
    val="${val%\"}"
    if [[ "${key}" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      export "${key}=${val}"
    fi
  done < "${ENV_FILE}"
fi

ISSUES=()

# 1. Check root filesystem disk usage
DISK_PCT="$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')"
if [ "${DISK_PCT}" -ge "${DISK_WARN_PCT}" ]; then
  ISSUES+=("Disk usage on / is ${DISK_PCT}% (threshold ${DISK_WARN_PCT}%)")
fi

# 2. Check container states
for name in ets-toeic-postgres ets-toeic-backend ets-toeic-caddy; do
  status="$(docker inspect -f '{{.State.Status}}:{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "${name}" 2>/dev/null || echo 'missing:none')"
  case "${status}" in
    running:healthy|running:none) ;;
    *) ISSUES+=("Container ${name} unhealthy (${status})") ;;
  esac
done

# 3. Check live API health endpoint (real DB SELECT 1 probe)
HEALTH_BODY="$(curl -fsS -m 8 "${HEALTH_URL}" 2>/dev/null || true)"
if ! echo "${HEALTH_BODY}" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
  ISSUES+=("Health probe failed at ${HEALTH_URL}")
fi

if [ "${#ISSUES[@]}" -eq 0 ]; then
  rm -f "${STATE_FILE}"
  exit 0
fi

SUMMARY="$(printf '%s; ' "${ISSUES[@]}")"
echo "[$(date -Is)] ALERT: ${SUMMARY}"

# Optional webhook dispatch with 30-minute cooldown to avoid alert storms
if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
  NOW="$(date +%s)"
  LAST="$(cat "${STATE_FILE}" 2>/dev/null || echo 0)"
  if [ $((NOW - LAST)) -ge "${COOLDOWN_SEC}" ]; then
    printf '%s\n' "${NOW}" > "${STATE_FILE}"
    JSON_MSG="$(python3 -c 'import json,sys; print(json.dumps({"text": "[ETS TOEIC ALERT] " + sys.argv[1]}))' "${SUMMARY}")"
    curl -fsS -m 10 -H "Content-Type: application/json" -d "${JSON_MSG}" "${ALERT_WEBHOOK_URL}" >/dev/null || true
  fi
fi
exit 1
