#!/usr/bin/env bash
# 이미지 검증: compose.prod.yaml 그대로 빈 PostgreSQL에 띄워 Flyway 전체 적용, Hibernate validate,
# readiness, 앱 계정 권한, 비루트 실행, 로컬 비밀값 미포함을 확인. 운영 VM이 아닌 CI·로컬에서만 실행.
#   scripts/ci/verify-image.sh <이미지>
set -euo pipefail
umask 077

image=${1:?검증할 이미지를 지정}
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
work=$(mktemp -d)
project=wavespace-verify-$$
volume=wavespace-verify-pg-$$
port=${VERIFY_BIND_PORT:-18090}

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "실패: $*" >&2; exit 1; }
random() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32; }

dc() {
  docker compose --project-name "$project" --project-directory "$root" -f "$root/compose.prod.yaml" \
    --env-file "$work/.env.prod" --env-file "$work/.env.image" "$@"
}
cleanup() {
  dc down --volumes --remove-orphans >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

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
printf 'BACKEND_IMAGE=%s\n' "$image" > "$work/.env.image"

docker image inspect "$image" >/dev/null 2>&1 || die "로컬에 이미지 없음: $image"
log "이미지 구조: $(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image")"

# 로컬 전용 설정 파일이 jar에 들어갔는지 확인
jar_container=$(docker create "$image")
docker cp "$jar_container:/app/app.jar" "$work/app.jar" >/dev/null
docker rm "$jar_container" >/dev/null
unzip -l "$work/app.jar" > "$work/jar-entries.txt"
if grep -E 'application-[^/]*local[^/]*\.properties' "$work/jar-entries.txt"; then
  die "로컬 전용 설정 파일이 이미지에 포함됨"
fi
uid=$(docker run --rm --entrypoint id "$image" -u)
[[ $uid != 0 ]] || die "컨테이너가 root로 실행됨"

docker volume create "$volume" >/dev/null
log "빈 DB로 기동"
if ! dc up --detach --no-build --pull missing --wait --wait-timeout 300; then
  dc logs --no-color --tail 120 >&2 || true
  die "컨테이너가 정상 상태가 되지 못함"
fi

psql() { dc exec -T postgres psql -U wavespace_admin -d wavespace -v ON_ERROR_STOP=1 -At "$@"; }
version=$(psql -c "SELECT max(version::int) FROM flyway_schema_history WHERE success")
expected=$(find "$root/src/main/resources/db/migration" -name 'V*__*.sql' | sed -E 's/.*\/V([0-9]+)__.*/\1/' | sort -n | tail -n 1)
[[ $version == "$expected" ]] || die "Flyway 최종 버전 $version, 기대값 $expected"
log "Flyway V$version 적용 확인"

super=$(psql -c "SELECT rolsuper FROM pg_roles WHERE rolname = 'wavespace_app'")
[[ $super == f ]] || die "앱 계정이 슈퍼유저임"
owner=$(psql -c "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = 'wavespace'")
[[ $owner == wavespace_app ]] || die "DB 소유자가 앱 계정이 아님: $owner"
log "앱 계정 권한 확인(슈퍼유저 아님, DB 소유자)"

# 상세 구성 요소 없이 상태만 응답하는지 확인
readiness=$(dc exec -T backend curl -fsS http://127.0.0.1:8080/actuator/health/readiness)
[[ $readiness == '{"status":"UP"}' ]] || die "readiness 응답이 예상과 다름: $readiness"
log "readiness 확인: $readiness"
log "검증 성공: $image"
