#!/usr/bin/env bash
# 백업 복원 확인. 운영 DB는 건드리지 않고 임시 PostgreSQL·백엔드 컨테이너에서만 검증.
#   scripts/ops/restore-check.sh <백업.dump.age> <age 개인키 파일> [백엔드 이미지]
# 개인키가 없는 서버가 아니라 키를 가진 PC(Docker 필요)에서 실행하는 것을 기본으로 함.
# 이미지를 생략하면 .env.image의 BACKEND_IMAGE 사용.
set -euo pipefail
umask 077

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "실패: $*" >&2; exit 1; }

backup=${1:-}
identity=${2:-}
image=${3:-}
[[ -f $backup && -f $identity ]] || { sed -n '2,5p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }
if [[ -z $image ]]; then
  image_file=${WAVESPACE_IMAGE_FILE:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/.env.image}
  [[ -f $image_file ]] || die "이미지를 지정하거나 .env.image를 준비해야 함"
  image=$(grep -E '^BACKEND_IMAGE=' "$image_file" | tail -n 1 | cut -d '=' -f 2-)
fi
command -v age >/dev/null || die "age 미설치"

POSTGRES_IMAGE=${POSTGRES_IMAGE:-postgres:16-alpine@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d}
suffix=$(date '+%Y%m%d%H%M%S')-$$
network=wavespace-restore-$suffix
db=wavespace-restore-db-$suffix
api=wavespace-restore-api-$suffix
work=$(mktemp -d)
db_password=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')

cleanup() {
  docker rm -f "$api" "$db" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

if [[ -f $backup.sha256 ]]; then
  expected=$(cut -d ' ' -f 1 "$backup.sha256")
  actual=$(sha256sum "$backup" | cut -d ' ' -f 1)
  [[ $expected == "$actual" ]] || die "SHA-256 불일치: $backup"
  log "SHA-256 확인"
else
  log "경고: 체크섬 파일 없음($backup.sha256). 무결성 확인 생략"
fi

age --decrypt --identity "$identity" --output "$work/restore.dump" "$backup"
log "복호화 완료: $(du -h "$work/restore.dump" | cut -f1)"

docker network create --internal "$network" >/dev/null
docker run --detach --name "$db" --network "$network" \
  -e POSTGRES_DB=wavespace -e POSTGRES_USER=restore -e POSTGRES_PASSWORD="$db_password" \
  "$POSTGRES_IMAGE" >/dev/null
for _ in $(seq 1 60); do
  docker exec "$db" pg_isready -h 127.0.0.1 -U restore -d wavespace >/dev/null 2>&1 && break
  sleep 2
done
docker exec "$db" pg_isready -h 127.0.0.1 -U restore -d wavespace >/dev/null || die "임시 DB 기동 실패"

# 운영 역할이 없는 임시 DB이므로 소유자·권한 정보는 빼고 복원
docker exec -i "$db" pg_restore -U restore -d wavespace --no-owner --no-acl --exit-on-error < "$work/restore.dump"
log "pg_restore 완료"

# 운영 프로필로 Flyway validate·Hibernate validate·readiness 통과 확인. 외부 호출 배치는 끔.
docker run --detach --name "$api" --network "$network" \
  -e SPRING_DATASOURCE_URL="jdbc:postgresql://$db:5432/wavespace" \
  -e SPRING_DATASOURCE_USERNAME=restore -e SPRING_DATASOURCE_PASSWORD="$db_password" \
  -e JWT_SECRET_KEY="$(head -c 48 /dev/urandom | base64 | tr -d '\n')" \
  -e APP_FRONTEND_BASE_URL=https://restore-check.invalid \
  -e APP_CORS_ALLOWED_ORIGIN_PATTERNS=https://restore-check.invalid \
  -e APP_MAIL_PROVIDER=resend -e RESEND_API_KEY=restore-check-only -e APP_MAIL_FROM=restore@restore-check.invalid \
  -e APP_CATALOG_SYNC_ENABLED=false -e APP_SEED_ENABLED=false \
  -e JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65" \
  --health-cmd 'curl -fsS --max-time 5 http://127.0.0.1:8080/actuator/health/readiness' \
  --health-interval 5s --health-retries 3 --health-start-period 180s \
  "$image" >/dev/null

status=starting
for _ in $(seq 1 60); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$api" 2>/dev/null || echo missing)
  [[ $status == starting ]] || break
  sleep 5
done
if [[ $status != healthy ]]; then
  docker logs --tail 80 "$api" >&2 || true
  die "복원한 DB로 백엔드가 정상 기동하지 못함(상태: $status)"
fi

log "백엔드 readiness 통과(이미지: $image)"
docker exec "$db" psql -U restore -d wavespace -v ON_ERROR_STOP=1 -At -c \
  "SELECT 'flyway 최종 버전: ' || max(version::int) FROM flyway_schema_history WHERE success" \
  -c "SELECT 'users: ' || count(*) FROM users" \
  -c "SELECT 'reviews: ' || count(*) FROM reviews" \
  -c "SELECT 'songs: ' || count(*) FROM songs"
log "복원 확인 성공. 임시 컨테이너 정리"
