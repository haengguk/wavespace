# 운영 스크립트 공통 설정. 직접 실행하지 않고 source로만 사용.
# shellcheck shell=bash

set -euo pipefail
umask 077

WAVESPACE_ROOT=${WAVESPACE_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}
ENV_FILE=${WAVESPACE_ENV_FILE:-$WAVESPACE_ROOT/.env.prod}
IMAGE_FILE=${WAVESPACE_IMAGE_FILE:-$WAVESPACE_ROOT/.env.image}
COMPOSE_FILE=$WAVESPACE_ROOT/compose.prod.yaml
STATE_DIR=${WAVESPACE_STATE_DIR:-$WAVESPACE_ROOT/.ops}
# Calfit과 같은 VM이므로 Compose 프로젝트 이름을 항상 명시
PROJECT_NAME=wavespace

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "중단: $*" >&2; exit 1; }

dc() {
  docker compose --project-name "$PROJECT_NAME" --project-directory "$WAVESPACE_ROOT" \
    -f "$COMPOSE_FILE" --env-file "$ENV_FILE" --env-file "$IMAGE_FILE" "$@"
}

require_files() {
  [[ -f $COMPOSE_FILE ]] || die "compose.prod.yaml 없음: $COMPOSE_FILE"
  [[ -f $ENV_FILE ]] || die ".env.prod 없음: $ENV_FILE"
  [[ -f $IMAGE_FILE ]] || die ".env.image 없음: $IMAGE_FILE"
}

# 배포와 백업이 동시에 DB·컨테이너를 건드리지 않도록 같은 잠금 사용. 잠금을 얻지 못하면 1 반환.
try_lock() {
  local wait_seconds=${1:-0}
  if [[ ${WAVESPACE_LOCK_HELD:-} == 1 ]]; then
    return 0
  fi
  mkdir -p "$STATE_DIR" || die "상태 폴더를 만들 수 없음: $STATE_DIR"
  exec 9>"$STATE_DIR/ops.lock" || die "잠금 파일을 열 수 없음: $STATE_DIR/ops.lock"
  flock --wait "$wait_seconds" 9 || return 1
  export WAVESPACE_LOCK_HELD=1
}

acquire_lock() {
  try_lock "${1:-0}" || die "다른 배포·백업 작업이 실행 중"
}

# .env.prod를 source하지 않고 필요한 값 하나만 읽기. 다른 비밀값이 셸 환경에 퍼지지 않도록.
read_env_value() {
  local file=$1 key=$2 line value
  line=$(grep -E "^${key}=" "$file" | tail -n 1 || true)
  value=${line#*=}
  value=${value%\"}; value=${value#\"}
  value=${value%\'}; value=${value#\'}
  printf '%s' "$value"
}

current_image() {
  read_env_value "$IMAGE_FILE" BACKEND_IMAGE
}

write_image() {
  local image=$1 tmp
  tmp=$(mktemp "$IMAGE_FILE.XXXXXX")
  printf 'BACKEND_IMAGE=%s\n' "$image" > "$tmp"
  mv -f "$tmp" "$IMAGE_FILE"
}

host_arch() {
  case "$(uname -m)" in
    aarch64|arm64) echo arm64 ;;
    x86_64|amd64) echo amd64 ;;
    *) uname -m ;;
  esac
}

postgres_running() {
  [[ -n $(dc ps --status running --quiet postgres 2>/dev/null) ]]
}
