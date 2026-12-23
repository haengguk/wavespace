#!/usr/bin/env bash
# 승인된 이미지로 production 태그를 옮기고, 레지스트리에서 다시 읽은 digest가 같은지 확인.
#   scripts/ci/promote-image.sh <이미지 저장소> <digest>      GITHUB_ACTOR와 GHCR_TOKEN 필요
#   ROLLBACK=true    운영보다 이전 커밋으로 옮기는 것을 허용
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_registry.sh"

repository=${1:?이미지 저장소를 지정}
digest=${2:?digest를 지정}
[[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "digest는 sha256: 뒤에 16진수 64자"

registry_open "$repository" pull,push
previous=$(registry_digest production)

# 늦게 승인하거나 다시 실행한 옛 릴리스가 더 새로운 운영 버전을 덮지 않도록 순서 확인
if [[ -n $previous && ${ROLLBACK:-false} != true ]]; then
  revision=$(registry_label "$digest" "$revision_label")
  previous_revision=$(registry_label "$previous" "$revision_label")
  git merge-base --is-ancestor "$previous_revision" "$revision" 2>/dev/null \
    || die "운영 커밋 ${previous_revision:-알 수 없음} 뒤의 커밋이 아님: ${revision:-알 수 없음}. 되돌리려면 digest를 넣어 수동 실행"
fi

registry_tag "$digest" production
actual=$(registry_digest production)
[[ $actual == "$digest" ]] || die "production이 ${actual:-없음}을 가리킴. 기대값 $digest"

echo "production → $digest"
{
  echo "### production 태그 이동 완료"
  echo
  echo "- 지금: \`$digest\`"
  echo "- 이전: \`${previous:-없음(첫 배포)}\`"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
