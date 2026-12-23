#!/usr/bin/env bash
# 운영이 배포한 커밋으로 바뀌고 readiness가 정상이 될 때까지 대기.
#   scripts/ci/confirm-release.sh <API 주소> <커밋>
#   MANUAL_DEPLOY=true           운영자가 직접 배포하는 릴리스. 시간 안에 바뀌지 않으면 실패 대신 경고
# 작업 출력: confirmed(운영에 반영됐는지). 수동 배포가 시간 안에 끝나지 않으면 성공으로 끝나도 false
#   CONFIRM_TIMEOUT_SECONDS      기본 1800
#   CONFIRM_INTERVAL_SECONDS     기본 30
set -euo pipefail

origin=${1:?API 주소를 지정}
expected=${2:?커밋을 지정}
timeout_seconds=${CONFIRM_TIMEOUT_SECONDS:-1800}
interval=${CONFIRM_INTERVAL_SECONDS:-30}
manual=${MANUAL_DEPLOY:-false}

summary() { printf '%s\n' "$*" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
confirmed() { echo "confirmed=$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }

# <경로>   본문과 HTTP 상태를 body, status에 저장. 교체 중의 502와 연결 실패도 정상 흐름이라 오류로 끝내지 않음
fetch() {
  local response
  response=$(curl --silent --max-time 10 --write-out '\n%{http_code}' "$origin$1") || true
  status=${response##*$'\n'}
  body=${response%$'\n'*}
}

observe() {
  fetch /actuator/info
  if [[ $status == 200 && $body =~ ^\{\"revision\":\"([0-9A-Za-z._-]+)\"\}$ ]]; then
    revision=${BASH_REMATCH[1]}
    state="커밋 $revision"
  else
    revision=
    state="응답 HTTP $status"
  fi
  ready=false
  [[ $revision == "$expected" ]] || return 0
  fetch /actuator/health/readiness
  if [[ $status == 200 && $body == '{"status":"UP"}' ]]; then ready=true; else state+=", readiness HTTP $status"; fi
}

[[ $manual != true ]] || echo "VM이 스스로 배포하지 않는 릴리스. 배포 계획 요약의 명령을 VM에서 실행하면 여기서 확인"
last=
while true; do
  observe
  if [[ $state != "$last" ]]; then
    echo "[${SECONDS}초] $state"
    last=$state
  fi
  if [[ $ready == true ]]; then
    echo "운영 반영 확인: $expected"
    summary "**운영 반영 확인**: \`$expected\`, readiness 정상"
    confirmed true
    exit 0
  fi
  ((SECONDS + interval <= timeout_seconds)) || break
  sleep "$interval"
done

if [[ $manual == true && $revision != "$expected" ]]; then
  echo "::warning title=아직 운영에 반영되지 않음::마지막 상태: ${state}. VM에서 수동 배포한 뒤 이 작업만 다시 실행하면 확인"
  summary "**아직 운영에 반영되지 않음**(마지막 상태: $state). 배포 계획 요약의 명령을 VM에서 실행한 뒤 이 작업만 다시 실행하면 확인. 프론트도 그때 배포."
  confirmed false
  exit 0
fi
echo "::error title=운영 반영 실패::기대한 커밋 ${expected}, 마지막 상태: ${state}"
summary "**운영 반영 실패**: 기대한 커밋 \`$expected\`, 마지막 상태: $state"
summary ""
summary "- VM 기록: \`journalctl -u wavespace-deploy.service --since today\`, \`.ops/deploy-history.log\`"
summary "- 새 버전이 뜨지 않았으면 VM이 직전 이미지로 이미 되돌린 상태. 같은 digest는 자동으로 다시 배포하지 않음"
summary "- 02:45~06:00 KST에는 VM이 배포를 미룸. 06:00 이후 이 작업만 다시 실행하면 확인"
exit 1
