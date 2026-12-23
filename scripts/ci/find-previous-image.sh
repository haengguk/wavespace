#!/usr/bin/env bash
# 업그레이드 검사의 기준이 될 직전 운영 이미지 찾기. production 태그가 없으면 main에서 가장 최근에 발행한 이미지.
# 못 찾으면 아무것도 출력하지 않고 성공. 레지스트리 오류는 '없음'과 구분해 실패.
#   scripts/ci/find-previous-image.sh <이미지 저장소> [main 커밋]      커밋 기본값 origin/main
set -euo pipefail

repository=${1:?이미지 저장소를 지정}
base=${2:-origin/main}

exists() {
  local output
  output=$(docker manifest inspect "$1" 2>&1 >/dev/null) && return 0
  [[ $output == *"manifest unknown"* || $output == *"no such manifest"* ]] && return 1
  echo "::error::이미지 조회 실패: $1" >&2
  printf '%s\n' "$output" >&2
  exit 1
}

if exists "$repository:production"; then
  echo "$repository:production"
  exit 0
fi
# 프론트만 바뀐 병합에는 이미지가 없어 거슬러 올라가며 확인
commits=$(git rev-list --first-parent --max-count=30 "$base")
for commit in $commits; do
  if exists "$repository:sha-$commit"; then
    echo "$repository:sha-$commit"
    exit 0
  fi
done
