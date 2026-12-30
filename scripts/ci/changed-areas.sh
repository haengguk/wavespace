#!/usr/bin/env bash
# 바뀐 파일로 돌릴 검사 판정. backend=·frontend= 두 줄을 출력하고 CI에서는 작업 출력으로도 기록.
#   scripts/ci/changed-areas.sh <base>      base가 비었거나 없는 커밋이면 모두 실행
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
base=${1:-}
backend=false
frontend=false

if [[ -z $base ]] || ! git merge-base "$base" HEAD >/dev/null 2>&1; then
  echo "비교할 커밋이 없어 모든 검사 실행" >&2
  backend=true
  frontend=true
else
  # 다른 영역으로 옮긴 파일도 양쪽 검사를 받도록 이름 변경을 삭제·추가로 취급
  while IFS= read -r -d '' path; do
    case "$path" in
      .github/workflows/*) backend=true; frontend=true ;;
      src/* | gradle/* | scripts/* | build.gradle | settings.gradle | gradlew) backend=true ;;
      Dockerfile | .dockerignore | compose.prod.yaml | deploy/nginx/*) backend=true ;;
      frontend/*) frontend=true ;;
    esac
  done < <(git diff -z --no-renames --name-only "$base...HEAD")
fi

printf 'backend=%s\nfrontend=%s\n' "$backend" "$frontend" | tee -a "${GITHUB_OUTPUT:-/dev/null}"
