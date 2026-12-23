#!/usr/bin/env bash
# 백엔드 이미지 교체 배포. DB 컨테이너와 볼륨은 유지하고 backend만 교체.
#   scripts/ops/deploy.sh ghcr.io/OWNER/wavespace-backend@sha256:<digest>
#   scripts/ops/deploy.sh --rollback        직전 정상 이미지로 복귀
#   --skip-backup                            배포 직전 백업 생략(빈 DB 최초 배포 등)
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

usage() {
  sed -n '2,5p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 2
}

target=
rollback=false
skip_backup=false
allow_tag=${WAVESPACE_ALLOW_TAG:-0}
while (( $# )); do
  case "$1" in
    --rollback) rollback=true ;;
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

history_file=$STATE_DIR/deploy-history.log
previous_file=$STATE_DIR/previous-image
current=
[[ -f $IMAGE_FILE ]] && current=$(current_image)

if [[ $rollback == true ]]; then
  [[ -z $target ]] || die "--rollback과 이미지를 함께 지정할 수 없음"
  [[ -s $previous_file ]] || die "직전 정상 이미지 기록 없음: $previous_file"
  target=$(<"$previous_file")
  skip_backup=true
fi
[[ -n $target ]] || usage

# 같은 태그가 다른 이미지를 가리킬 수 있으므로 운영은 digest 고정만 허용. 로컬 리허설만 예외.
if [[ ! $target =~ @sha256:[0-9a-f]{64}$ ]]; then
  [[ $allow_tag == 1 ]] || die "digest(@sha256:...)로 고정한 이미지만 배포 가능: $target"
  log "경고: digest 없는 이미지 사용(WAVESPACE_ALLOW_TAG=1)"
fi
[[ $target != "$current" ]] || { log "이미 배포된 이미지: $target"; exit 0; }

record() {
  printf '%s\t%s\t%s\t%s\n' "$(date '+%F %T')" "$1" "${current:--}" "$target" >> "$history_file"
}

log "대상 이미지: $target"
log "현재 이미지: ${current:-(없음)}"

# 필수 변수가 빠지면 모든 Compose 명령이 실패해 실행 중인 DB도 없는 것으로 보이고 배포 직전 백업을 건너뜀.
# 그래서 백업 전에 검사. 최초 배포에는 .env.image가 없으므로 대상 이미지를 임시 파일로 전달.
check_compose() {
  local candidate status=0
  candidate=$(mktemp)
  printf 'BACKEND_IMAGE=%s\n' "$target" > "$candidate"
  (IMAGE_FILE=$candidate; dc config --quiet) || status=$?
  rm -f -- "$candidate"
  return "$status"
}
check_compose || die "Compose 설정 오류(.env.prod의 필수 변수 확인). 백업과 교체를 시작하지 않음"

if [[ $target == *@sha256:* ]]; then
  docker pull --quiet "$target" >/dev/null || die "이미지 pull 실패. 현재 컨테이너는 그대로 유지"
fi
docker image inspect "$target" >/dev/null 2>&1 || die "로컬에 이미지 없음: $target"
image_arch=$(docker image inspect --format '{{.Architecture}}' "$target")
[[ $image_arch == "$(host_arch)" ]] || die "이미지 구조($image_arch)가 서버($(host_arch))와 다름"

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
write_image "$target"

log "postgres 확인 및 backend 교체"
if dc up --detach --no-build --pull missing --wait --wait-timeout 300 postgres \
  && dc up --detach --no-deps --no-build --pull never --wait --wait-timeout "${DEPLOY_WAIT_SECONDS:-300}" backend; then
  # 롤백 배포는 직전 정상 기록을 덮지 않음(문제 이미지가 롤백 대상이 되지 않도록)
  if [[ $rollback == false && -n $current ]]; then
    printf '%s\n' "$current" > "$previous_file"
  fi
  record "$([[ $rollback == true ]] && echo rollback || echo deployed)"
  log "배포 완료: $target"
  exit 0
fi

log "backend가 정상 상태가 되지 못함. 최근 로그:"
dc logs --no-color --tail 80 backend >&2 || true

if [[ -z $current ]]; then
  record failed-first-deploy
  die "최초 배포 실패. 되돌릴 이전 이미지 없음"
fi

log "이전 이미지로 롤백: $current"
write_image "$current"
if dc up --detach --no-deps --no-build --pull never --wait --wait-timeout "${DEPLOY_WAIT_SECONDS:-300}" backend; then
  record rolled-back
  die "배포 실패, 이전 이미지로 롤백 완료. 새 마이그레이션이 적용됐다면 이전 이미지와 스키마 호환 여부 확인 필요"
fi
record rollback-failed
die "롤백도 실패. 배포 직전 백업과 로그를 확인한 뒤 수동 복구 필요"
