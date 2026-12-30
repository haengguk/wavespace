#!/usr/bin/env bash
# 백엔드 무중단 배포. 쉬는 색(blue·green)에 새 버전을 띄우고, 정상이면 프록시 연결을 넘긴 뒤 이전 버전을 종료. DB는 그대로 유지.
#   scripts/ops/deploy.sh ghcr.io/OWNER/wavespace-backend@sha256:<digest>
#   scripts/ops/deploy.sh --rollback        직전 정상 이미지로 복귀
#   scripts/ops/deploy.sh --recreate        지금 이미지로 다시 띄우기(.env.prod를 고친 뒤)
#   --stop-first                             이전 버전을 먼저 종료(새 스키마와 맞지 않는 릴리스). 새 버전이 뜰 때까지 중단
#   --skip-backup                            배포 직전 백업 생략(빈 DB 최초 배포 등)
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

# docker compose exec·run은 표준 입력을 읽으므로, 터미널에 함께 붙여 넣은 다음 명령을 삼키지 않도록 차단
exec < /dev/null

usage() {
  sed -n '2,7p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 2
}

target=
mode=deploy
stop_first=false
skip_backup=false
allow_tag=${WAVESPACE_ALLOW_TAG:-0}
while (( $# )); do
  case "$1" in
    --rollback) mode=rollback ;;
    --recreate) mode=recreate ;;
    --stop-first) stop_first=true ;;
    --skip-backup) skip_backup=true ;;
    -h|--help) usage ;;
    -*) die "알 수 없는 옵션: $1" ;;
    *) [[ -z $target ]] || die "이미지는 하나만 지정"; target=$1 ;;
  esac
  shift
done

[[ -f $COMPOSE_FILE ]] || die "compose.prod.yaml 없음: $COMPOSE_FILE"
[[ -f $ENV_FILE ]] || die ".env.prod 없음: $ENV_FILE"
acquire_lock 0

wait_seconds=${DEPLOY_WAIT_SECONDS:-300}
# 새 버전이 이전 버전 옆에서 뜨는 데 필요한 여유. backend의 mem_limit과 같은 값
min_available_mb=${DEPLOY_MIN_AVAILABLE_MB:-1536}
bind_port=$(read_env_value "$ENV_FILE" WAVESPACE_BIND_PORT)
origin=http://127.0.0.1:${bind_port:-8090}
history_file=$STATE_DIR/deploy-history.log
previous_file=$STATE_DIR/previous-image
deployed_file=$IMAGE_FILE
current=
[[ -f $deployed_file ]] && current=$(current_image)

if [[ $mode != deploy ]]; then
  [[ -z $target ]] || die "--$mode과 이미지를 함께 지정할 수 없음"
  skip_backup=true
fi
case $mode in
  rollback)
    [[ -s $previous_file ]] || die "직전 정상 이미지 기록 없음: $previous_file"
    target=$(<"$previous_file")
    ;;
  recreate)
    [[ -n $current ]] || die "배포된 이미지 기록 없음: $deployed_file"
    target=$current
    ;;
esac
[[ -n $target ]] || usage

# 같은 태그가 다른 이미지를 가리킬 수 있으므로 운영은 digest 고정만 허용. 로컬 리허설만 예외.
if [[ ! $target =~ @sha256:[0-9a-f]{64}$ ]]; then
  [[ $allow_tag == 1 ]] || die "digest(@sha256:...)로 고정한 이미지만 배포 가능: $target"
  log "경고: digest 없는 이미지 사용(WAVESPACE_ALLOW_TAG=1)"
fi

# 요청을 받고 있는 이전 버전과, 새 버전을 띄울 색
active=$(active_color)
[[ -n $active || ! -e $ACTIVE_FILE ]] || die "켜진 색을 읽을 수 없음. 내용 확인 필요: $ACTIVE_FILE"
next=blue
if [[ -n $active ]]; then
  [[ $active == green ]] || next=green
  old=$(service_container "backend-$active")
else
  # 프록시를 도입하기 전의 컨테이너. 8090을 직접 쓰고 있음
  old=$(service_container backend)
fi

if [[ $mode != recreate && $target == "$current" ]]; then
  # 앞선 배포가 이전 버전을 끄기 전에 끊긴 경우 정리
  leftover=$(service_container "backend-$next")
  if [[ -n $active ]] && container_running "$leftover"; then
    log "남아 있던 이전 버전(backend-$next) 종료"
    docker stop "$leftover" >/dev/null
  fi
  log "이미 배포된 이미지: $target"
  exit 0
fi

record() {
  printf '%s\t%s\t%s\t%s\n' "$(date '+%F %T')" "$1" "${current:--}" "$target" >> "$history_file"
}

log "대상 이미지: $target (backend-$next)"
log "현재 이미지: ${current:-(없음)}${active:+ (backend-$active)}"

# 전환이 끝날 때까지 .env.image는 이전 버전 그대로 두고 대상 이미지는 임시 파일로 전달
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
IMAGE_FILE=$work/env.image
write_image "$IMAGE_FILE" "$target" "$next"

# 필수 변수가 빠지면 모든 Compose 명령이 실패해 실행 중인 DB도 없는 것으로 보이고 배포 직전 백업을 건너뜀.
# 그래서 백업 전에 검사.
dc config --quiet || die "Compose 설정 오류(.env.prod의 필수 변수 확인). 백업과 교체를 시작하지 않음"

if [[ $target == *@sha256:* ]]; then
  docker pull --quiet "$target" >/dev/null || die "이미지 pull 실패. 현재 컨테이너는 그대로 유지"
fi
docker image inspect "$target" >/dev/null 2>&1 || die "로컬에 이미지 없음: $target"
image_arch=$(docker image inspect --format '{{.Architecture}}' "$target")
[[ $image_arch == "$(host_arch)" ]] || die "이미지 구조($image_arch)가 서버($(host_arch))와 다름"
# 연결을 넘기는 도중에 받지 않도록 미리 준비
proxy_image=$(dc config --images proxy)
docker image inspect "$proxy_image" >/dev/null 2>&1 || docker pull --quiet "$proxy_image" >/dev/null \
  || die "프록시 이미지 pull 실패. 현재 컨테이너는 그대로 유지"
# nginx.conf 오류는 연결을 넘기기 전에 확인. 자동 배포 유닛의 /tmp는 Docker가 볼 수 없어 .ops 아래 폴더 사용.
precheck=$STATE_DIR/precheck
trap 'rm -rf -- "$work" "$precheck"' EXIT
write_proxy_config "$precheck/proxy" "$next"
STATE_DIR=$precheck dc --progress quiet run --rm --no-deps -T proxy -t -q \
  || die "프록시 설정 오류(deploy/nginx/nginx.conf). 현재 컨테이너는 그대로 유지"

# 메모리가 모자란 채로 두 버전을 함께 띄우면 같은 VM의 Calfit까지 강제 종료될 수 있음
if [[ $stop_first == false ]] && container_running "$old"; then
  available_mb=$(awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo)
  (( available_mb >= min_available_mb )) \
    || die "남은 메모리 ${available_mb}MB로는 두 버전을 함께 띄울 수 없음(${min_available_mb}MB 필요). 현재 버전은 그대로 유지. 급하면 --stop-first"
fi

# 새 Flyway 버전이 스키마를 바꿀 수 있으므로 교체 전에 백업. 빈 DB 최초 배포는 생략.
if [[ $skip_backup == false ]]; then
  if [[ -n $current ]] && postgres_running; then
    log "배포 직전 백업 실행"
    BACKUP_LABEL=predeploy bash "$(dirname "${BASH_SOURCE[0]}")/backup-db.sh" \
      || die "배포 직전 백업 실패. 배포 중단"
  else
    log "실행 중인 DB 없음. 배포 직전 백업 생략"
  fi
fi

mkdir -p "$STATE_DIR"
old_stopped=false
switched=false
old_workers=

stop_old() {
  old_stopped=true
  docker stop "$old" >/dev/null
}

start_old() {
  local deadline=$((SECONDS + wait_seconds))
  docker start "$old" >/dev/null || return 1
  while (( SECONDS < deadline )); do
    [[ $(docker inspect --format '{{.State.Health.Status}}' "$old") != healthy ]] || return 0
    sleep 2
  done
  return 1
}

stop_next() {
  dc stop "backend-$next" >/dev/null 2>&1 || log "경고: 새 버전(backend-$next)을 끄지 못함. 직접 확인 필요"
}

# 프록시가 지금 읽어 들인 설정의 색. 파일 내용과 다를 수 있음
proxy_color() {
  dc exec -T proxy wget -q -T 3 -O - http://127.0.0.1:8081/ 2>/dev/null | sed -n 's/^backend-//p'
}

# 다시 읽는 데 잠깐 걸리므로 기다림
proxy_points_to() {
  local attempt
  for (( attempt = 0; attempt < 15; attempt++ )); do
    [[ $(proxy_color) != "$1" ]] || return 0
    sleep 1
  done
  log "프록시가 backend-$1 설정을 읽지 못함"
  return 1
}

reload_proxy() {
  # 처리 중이던 요청은 이전 워커가 끝까지 맡으므로, 이전 버전을 끄기 전에 이 워커들이 끝났는지 확인
  old_workers=$(dc exec -T proxy pgrep -f 'nginx: worker process') || return 1
  dc exec -T proxy nginx -t -q || return 1
  dc exec -T proxy nginx -s reload || return 1
  proxy_points_to "$1"
}

# $1은 재시도 횟수
ready() {
  curl -fsS --max-time 5 --retry "$1" --retry-delay 1 --retry-all-errors --output /dev/null \
    "$origin/actuator/health/readiness" 2>/dev/null
}

# 터널과 같은 주소로 요청해 새 버전이 응답하는지 확인
served_by_next() {
  local expected attempt
  expected=$(dc exec -T "backend-$next" curl -fsS --max-time 5 http://127.0.0.1:8080/actuator/info) || return 1
  for (( attempt = 0; attempt < 5; attempt++ )); do
    if [[ $(curl -fsS --max-time 5 "$origin/actuator/info" 2>/dev/null) == "$expected" ]] \
      && ready 0; then
      return 0
    fi
    sleep 1
  done
  log "$origin 응답이 새 버전과 다름"
  return 1
}

switch_to_next() {
  switched=true
  [[ -z $active ]] || cp -p "$PROXY_DIR/nginx.conf" "$ACTIVE_FILE" "$work/"
  write_proxy_config "$PROXY_DIR" "$next"
  # 이미 켜져 있으면 그대로 두고, 처음이거나 프록시 정의가 바뀌었을 때만 컨테이너를 만듦
  dc up --detach --no-deps --no-build --pull never --wait --wait-timeout 60 proxy || return 1
  reload_proxy "$next" && served_by_next
}

# 새 버전을 끄고 이전 버전으로 계속. 이전 버전이 켜져 있었다면 중단 없음
give_up() {
  log "$1. 새 버전의 최근 로그:"
  dc logs --no-color --tail 80 "backend-$next" >&2 || true

  if [[ -z $old ]]; then
    stop_next
    if [[ $switched == true ]]; then
      dc rm --stop --force proxy >/dev/null 2>&1 || true
      rm -f -- "$ACTIVE_FILE"
    fi
    record failed-first-deploy
    die "최초 배포 실패. 되돌릴 이전 이미지 없음"
  fi

  log "이전 버전으로 계속: ${current:-알 수 없음}"
  if [[ $switched == true ]]; then
    if [[ -n $active ]]; then
      cp -p "$work/nginx.conf" "$work/active.conf" "$PROXY_DIR/"
    else
      # 이전 컨테이너가 다시 쓸 8090 비우기
      dc rm --stop --force proxy >/dev/null 2>&1 || true
      rm -f -- "$ACTIVE_FILE"
    fi
  fi
  if [[ $old_stopped == true ]]; then
    stop_next
    start_old || rollback_failed
  fi
  if [[ $switched == true && -n $active && $(proxy_color) != "$active" ]]; then
    reload_proxy "$active" || rollback_failed
  fi
  [[ $old_stopped == true ]] || stop_next
  ready 5 || rollback_failed
  record rolled-back
  die "배포 실패, 이전 버전이 계속 응답 중. 새 마이그레이션이 적용됐다면 이전 이미지와 스키마 호환 여부 확인 필요"
}

rollback_failed() {
  record rollback-failed
  die "이전 버전으로 되돌리기도 실패. 배포 직전 백업과 로그를 확인한 뒤 수동 복구 필요"
}

# 이전 버전이 받아 둔 요청이 모두 끝날 때까지 대기. 한도는 nginx.conf의 worker_shutdown_timeout보다 길게
wait_for_requests() {
  local deadline=$((SECONDS + 140))
  while (( SECONDS < deadline )); do
    # shellcheck disable=SC2016,SC2086
    if dc exec -T proxy sh -c 'for pid in "$@"; do [ ! -d "/proc/$pid" ] || exit 1; done' sh $old_workers; then
      return 0
    fi
    sleep 1
  done
  log "경고: 이전 버전이 처리 중인 요청이 끝나지 않았지만 종료"
}

dc up --detach --no-build --pull missing --wait --wait-timeout 300 postgres || die "postgres가 정상 상태가 되지 못함"

if [[ $stop_first == true ]] && container_running "$old"; then
  log "이전 버전을 먼저 종료. 새 버전이 뜰 때까지 API 중단"
  stop_old
fi

log "새 버전 시작: backend-$next"
dc up --detach --no-deps --no-build --pull never --wait --wait-timeout "$wait_seconds" "backend-$next" \
  || give_up "새 버전이 정상 상태가 되지 못함"

if [[ -z $active && $old_stopped == false ]] && container_running "$old"; then
  log "프록시 최초 도입. 이전 컨테이너가 쓰던 포트를 넘기는 동안 잠시 중단"
  stop_old || give_up "이전 컨테이너를 끄지 못함"
fi

log "연결 전환: ${active:+backend-$active → }backend-$next"
switch_to_next || give_up "연결을 새 버전으로 넘기지 못함"

write_image "$deployed_file" "$target" "$next"
# 롤백 배포는 직전 정상 기록을 덮지 않음(문제 이미지가 롤백 대상이 되지 않도록)
if [[ $mode == deploy && -n $current ]]; then
  printf '%s\n' "$current" > "$previous_file"
fi
case $mode in
  deploy) record deployed ;;
  rollback) record rollback ;;
  recreate) record recreated ;;
esac

if [[ $old_stopped == false ]] && container_running "$old"; then
  log "처리 중이던 요청을 기다린 뒤 이전 버전 종료"
  wait_for_requests
  stop_old || log "경고: 이전 버전을 끄지 못함. docker ps로 확인 필요"
fi
# 다시 켜면 프록시와 포트가 겹치므로 삭제. 되돌릴 때는 이미지로 새로 띄움
legacy=$(service_container backend)
[[ -z $legacy ]] || docker rm "$legacy" >/dev/null || log "경고: 이전 방식의 컨테이너를 지우지 못함: $legacy"
log "배포 완료: $target (backend-$next)"
