#!/usr/bin/env bash
# 비밀값·DB 덤프·로컬 설정이 Git에 추적되는지 확인. 공개 저장소의 로그에 남으므로 파일 이름만 출력.
#   scripts/ci/check-tracked-files.sh
set -euo pipefail
shopt -s nocasematch

cd "$(git rev-parse --show-toplevel)"

forbidden() {
  local path=$1 name=${1##*/}
  case "$name" in
    .env.example) return 1 ;;
    .env | .env.*) return 0 ;;
    *.mv.db | *.trace.db | *.dump | *.backup | *.age | *.sql.gz) return 0 ;;
    application-local.properties | application-*.local.properties) return 0 ;;
    *.pem | *.key | *.p12 | id_rsa* | id_ed25519*) return 0 ;;
  esac
  [[ $path == data/* ]]
}

found=0
while IFS= read -r -d '' path; do
  if forbidden "$path"; then
    # 파일 이름의 줄바꿈이 워크플로 명령으로 읽히지 않도록 이스케이프
    printf '::error title=추적 금지 파일::%q\n' "$path"
    found=$((found + 1))
  fi
done < <(git ls-files -z)

if ((found > 0)); then
  echo "추적 금지 파일 ${found}개. git rm --cached로 추적을 해제하고, 비밀값이면 값 자체를 교체" >&2
  exit 1
fi
echo "추적 금지 파일 없음"
