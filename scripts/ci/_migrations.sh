# 마이그레이션 검사와 배포 요약이 함께 쓰는 위험 문장 판정. source로만 사용.
# shellcheck shell=bash

migration_dir=src/main/resources/db/migration

# <커밋> <경로>   기존 데이터나 구조를 지우거나 바꾸는 문장이 있으면 성공. 이미지를 되돌려도 돌아오지 않는 변경.
# 배포에 승인을 받을지 정하는 기준이라, 줄을 나눠 쓴 문장과 COLUMN을 생략한 DROP까지 포함.
# 제약·인덱스·기본값 삭제는 데이터가 남으므로 제외. upsert(DO UPDATE SET)도 테이블 이름이 없어 제외됨
migration_is_risky() {
  local statements s='[[:space:]]+' name='[^[:space:]]+'
  statements=$(git show "$1:$2" | sed 's/--.*//' | tr '\r\n' '  ') \
    || { echo "::error::마이그레이션을 읽지 못함: $2" >&2; exit 1; }
  statements=$(sed -E "s/DROP${s}(CONSTRAINT|INDEX|DEFAULT|NOT${s}NULL)//Ig" <<< "$statements")
  grep -Eiq "\\b(DROP|RENAME|TRUNCATE|DELETE${s}FROM)\\b|\\bUPDATE${s}(ONLY${s})?${name}(${s}(AS${s})?${name})?${s}SET\\b|\\bALTER${s}(COLUMN${s})?${name}${s}(SET${s}DATA${s})?TYPE\\b" \
    <<< "$statements"
}
