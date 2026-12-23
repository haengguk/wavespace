# 운영 화면이 응답하는 커밋을 읽는 함수. source로만 사용.
# shellcheck shell=bash

# <화면 주소>   /version.json의 커밋 출력. 파일이 없으면 Pages가 index.html을 200으로 주므로 내용까지 확인하고, 읽지 못하면 빈 값
pages_revision() {
  local body
  body=$(curl --fail --silent --max-time 10 "$1/version.json" 2>/dev/null) || return 0
  [[ $body =~ ^\{\"revision\":\"([0-9a-f]{40})\"\}$ ]] || return 0
  printf '%s\n' "${BASH_REMATCH[1]}"
}
