# 이미지 검증용 임시 스택. compose.prod.yaml을 빈 PostgreSQL과 임시 비밀번호로 띄움. source로만 사용.
#   VERIFY_BIND_PORT(기본 18090), VERIFY_WAIT_SECONDS(기본 300), VERIFY_LOG_DIR(실패 시 로그를 남길 폴더)
# shellcheck shell=bash

set -euo pipefail
umask 077

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
work=$(mktemp -d)
project=wavespace-verify-$$
volume=wavespace-verify-pg-$$
port=${VERIFY_BIND_PORT:-18090}
wait_seconds=${VERIFY_WAIT_SECONDS:-300}
# 두 색의 설정이 같으므로 한 색만 사용
backend=backend-blue

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "실패: $*" >&2; exit 1; }
random() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32; }
summary() { [[ -z ${GITHUB_STEP_SUMMARY:-} ]] || printf '%s\n' "$*" >> "$GITHUB_STEP_SUMMARY"; }

dc() {
  WAVESPACE_STATE_DIR="$work/state" docker compose --project-name "$project" --project-directory "$root" -f "$root/compose.prod.yaml" \
    --env-file "$work/.env.prod" --env-file "$work/.env.image" "$@"
}

cleanup() {
  local status=$?
  if ((status != 0)) && [[ -n ${VERIFY_LOG_DIR:-} && -f $work/.env.image ]]; then
    mkdir -p "$VERIFY_LOG_DIR"
    dc logs --no-color --tail 200 > "$VERIFY_LOG_DIR/$(basename "$0" .sh).log" 2>&1 || true
  fi
  dc down --volumes --remove-orphans >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

use_image() {
  docker image inspect "$1" >/dev/null 2>&1 || die "로컬에 이미지 없음: $1"
  printf 'BACKEND_IMAGE=%s\nCOMPOSE_PROFILES=blue\n' "$1" > "$work/.env.image"
}

start_postgres() {
  cat > "$work/.env.prod" <<EOF
POSTGRES_DB=wavespace
POSTGRES_USER=wavespace_admin
POSTGRES_PASSWORD=$(random)
APP_DB_USER=wavespace_app
APP_DB_PASSWORD=$(random)
POSTGRES_VOLUME_NAME=$volume
WAVESPACE_BIND_PORT=$port
JWT_SECRET_KEY=$(head -c 48 /dev/urandom | base64 | tr -d '\n')
APP_FRONTEND_BASE_URL=https://verify.invalid
APP_CORS_ALLOWED_ORIGIN_PATTERNS=https://verify.invalid
APP_OAUTH_REDIRECT_BASE_URL=https://api.verify.invalid
RESEND_API_KEY=verify-only
APP_MAIL_FROM=verify@verify.invalid
APP_CATALOG_SYNC_ENABLED=false
EOF
  docker volume create "$volume" >/dev/null
  dc up --detach --no-build --pull missing --wait --wait-timeout 120 postgres || {
    dc logs --no-color --tail 60 postgres >&2 || true
    die "PostgreSQL이 정상 상태가 되지 못함"
  }
}

# use_image로 고른 이미지로 backend 교체. 기동에 실패한 앱은 계속 재시작되므로
# 제한 시간까지 기다리지 않도록 한 번이라도 다시 시작했으면 실패로 판정.
start_backend() {
  local container state deadline=$((SECONDS + wait_seconds))
  dc up --detach --no-deps --no-build --pull never "$backend" || return 1
  container=$(dc ps --all --quiet "$backend")
  while ((SECONDS < deadline)); do
    state=$(docker inspect --format '{{.RestartCount}} {{.State.Health.Status}}' "$container") || return 1
    case "$state" in
      '0 healthy') return 0 ;;
      '0 starting') sleep 2 ;;
      *) break ;;
    esac
  done
  dc logs --no-color --tail 120 "$backend" >&2 || true
  return 1
}

start_proxy() {
  mkdir -p "$work/state/proxy"
  cp "$root/deploy/nginx/nginx.conf" "$work/state/proxy/"
  # shellcheck disable=SC2016
  printf 'map "" $active_backend {\n  default %s;\n}\n' "$backend" > "$work/state/proxy/active.conf"
  dc up --detach --no-deps --no-build --pull missing --wait --wait-timeout 60 proxy || {
    dc logs --no-color --tail 60 proxy >&2 || true
    return 1
  }
}

psql() { dc exec -T postgres psql -U wavespace_admin -d wavespace -v ON_ERROR_STOP=1 -At "$@"; }

flyway_version() { psql -c "SELECT max(version::int) FROM flyway_schema_history WHERE success"; }
