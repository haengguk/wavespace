#!/usr/bin/env bash
# 이미지 검증: compose.prod.yaml 그대로 빈 PostgreSQL에 띄워 Flyway 전체 적용, Hibernate validate,
# readiness, 배포 커밋 표시, 프록시 경유 응답, 앱 계정 권한, 비루트 실행, 로컬 비밀값 미포함을 확인. 운영 VM이 아닌 CI·로컬에서만 실행.
#   scripts/ci/verify-image.sh <이미지> [기대 커밋]    기대 커밋은 빌드할 때 넘긴 REVISION
source "$(dirname "${BASH_SOURCE[0]}")/_stack.sh"

image=${1:?검증할 이미지를 지정}
expected_revision=${2:-}

use_image "$image"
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

log "빈 DB로 기동"
start_postgres
start_backend || die "컨테이너가 정상 상태가 되지 못함"

version=$(flyway_version)
expected=$(find "$root/src/main/resources/db/migration" -name 'V*__*.sql' | sed -E 's/.*\/V([0-9]+)__.*/\1/' | sort -n | tail -n 1)
[[ $version == "$expected" ]] || die "Flyway 최종 버전 $version, 기대값 $expected"
log "Flyway V$version 적용 확인"

super=$(psql -c "SELECT rolsuper FROM pg_roles WHERE rolname = 'wavespace_app'")
[[ $super == f ]] || die "앱 계정이 슈퍼유저임"
owner=$(psql -c "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = 'wavespace'")
[[ $owner == wavespace_app ]] || die "DB 소유자가 앱 계정이 아님: $owner"
log "앱 계정 권한 확인(슈퍼유저 아님, DB 소유자)"

# 상세 구성 요소 없이 상태만 응답하는지 확인
readiness=$(dc exec -T "$backend" curl -fsS http://127.0.0.1:8080/actuator/health/readiness)
[[ $readiness == '{"status":"UP"}' ]] || die "readiness 응답이 예상과 다름: $readiness"
log "readiness 확인: $readiness"

# 공개되는 값이 커밋 하나뿐인지, 빌드할 때 넘긴 커밋과 같은지 확인
info=$(dc exec -T "$backend" curl -fsS http://127.0.0.1:8080/actuator/info)
[[ $info =~ ^\{\"revision\":\"([0-9A-Za-z._-]+)\"\}$ ]] || die "info 응답이 예상과 다름: $info"
revision=${BASH_REMATCH[1]}
[[ -z $expected_revision || $revision == "$expected_revision" ]] \
  || die "표시된 커밋 $revision, 기대값 $expected_revision"
log "배포 커밋 표시 확인: $revision"

# 운영에서는 모든 요청이 프록시를 거침
start_proxy || die "프록시가 정상 상태가 되지 못함"
origin=http://127.0.0.1:$port
[[ $(curl -fsS --max-time 10 "$origin/actuator/info") == "$info" ]] || die "프록시를 거친 응답이 다름"
# nginx의 본문 한도(기본 1MB)가 앱의 업로드 한도(2MB)보다 낮으면 앱에 닿기 전에 413으로 거절됨. 로그인하지 않은 요청이라 앱은 401.
head -c 1900000 /dev/zero > "$work/upload.bin"
uploaded=$(curl -sS --max-time 30 --output /dev/null --write-out '%{http_code}' \
  --form "file=@$work/upload.bin" "$origin/api/users/me/avatar")
[[ $uploaded == 401 ]] || die "1.9MB 업로드가 앱까지 전달되지 않음: HTTP $uploaded"
log "프록시 경유 응답과 업로드 전달 확인"
log "검증 성공: $image"
