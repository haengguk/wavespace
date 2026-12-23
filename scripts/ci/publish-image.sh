#!/usr/bin/env bash
# 검증을 마친 이미지를 sha-<커밋> 태그로 발행. 이미 발행한 커밋이면 덮어쓰지 않고 기존 이미지 유지.
#   scripts/ci/publish-image.sh <이미지 저장소> <커밋>      docker login을 먼저 실행
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_registry.sh"

repository=${1:?이미지 저장소를 지정}
tag=sha-${2:?커밋을 지정}

registry_open "$repository"
digest=$(registry_digest "$tag")
if [[ -n $digest ]]; then
  echo "이미 발행한 커밋이라 다시 올리지 않음: $repository@$digest"
  exit 0
fi
docker push --quiet "$repository:$tag"
digest=$(registry_digest "$tag")
[[ -n $digest ]] || die "발행한 이미지를 레지스트리에서 찾지 못함: $tag"
echo "발행 완료: $repository@$digest"
