#!/usr/bin/env bash
# Cloudflare Pages에 배포를 요청하고, 운영 화면이 이 커밋으로 바뀌어 열릴 때까지 대기.
#   scripts/ci/deploy-pages.sh <화면 주소>      지금 체크아웃한 커밋을 배포
#   PAGES_DEPLOY_HOOK_URL      main의 deploy hook 주소. 주소만 알면 배포할 수 있으므로 비밀값
#   PAGES_TIMEOUT_SECONDS      기본 1200
#   PAGES_INTERVAL_SECONDS     기본 15
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_pages.sh"

cd "$(git rev-parse --show-toplevel)"
site=${1:?화면 주소를 지정}
timeout_seconds=${PAGES_TIMEOUT_SECONDS:-1200}
interval=${PAGES_INTERVAL_SECONDS:-15}
expected=$(git rev-parse HEAD)

summary() { printf '%s\n' "$*" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
fail() {
  echo "::error title=$1::$2"
  summary "**$1**: $2"
  exit 1
}

# 주소가 프로세스 목록과 로그에 보이지 않도록 표준 입력으로 전달
request_deploy() {
  local response status
  [[ -n ${PAGES_DEPLOY_HOOK_URL:-} ]] || fail "프론트 배포 실패" "pages 환경에 PAGES_DEPLOY_HOOK_URL 비밀값이 없음"
  # 같은 요청이 두 번 가면 빌드도 두 번 돌므로 자동 재시도 안 함
  response=$(curl --config - --silent --max-time 60 --request POST --write-out '\n%{http_code}' \
    <<< "url = \"$PAGES_DEPLOY_HOOK_URL\"" 2>/dev/null) || true
  status=${response##*$'\n'}
  [[ $status == 200 ]] && jq -e '.success == true' <<< "${response%$'\n'*}" >/dev/null 2>&1 \
    || fail "프론트 배포 실패" "Cloudflare Pages가 배포 요청을 받지 않음(HTTP ${status:-응답 없음})"
  echo "Cloudflare Pages에 배포 요청"
}

# 첫 화면이 부르는 스크립트가 실제로 열리는지 확인. 브라우저처럼 Origin을 붙여야 같은 캐시를 봄
entry_opens() {
  local entry type
  entry=$(curl --fail --silent --max-time 10 "$site/" 2>/dev/null | grep -oE '/assets/index-[0-9A-Za-z_-]+\.js' | head -n 1) || return 1
  type=$(curl --fail --silent --max-time 20 --output /dev/null --header "Origin: $site" \
    --write-out '%{content_type}' "$site$entry" 2>/dev/null) || return 1
  [[ $type == *javascript* ]]
}

# deploy hook은 커밋을 고를 수 없고 main의 최신 커밋을 빌드.
# 그사이 병합된 화면이 아직 배포하지 않은 백엔드보다 먼저 나가지 않도록 최신 커밋의 릴리스만 배포
latest=$(git ls-remote origin refs/heads/main | cut -f 1) || true
[[ $latest =~ ^[0-9a-f]{40}$ ]] || fail "프론트 배포 실패" "main의 최신 커밋을 읽지 못함"
if [[ $latest != "$expected" ]]; then
  echo "::notice title=프론트 배포 건너뜀::main에 더 새로운 커밋 ${latest:0:8}이 있어 그 릴리스가 함께 배포"
  summary "**프론트 배포 건너뜀**: main에 더 새로운 커밋 \`${latest:0:8}\`이 있어 그 릴리스가 함께 배포"
  exit 0
fi

# <커밋>   이 커밋이거나 이 커밋을 포함한 더 새로운 커밋이면 성공. 요청 직후 main이 움직이면 더 새로운 커밋이 빌드됨
includes_expected() {
  [[ $1 != "$expected" ]] || return 0
  [[ -n $1 ]] && git fetch --quiet origin main 2>/dev/null && git merge-base --is-ancestor "$expected" "$1" 2>/dev/null
}

# 이 작업만 다시 실행했을 때 이미 나간 커밋을 또 빌드하지 않음
[[ $(pages_revision "$site") == "$expected" ]] || request_deploy
SECONDS=0
last=
while true; do
  revision=$(pages_revision "$site")
  if ! includes_expected "$revision"; then
    state="커밋 ${revision:-알 수 없음}"
  elif entry_opens; then
    echo "프론트 반영 확인: $revision"
    summary "**프론트 반영 확인**: \`$revision\`, 첫 화면 스크립트 정상"
    exit 0
  else
    state="커밋은 바뀌었지만 첫 화면 스크립트가 열리지 않음"
  fi
  if [[ $state != "$last" ]]; then
    echo "[${SECONDS}초] $state"
    last=$state
  fi
  ((SECONDS + interval <= timeout_seconds)) || break
  sleep "$interval"
done

summary "- Cloudflare 대시보드 → 프로젝트 → Deployments에서 빌드 기록 확인"
summary "- 고친 뒤 이 작업만 다시 실행. 급하면 같은 화면에서 직접 배포"
fail "프론트 반영 실패" "기대한 커밋 ${expected}, 마지막 상태: ${state}"
