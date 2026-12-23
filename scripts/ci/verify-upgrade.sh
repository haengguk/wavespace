#!/usr/bin/env bash
# 업그레이드·롤백 호환: 빈 DB에 직전 이미지 → 새 이미지 → 직전 이미지 순서로 띄워 매번 readiness 확인.
# 마지막이 실패하면 운영에서 deploy.sh의 자동 롤백도 실패. 기동(Hibernate validate)까지만 보며 실행 중 INSERT 오류는 못 잡음.
#   scripts/ci/verify-upgrade.sh <직전 이미지> <새 이미지>
#   ROLLBACK_INCOMPATIBLE=true    롤백 단계의 실패를 경고로 낮춤(PR 라벨 rollback-incompatible, 승인자가 판단하는 release.yml)
# 작업 출력: rollback_compatible(직전 이미지로 되돌릴 수 있는지)
source "$(dirname "${BASH_SOURCE[0]}")/_stack.sh"

previous=${1:?직전 이미지를 지정}
new=${2:?새 이미지를 지정}
use_image "$new"
use_image "$previous"

log "1/3 빈 DB에 직전 이미지 기동: $previous"
start_postgres
start_backend || die "직전 이미지가 빈 DB에서 뜨지 않음"
before=$(flyway_version)

log "2/3 새 이미지로 업그레이드(V${before}부터): $new"
use_image "$new"
start_backend || die "V${before} 스키마에서 새 이미지로 업그레이드 실패"
after=$(flyway_version)

log "3/3 V${after} 스키마에서 직전 이미지 재기동"
use_image "$previous"
if start_backend; then
  echo "rollback_compatible=true" >> "${GITHUB_OUTPUT:-/dev/null}"
  summary "업그레이드·롤백 호환 확인: V${before} → V${after}, 직전 이미지 재기동 성공"
  log "검증 성공: V${before} → V${after}, 직전 이미지로 롤백 가능"
  exit 0
fi

echo "rollback_compatible=false" >> "${GITHUB_OUTPUT:-/dev/null}"
message="V${after} 스키마에서 직전 이미지가 뜨지 않음. 배포에 실패해도 자동 롤백 불가"
if [[ ${ROLLBACK_INCOMPATIBLE:-false} == true ]]; then
  echo "::warning title=자동 롤백 불가::${message}"
  summary "**자동 롤백 불가**: ${message}"
  exit 0
fi
echo "::error title=롤백 호환 실패::${message}"
summary "**롤백 호환 실패**: ${message}. 의도한 변경이면 PR에 라벨 \`rollback-incompatible\`을 붙이고 이 작업을 다시 실행."
exit 1
