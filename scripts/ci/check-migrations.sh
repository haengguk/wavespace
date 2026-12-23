#!/usr/bin/env bash
# 운영에 적용된 Flyway 파일의 변경과 잘못된 새 버전 차단. 커밋된 내용(HEAD) 기준.
#   scripts/ci/check-migrations.sh [base]      base 기본값 origin/main(여기 있는 파일은 적용된 것으로 봄)
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
base=${1:-origin/main}
dir=src/main/resources/db/migration
risky='DROP[[:space:]]+TABLE|DROP[[:space:]]+COLUMN|RENAME|TRUNCATE|DELETE[[:space:]]+FROM'

git rev-parse --verify --quiet "$base^{commit}" >/dev/null \
  || { echo "::error::기준 커밋을 찾지 못함: $base"; exit 1; }
merge_base=$(git merge-base "$base" HEAD) \
  || { echo "::error::$base와 공통 조상을 찾지 못함(전체 기록이 필요)"; exit 1; }

failed=0
fail() {
  printf '::error title=%s::%q\n' "$1" "$2"
  failed=1
}

list() {
  git -c core.quotePath=false ls-tree -r --name-only "$1" -- "$dir/"
}

version_of() {
  local name=${1##*/}
  name=${name#V}
  printf '%s' "${name%%__*}"
}

base_files=$(list "$base")
head_files=$(list HEAD)

# base에만 있는 hotfix 파일을 삭제로 오인하지 않도록 삭제·이름 변경은 공통 조상 이후의 변경만 확인
while IFS= read -r path; do
  [[ -n $path ]] && fail "적용된 마이그레이션 삭제·이름 변경" "$path"
done < <(git -c core.quotePath=false diff --no-renames --diff-filter=D --name-only "$merge_base" HEAD -- "$dir/" \
  | grep -Fxf <(printf '%s\n' "$base_files") || true)

while IFS= read -r path; do
  [[ -n $path ]] && fail "적용된 마이그레이션 수정" "$path"
done < <(git -c core.quotePath=false diff --no-renames --diff-filter=MT --name-only "$base" HEAD -- "$dir/")

max=0
while IFS= read -r path; do
  [[ ${path##*/} =~ ^V[0-9]+__ ]] || continue
  version=$(version_of "$path")
  ((10#$version > max)) && max=$((10#$version))
done <<< "$base_files"

new_files=$(comm -13 <(printf '%s\n' "$base_files" | LC_ALL=C sort) <(printf '%s\n' "$head_files" | LC_ALL=C sort))
new_count=0
warnings=()
while IFS= read -r path; do
  [[ -n $path ]] || continue
  new_count=$((new_count + 1))
  name=${path##*/}
  if [[ $name == R__* ]]; then
    fail "반복 마이그레이션(R__)은 쓰지 않음" "$path"
    continue
  fi
  if [[ ! $name =~ ^V[1-9][0-9]*__[a-z0-9_]+\.sql$ ]]; then
    fail "파일 이름은 V<정수>__<소문자_설명>.sql" "$path"
    continue
  fi
  # 운영은 outOfOrder를 쓰지 않아 낮은 번호가 늦게 들어오면 기동 실패
  if ((10#$(version_of "$path") <= max)); then
    fail "새 버전은 ${base}의 최대 버전 V${max}보다 커야 함" "$path"
  fi
  statements=$(git show "HEAD:$path" | sed 's/--.*//')
  if grep -Eiq "$risky" <<< "$statements"; then
    warnings+=("$name")
    printf '::warning title=데이터·구조를 지울 수 있는 마이그레이션::%q\n' "$path"
  fi
done <<< "$new_files"

duplicates=$(while IFS= read -r path; do
  if [[ ${path##*/} =~ ^V[0-9]+__ ]]; then printf '%d\n' "$((10#$(version_of "$path")))"; fi
done <<< "$head_files" | sort -n | uniq -d)
for version in $duplicates; do
  fail "버전 번호 중복" "V${version}"
done

if ((${#warnings[@]} > 0)) && [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  {
    echo "### 마이그레이션 경고"
    echo
    echo "삭제·이름 변경·비우기 문장이 있음. 병합 전에 내용과 백업 확인."
    echo
    printf -- '- `%s`\n' "${warnings[@]}"
  } >> "$GITHUB_STEP_SUMMARY"
fi

((failed == 0)) || exit 1
echo "마이그레이션 검사 통과(${base} 최대 V${max}, 새 파일 ${new_count}개, 경고 ${#warnings[@]}개)"
