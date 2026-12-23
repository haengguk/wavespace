# 마이그레이션 검사와 배포 요약이 함께 쓰는 위험 문장 판정. source로만 사용.
# shellcheck shell=bash

migration_dir=src/main/resources/db/migration

# <커밋> <경로>   주석을 뺀 내용에 삭제·이름 변경·비우기 문장이 있으면 성공
migration_is_risky() {
  local statements
  statements=$(git show "$1:$2" | sed 's/--.*//') || { echo "::error::마이그레이션을 읽지 못함: $2" >&2; exit 1; }
  grep -Eiq 'DROP[[:space:]]+TABLE|DROP[[:space:]]+COLUMN|RENAME|TRUNCATE|DELETE[[:space:]]+FROM' <<< "$statements"
}
