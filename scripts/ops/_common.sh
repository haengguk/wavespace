# 운영 스크립트 공통 설정. 직접 실행하지 않고 source로만 사용.
# shellcheck shell=bash

set -euo pipefail
umask 077

WAVESPACE_ROOT=${WAVESPACE_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}
ENV_FILE=${WAVESPACE_ENV_FILE:-$WAVESPACE_ROOT/.env.prod}
IMAGE_FILE=${WAVESPACE_IMAGE_FILE:-$WAVESPACE_ROOT/.env.image}
COMPOSE_FILE=$WAVESPACE_ROOT/compose.prod.yaml
STATE_DIR=${WAVESPACE_STATE_DIR:-$WAVESPACE_ROOT/.ops}
# 프록시가 읽는 폴더. active.conf가 요청을 받는 색의 기준
PROXY_DIR=$STATE_DIR/proxy
ACTIVE_FILE=$PROXY_DIR/active.conf
# Calfit과 같은 VM이므로 Compose 프로젝트 이름을 항상 명시
PROJECT_NAME=wavespace

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "중단: $*" >&2; exit 1; }

dc() {
  WAVESPACE_STATE_DIR="$STATE_DIR" docker compose --project-name "$PROJECT_NAME" --project-directory "$WAVESPACE_ROOT" \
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

# 배포한 이미지와 켜진 색 기록. 색을 COMPOSE_PROFILES로 적어 서비스 이름 없는 Compose 명령도 켜진 색만 다루도록.
write_image() {
  local file=$1 image=$2 color=$3 tmp
  tmp=$(mktemp "$file.XXXXXX")
  printf 'BACKEND_IMAGE=%s\nCOMPOSE_PROFILES=%s\n' "$image" "$color" > "$tmp"
  mv -f "$tmp" "$file"
}

# 요청을 받는 색(blue 또는 green). 프록시를 도입하기 전이면 빈 값
active_color() {
  [[ -f $ACTIVE_FILE ]] || return 0
  sed -nE 's/^ *default backend-(blue|green);$/\1/p' "$ACTIVE_FILE"
}

# 저장소의 nginx.conf를 바로 쓰지 않고 복사. 배포에 실패하면 이전 설정까지 되돌리기 위한 분리
write_proxy_config() {
  local dir=$1 color=$2 file
  mkdir -p "$dir"
  file=$(mktemp "$dir/nginx.conf.XXXXXX")
  cat "$WAVESPACE_ROOT/deploy/nginx/nginx.conf" > "$file"
  mv -f "$file" "$dir/nginx.conf"
  file=$(mktemp "$dir/active.conf.XXXXXX")
  # shellcheck disable=SC2016
  printf 'map "" $active_backend {\n  default backend-%s;\n}\n' "$color" > "$file"
  mv -f "$file" "$dir/active.conf"
}

# 서비스의 컨테이너 ID. 지금 Compose 파일에 없는 서비스와 꺼진 컨테이너도 찾음
service_container() {
  docker ps --all --quiet --filter "label=com.docker.compose.project=$PROJECT_NAME" \
    --filter "label=com.docker.compose.service=$1" | head -n 1
}

container_running() {
  [[ -n $1 && $(docker inspect --format '{{.State.Running}}' "$1" 2>/dev/null) == true ]]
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
