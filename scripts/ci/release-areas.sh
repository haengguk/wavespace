#!/usr/bin/env bash
# 운영과 비교해 배포할 영역 판정. backend=·frontend= 두 줄을 출력하고 CI에서는 작업 출력으로도 기록.
#   scripts/ci/release-areas.sh <운영 백엔드 커밋> <운영 프론트 커밋>      비었거나 없는 커밋이면 배포 대상으로 봄
# 검사할 영역을 고르는 changed-areas.sh와 달리, 테스트·CI 파일만 바뀌면 배포하지 않음.
# 백엔드는 배포할 때마다 API가 잠시 끊기므로 같은 프로그램을 다시 올리지 않기 위한 구분.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# 이미지에 들어가는 파일과 VM이 쓰는 운영 파일
backend_paths=(src/main gradle build.gradle settings.gradle gradlew Dockerfile .dockerignore compose.prod.yaml scripts/ops deploy)
frontend_paths=(frontend)

# <운영 커밋> <경로...>
changed_since() {
  local base=$1 status=0
  shift
  [[ $base =~ ^[0-9a-f]{40}$ ]] && git cat-file -e "$base^{commit}" 2>/dev/null || { echo true; return; }
  git diff --quiet --no-renames "$base" HEAD -- "$@" || status=$?
  case $status in
    0) echo false ;;
    1) echo true ;;
    *) echo "::error::운영 커밋과 비교하지 못함: $base" >&2; return 1 ;;
  esac
}

backend=$(changed_since "${1:-}" "${backend_paths[@]}")
frontend=$(changed_since "${2:-}" "${frontend_paths[@]}")
printf 'backend=%s\nfrontend=%s\n' "$backend" "$frontend" | tee -a "${GITHUB_OUTPUT:-/dev/null}"
