#!/usr/bin/env bash
# production 태그가 가리키는 이미지의 커밋을 revision= 으로 출력. 태그가 없으면(첫 배포) 빈 값.
#   scripts/ci/production-commit.sh <이미지 저장소>
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_registry.sh"

registry_open "${1:?이미지 저장소를 지정}"
digest=$(registry_digest production)
revision=
if [[ -n $digest ]]; then
  revision=$(registry_label "$digest" "$revision_label")
else
  echo "production 태그가 없어 첫 배포로 처리" >&2
fi
output "revision=$revision"
