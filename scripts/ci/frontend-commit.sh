#!/usr/bin/env bash
# 운영 화면을 빌드한 커밋을 revision= 으로 출력. 알 수 없으면 빈 값이며, 그때는 프론트를 배포 대상으로 봄.
#   scripts/ci/frontend-commit.sh <화면 주소>
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_pages.sh"

revision=$(pages_revision "${1:?화면 주소를 지정}")
[[ -n $revision ]] || echo "운영 화면의 커밋을 알 수 없어 프론트를 배포 대상으로 처리" >&2
printf 'revision=%s\n' "$revision" | tee -a "${GITHUB_OUTPUT:-/dev/null}"
