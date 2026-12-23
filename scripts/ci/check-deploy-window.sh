#!/usr/bin/env bash
# 배포 금지 시간대(02:45~06:00 KST)면 실패. DB 백업, 새벽 배치, 같은 VM의 Calfit 백업과 겹침 방지.
# VM의 자동 배포도 같은 시간대를 따로 확인하므로 한쪽만 바꾸지 않음.
#   scripts/ci/check-deploy-window.sh [HH:MM]      기본값은 지금 한국 시각
set -euo pipefail

# 시간대 데이터가 없는 환경에서도 맞도록 지역 이름 대신 UTC와의 차이로 지정
now=${1:-$(TZ=KST-9 date +%H:%M)}
[[ $now =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || { echo "시각은 HH:MM: $now" >&2; exit 2; }

minutes=$((10#${now%:*} * 60 + 10#${now#*:}))
if ((minutes >= 2 * 60 + 45 && minutes < 6 * 60)); then
  message="지금 ${now} KST는 배포 금지 시간대(02:45~06:00). 06:00 이후 실패한 작업을 다시 실행하고 다시 승인"
  echo "::error title=배포 금지 시간대::${message}"
  printf '**배포하지 않음**: %s.\n' "$message" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  exit 1
fi
echo "배포 가능한 시각: ${now} KST"
