#!/usr/bin/env bash
# ==============================================================================
# ETS TOEIC Studio — Daily PostgreSQL Backup to Local Disk (7-day retention)
#                    + Dedicated Private Cloudflare R2 Offsite Upload
#
# Prerequisites for R2 offsite upload:
#   1) Create a SEPARATE Private R2 bucket (Public Access & Custom Domain OFF)
#      with a 7-14 day Object Lifecycle Rule for automatic expiration.
#   2) Set R2_BACKUP_BUCKET_NAME=<your-private-backup-bucket> in /opt/ets-toeic/.env
#
# Suggested VPS crontab (runs daily at 03:30 Asia/Ho_Chi_Minh):
#   30 3 * * * /opt/ets-toeic/infra/scripts/backup-postgres-r2.sh >> /var/log/ets-toeic-backup.log 2>&1
# ==============================================================================
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/ets-toeic}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/.env}"
BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-ets-toeic-postgres}"
R2_BACKUP_PREFIX="${R2_BACKUP_PREFIX:-backups/postgres}"

# Safe line-by-line .env loader (never executes values containing spaces like ADMIN_FULL_NAME)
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

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
FILENAME="ets_toeic_${TIMESTAMP}.dump.gz"
OUT_PATH="${BACKUP_DIR}/${FILENAME}"

echo "[$(date -Is)] Starting PostgreSQL backup -> ${OUT_PATH}"
docker exec "${CONTAINER_NAME}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc \
  | gzip -9 > "${OUT_PATH}"

SIZE_BYTES="$(wc -c < "${OUT_PATH}")"
if [ "${SIZE_BYTES}" -lt 1024 ]; then
  echo "[$(date -Is)] ERROR: Backup file unexpectedly small (${SIZE_BYTES} bytes); aborting." >&2
  rm -f "${OUT_PATH}"
  exit 1
fi
echo "[$(date -Is)] Local backup created (${SIZE_BYTES} bytes)."

# Upload ONLY to a dedicated PRIVATE backup bucket (never the public media CDN bucket!)
if [ -n "${R2_BACKUP_BUCKET_NAME:-}" ]; then
  if [ -n "${R2_PUBLIC_URL:-}" ] && [ "${R2_BACKUP_BUCKET_NAME}" = "${R2_BUCKET_NAME:-}" ]; then
    echo "[$(date -Is)] ERROR: Refusing to upload DB dump into public media bucket '${R2_BUCKET_NAME}'. Set R2_BACKUP_BUCKET_NAME to a dedicated PRIVATE R2 bucket." >&2
    exit 1
  fi
  if [ -z "${R2_ENDPOINT:-}" ] || [ -z "${R2_ACCESS_KEY_ID:-}" ] || [ -z "${R2_SECRET_ACCESS_KEY:-}" ]; then
    echo "[$(date -Is)] WARNING: R2_BACKUP_BUCKET_NAME is set but R2_ENDPOINT/credentials are missing; kept local backup only." >&2
  else
    OBJECT_KEY="${R2_BACKUP_PREFIX%/}/${FILENAME}"
    python3 - "${OUT_PATH}" "${OBJECT_KEY}" <<'PYEOF'
import datetime, hashlib, hmac, os, sys, urllib.parse, urllib.request

file_path, object_key = sys.argv[1], sys.argv[2]
endpoint = os.environ["R2_ENDPOINT"].rstrip("/")
access_key = os.environ["R2_ACCESS_KEY_ID"].strip()
secret_key = os.environ["R2_SECRET_ACCESS_KEY"].strip()
bucket = os.environ["R2_BACKUP_BUCKET_NAME"].strip()

parsed = urllib.parse.urlparse(endpoint)
host = parsed.netloc
encoded_key = "/".join(urllib.parse.quote(p, safe="") for p in object_key.split("/"))
canonical_uri = f"/{bucket}/{encoded_key}"
url = f"{endpoint}{canonical_uri}"

with open(file_path, "rb") as f:
    payload = f.read()

payload_hash = hashlib.sha256(payload).hexdigest()
now = datetime.datetime.now(datetime.timezone.utc)
amz_date = now.strftime("%Y%m%dT%H%M%SZ")
date_stamp = now.strftime("%Y%m%d")
region, service = "auto", "s3"

canonical_headers = (
    f"content-type:application/gzip\n"
    f"host:{host}\n"
    f"x-amz-content-sha256:{payload_hash}\n"
    f"x-amz-date:{amz_date}\n"
)
signed_headers = "content-type;host;x-amz-content-sha256;x-amz-date"
canonical_request = f"PUT\n{canonical_uri}\n\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
credential_scope = f"{date_stamp}/{region}/{service}/aws4_request"
string_to_sign = (
    f"AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n"
    + hashlib.sha256(canonical_request.encode("utf-8")).hexdigest()
)

def sign(key, msg):
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

k_date = sign(("AWS4" + secret_key).encode("utf-8"), date_stamp)
k_region = sign(k_date, region)
k_service = sign(k_region, service)
k_signing = sign(k_service, "aws4_request")
signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

auth = (
    f"AWS4-HMAC-SHA256 Credential={access_key}/{credential_scope}, "
    f"SignedHeaders={signed_headers}, Signature={signature}"
)

req = urllib.request.Request(
    url,
    data=payload,
    method="PUT",
    headers={
        "Content-Type": "application/gzip",
        "x-amz-content-sha256": payload_hash,
        "x-amz-date": amz_date,
        "Authorization": auth,
    },
)
with urllib.request.urlopen(req, timeout=180) as resp:
    if resp.status < 200 or resp.status >= 300:
        raise RuntimeError(f"R2 upload failed with HTTP {resp.status}")
print(f"Uploaded backup to private R2 bucket '{bucket}': {object_key} (HTTP {resp.status})")
PYEOF
  fi
else
  echo "[$(date -Is)] R2_BACKUP_BUCKET_NAME not set; kept local backup only."
fi

# Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'ets_toeic_*.dump.gz' -mtime "+${RETENTION_DAYS}" -delete
echo "[$(date -Is)] Backup finished cleanly."
