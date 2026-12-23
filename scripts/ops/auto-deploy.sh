#!/usr/bin/env bash
# GHCR의 production 태그가 바뀌었을 때만 deploy.sh 실행. wavespace-deploy.timer가 5분마다 호출.
#   scripts/ops/auto-deploy.sh               태그 확인 후 필요하면 배포
#   scripts/ops/auto-deploy.sh --mark-seen   지금 태그를 처리한 것으로 기록만 함(설치 직후, 릴리스 건너뛰기)
# 설정: /etc/wavespace/deploy.env (deploy/auto-deploy/deploy.env.example 참고). 없으면 꺼진 상태.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

usage() {
  sed -n '2,5p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 2
}

mark_only=false
case "${1:-}" in
  '') ;;
  --mark-seen) mark_only=true ;;
  *) usage ;;
esac

config=${WAVESPACE_DEPLOY_CONFIG:-/etc/wavespace/deploy.env}
if [[ -f $config ]]; then
  # shellcheck disable=SC1090
  source "$config"
fi

AUTO_DEPLOY_ENABLED=${AUTO_DEPLOY_ENABLED:-false}
AUTO_DEPLOY_IMAGE=${AUTO_DEPLOY_IMAGE:-ghcr.io/haengguk/wavespace-backend}
AUTO_DEPLOY_TAG=${AUTO_DEPLOY_TAG:-production}
AUTO_DEPLOY_BLACKOUT=${AUTO_DEPLOY_BLACKOUT:-02:45-06:00}
AUTO_DEPLOY_SOURCE=${AUTO_DEPLOY_SOURCE:-https://github.com/haengguk/wavespace}
DEPLOY_PING_URL=${DEPLOY_PING_URL:-}
CALFIT_HEALTH_URL=${CALFIT_HEALTH_URL:-}

script_dir=$(dirname "${BASH_SOURCE[0]}")
seen_file=$STATE_DIR/production-seen
hold_file=$STATE_DIR/auto-deploy.hold
# 자동 적용하지 않고 운영자가 git pull로 반영하는 파일
ops_paths=(compose.prod.yaml scripts/ops deploy)
digest=

# 감시 주소를 아는 사람은 신호를 위조할 수 있으므로 로그에는 주소를 남기지 않음
notify() {
  [[ -n $DEPLOY_PING_URL ]] || return 0
  curl -fsS --max-time 10 --retry 3 "${DEPLOY_PING_URL%/}$1" >/dev/null || log "경고: 배포 결과 신호 전송 실패"
}

# 바뀐 태그를 확인한 뒤 배포하지 못한 경우. production-seen을 기록하지 않았다면 다음 주기에 다시 시도.
fail() {
  notify /fail
  die "$*"
}

in_blackout() {
  local clock='([01][0-9]|2[0-3]):[0-5][0-9]' now start end
  [[ $AUTO_DEPLOY_BLACKOUT =~ ^$clock-$clock$ ]] || die "AUTO_DEPLOY_BLACKOUT 형식 오류(예: 02:45-06:00)"
  start=${AUTO_DEPLOY_BLACKOUT%-*}
  end=${AUTO_DEPLOY_BLACKOUT#*-}
  # 서버 시간대나 tzdata 설치 여부와 무관하게 한국 시간으로 비교
  now=$(TZ=KST-9 date '+%H:%M') || die "현재 시각을 읽을 수 없음"
  if [[ $start < $end ]]; then
    [[ ! $now < $start && $now < $end ]]
  else
    [[ ! $now < $start || $now < $end ]]
  fi
}

# 태그가 가리키는 digest를 이미지 다운로드 없이 조회. 잠시 뒤 풀릴 오류는 1을 반환하고, 설정·권한 문제는 바로 중단.
lookup_digest() {
  local registry=${AUTO_DEPLOY_IMAGE%%/*} repository=${AUTO_DEPLOY_IMAGE#*/} scheme=https token='' response status
  local -a headers=(
    -H 'Accept: application/vnd.oci.image.index.v1+json'
    -H 'Accept: application/vnd.docker.distribution.manifest.list.v2+json'
    -H 'Accept: application/vnd.oci.image.manifest.v1+json'
    -H 'Accept: application/vnd.docker.distribution.manifest.v2+json'
  )
  case $registry in
    ghcr.io)
      # 공개 패키지도 토큰이 있어야 조회 가능. 저장소에 권한이 없으면 아래 조회가 401·403으로 끝남.
      response=$(curl -sS --max-time 20 --retry 2 "https://ghcr.io/token?scope=repository:$repository:pull") || return 1
      token=$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' <<< "$response")
      headers+=(-H "Authorization: Bearer $token")
      ;;
    # Docker도 HTTP를 허용하는 리허설용 로컬 레지스트리
    localhost:* | 127.0.0.1:*) scheme=http ;;
  esac
  response=$(curl -sS --head --output /dev/null --max-time 20 --retry 2 "${headers[@]}" \
    --write-out '%{http_code} %header{docker-content-digest}' \
    "$scheme://$registry/v2/$repository/manifests/$AUTO_DEPLOY_TAG") || return 1
  status=${response%% *}
  digest=${response#* }
  case $status in
    200) ;;
    429 | 5??) log "레지스트리 응답 HTTP $status"; return 1 ;;
    *) die "태그 조회 실패(HTTP $status): $AUTO_DEPLOY_IMAGE:$AUTO_DEPLOY_TAG" ;;
  esac
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "레지스트리가 올바른 digest를 주지 않음"
}

already_seen() {
  [[ -f $seen_file && $(<"$seen_file") == "$digest" ]]
}

mark_seen() {
  local tmp
  mkdir -p "$STATE_DIR"
  tmp=$(mktemp "$seen_file.XXXXXX")
  printf '%s\n' "$digest" > "$tmp"
  mv -f "$tmp" "$seen_file"
}

if [[ $mark_only == true ]]; then
  lookup_digest || die "레지스트리를 확인하지 못함"
  mark_seen
  log "처리한 것으로 기록(배포하지 않음): $AUTO_DEPLOY_TAG $digest"
  exit 0
fi

if [[ $AUTO_DEPLOY_ENABLED != true ]]; then
  log "자동 배포 꺼짐(AUTO_DEPLOY_ENABLED)"
  exit 0
fi
if [[ -e $hold_file ]]; then
  log "보류 파일이 있어 배포하지 않음: $hold_file"
  exit 0
fi
if in_blackout; then
  log "금지 시간대($AUTO_DEPLOY_BLACKOUT KST)라 배포하지 않음"
  exit 0
fi
# 최초 배포는 수동. .env.image가 없으면 여기서 중단.
require_files

if ! lookup_digest; then
  log "레지스트리를 확인하지 못함. 다음 주기에 다시 확인"
  exit 0
fi
# 지금 배포된 이미지가 아니라 마지막으로 처리한 태그와 비교. 운영자의 수동 배포와 롤백을 되돌리지 않기 위한 기준.
if already_seen; then
  log "$AUTO_DEPLOY_TAG 태그 변화 없음: $digest"
  exit 0
fi

if ! try_lock 0; then
  log "다른 배포·백업 작업이 실행 중. 다음 주기에 다시 확인"
  exit 0
fi
# 조회와 잠금 사이에 다른 실행이 같은 digest를 처리한 경우의 중복 배포 방지
if already_seen; then
  exit 0
fi

image=$AUTO_DEPLOY_IMAGE@$digest
log "새 배포 대상: $image"
timeout 300 docker pull --quiet "$image" >/dev/null || fail "이미지 pull 실패. 다음 주기에 다시 시도"

label() {
  docker image inspect --format "{{index .Config.Labels \"org.opencontainers.image.$1\"}}" "$image"
}
image_source=$(label source) || fail "이미지 라벨을 읽을 수 없음"
revision=$(label revision) || fail "이미지 라벨을 읽을 수 없음"
[[ $image_source == "$AUTO_DEPLOY_SOURCE" ]] || fail "이미지의 저장소 라벨이 다름: ${image_source:-없음}"
[[ $revision =~ ^[0-9a-f]{40}$ ]] || fail "이미지의 커밋 라벨이 올바르지 않음: ${revision:-없음}"

# 자동 정리는 배경에서 돌며 배포 잠금을 물고 있을 수 있어 끔
GIT_TERMINAL_PROMPT=0 timeout 60 git -C "$WAVESPACE_ROOT" fetch --quiet --no-tags --no-auto-maintenance \
  origin +refs/heads/main:refs/remotes/origin/main || fail "main 확인 실패(git fetch). 다음 주기에 다시 시도"
git -C "$WAVESPACE_ROOT" merge-base --is-ancestor "$revision" refs/remotes/origin/main 2>/dev/null \
  || fail "main에 없는 커밋으로 만든 이미지: $revision"

# HEAD가 아니라 실제로 실행될 작업 트리와 비교. 서버에서 직접 고친 파일이 있어도 배포하지 않음.
changed=$(git -C "$WAVESPACE_ROOT" diff --name-only "$revision" -- "${ops_paths[@]}") || fail "운영 파일 비교 실패"
if [[ -n $changed ]]; then
  mark_seen
  fail "운영 파일이 커밋 $revision 과 달라 수동 배포 필요: ${changed//$'\n'/, }"
fi

if [[ -e $hold_file ]]; then
  log "준비하는 동안 보류 파일이 생겨 배포하지 않음"
  exit 0
fi

# 실패한 이미지를 5분마다 다시 배포하지 않도록 결과와 상관없이 먼저 기록
mark_seen
log "자동 배포 시작: 커밋 $revision"
status=0
bash "$script_dir/deploy.sh" "$image" || status=$?
if (( status == 0 )); then
  log "자동 배포 성공: 커밋 $revision"
  notify ''
  bash "$script_dir/prune-images.sh" || log "경고: 이미지 정리 실패"
else
  log "자동 배포 실패(종료 코드 $status). 같은 이미지는 다시 배포하지 않음: $digest" >&2
  notify /fail
fi

# 같은 VM의 Calfit은 읽기만 하고, 이상이 있어도 롤백하지 않음
if [[ -n $CALFIT_HEALTH_URL ]]; then
  if curl -fsS --max-time 10 --retry 2 "$CALFIT_HEALTH_URL" >/dev/null; then
    log "Calfit 헬스체크 정상"
  else
    log "경고: Calfit 헬스체크 실패. 직접 확인 필요"
  fi
fi
exit "$status"
