#!/usr/bin/env bash
# 배포 요약. 무엇이 나가고, 승인이 필요한지, VM에서 먼저 할 일이 있는지 실행 요약에 기록.
# 작업 출력: deploy(백엔드를 배포할지), review(승인을 받을지), digest,
#           manual(VM이 스스로 배포하지 않아 운영자가 직접 배포하는지),
#           backend_revision(배포가 끝나면 운영에서 응답해야 하는 커밋. 배포가 없으면 지금 production의 커밋)
#   scripts/ci/release-plan.sh <이미지 저장소>
#   ROLLBACK_DIGEST        되돌릴 digest. 있으면 아래 세 값은 쓰지 않음
#   BACKEND_CHANGED, FRONTEND_CHANGED      release-areas.sh 결과
#   ROLLBACK_COMPATIBLE    verify-upgrade.sh 결과. 검사하지 않았으면 빈 값
#   AUTO_DEPLOY_ENABLED    true면 VM의 자동 배포 타이머가 켜져 있음
#   PAGES_DEPLOY_ENABLED   true면 프론트를 이 워크플로가 배포. 아니면 Cloudflare Pages가 main 병합 때 배포
#   PRODUCTION_API_ORIGIN  지금 응답하는 커밋을 확인할 API 주소
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_registry.sh"
source "$(dirname "${BASH_SOURCE[0]}")/_migrations.sh"

cd "$(git rev-parse --show-toplevel)"
repository=${1:?이미지 저장소를 지정}
rollback_digest=${ROLLBACK_DIGEST:-}
# VM의 자동 배포가 운영 파일로 보는 목록과 같아야 함
ops_paths=(compose.prod.yaml scripts/ops deploy)

registry_open "$repository"

if [[ -n $rollback_digest ]]; then
  [[ $rollback_digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "digest는 sha256: 뒤에 16진수 64자"
  digest=$(registry_digest "$rollback_digest")
  [[ -n $digest ]] || die "이 저장소 패키지에 없는 digest: $rollback_digest"
  source_url=$(registry_label "$digest" "$source_label")
  [[ $source_url == "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY" ]] || die "이 저장소에서 만든 이미지가 아님: $digest"
  revision=$(registry_label "$digest" "$revision_label")
  [[ $revision =~ ^[0-9a-f]{40}$ ]] && git merge-base --is-ancestor "$revision" HEAD 2>/dev/null \
    || die "main에 없는 커밋으로 만든 이미지: $digest"
  [[ $(registry_digest "sha-$revision") == "$digest" ]] || die "sha-$revision 태그가 가리키는 이미지가 아님: $digest"
else
  revision=$(git rev-parse HEAD)
  digest=
  if [[ ${BACKEND_CHANGED:-} == true ]]; then
    digest=$(registry_digest "sha-$revision")
    [[ -n $digest ]] || die "발행한 이미지를 찾지 못함: sha-$revision"
  fi
fi

production_digest=$(registry_digest production)
production=
[[ -z $production_digest ]] || production=$(registry_label "$production_digest" "$revision_label")
# 운영 이미지의 커밋을 기록에서 찾지 못하면 비교하지 않고 첫 배포처럼 처리
base=
if [[ $production =~ ^[0-9a-f]{40}$ ]] && git cat-file -e "$production^{commit}" 2>/dev/null; then base=$production; fi
running=$(curl --fail --silent --max-time 10 "${PRODUCTION_API_ORIGIN:-}/actuator/info" 2>/dev/null \
  | sed -nE 's/^\{"revision":"([0-9A-Za-z._-]+)"\}$/\1/p') || true

changed_files() { git -c core.quotePath=false diff --no-renames --name-only "$@"; }
list_files() { sed 's/.*/  - `&`/' <<< "$1"; }

deploy=false
manual=false
[[ -z $digest ]] || deploy=true
ops_files=
if [[ -n $base ]]; then ops_files=$(changed_files "$base" "$revision" -- "${ops_paths[@]}"); fi
# 이미 응답 중인 커밋이면(첫 production 태그 만들기 등) VM에서 할 일이 없음
if [[ $deploy == true && $running != "$revision" ]] \
  && [[ -z $base || -n $ops_files || ${AUTO_DEPLOY_ENABLED:-} != true ]]; then manual=true; fi

# 새 마이그레이션 목록. 되돌릴 때는 반대로 이미 적용돼 남는 마이그레이션
migrations=
if [[ -n $base && -n $rollback_digest ]]; then
  migrations=$(changed_files --diff-filter=A "$revision" "$base" -- "$migration_dir/")
elif [[ -n $base ]]; then
  migrations=$(changed_files --diff-filter=A "$base" "$revision" -- "$migration_dir/")
fi

# 새로 넣거나 바꾼 환경 변수. 되돌릴 때는 이미 있는 변수가 남을 뿐이라 VM에서 할 일이 없음
env_keys=
if [[ -z $rollback_digest && -n $base ]]; then
  env_keys=$(git diff --unified=0 "$base" "$revision" -- .env.example | sed -nE 's/^\+([A-Z][A-Z0-9_]*)=.*/`\1`/p' | paste -sd ' ')
fi

has_risky_migration() {
  local path
  while IFS= read -r path; do
    if [[ -n $path ]] && migration_is_risky "$revision" "$path"; then return 0; fi
  done <<< "$migrations"
  return 1
}

# 운영보다 뒤에 발행했지만 운영에 없는 릴리스의 커밋. GitHub에서 되돌렸거나 배포하지 못한 버전
undeployed_release() {
  local commit found
  while IFS= read -r commit; do
    [[ $commit != "$revision" ]] || continue
    found=$(registry_digest "sha-$commit") || exit 1
    if [[ -n $found ]]; then echo "$commit"; return; fi
  done < <(git rev-list --first-parent --max-count=50 "$base..$revision")
}

# 되돌리기 어렵거나 사람이 할 일이 있을 때만 승인 요청. 이유가 없으면 병합을 승인으로 보고 바로 배포
reviews=()
collect_reviews() {
  local undeployed
  # 이미 응답 중인 커밋이면 태그만 맞추므로 운영이 바뀌지 않음
  [[ $deploy == true && $running != "$revision" ]] || return 0
  [[ $manual == false ]] || reviews+=("VM이 스스로 배포하지 않아 직접 배포해야 함")
  if [[ -z $base ]]; then
    reviews+=("비교할 운영 커밋이 없어 무엇이 바뀌는지 알 수 없음")
    return
  fi
  if [[ -n $running && $running != "$production" ]]; then
    reviews+=("앞선 배포가 아직 운영에 반영되지 않았거나 VM에서 되돌린 상태")
  fi
  if [[ -n $rollback_digest ]]; then
    [[ -z $migrations ]] || reviews+=("되돌릴 버전에 없는 마이그레이션이 이미 적용됨")
    return
  fi
  [[ -z $env_keys ]] || reviews+=("VM에 환경 변수를 먼저 넣어야 함: $env_keys")
  if has_risky_migration; then reviews+=("기존 데이터나 구조를 지우거나 바꾸는 마이그레이션이 있음"); fi
  [[ ${ROLLBACK_COMPATIBLE:-} == true ]] || reviews+=("배포에 실패했을 때 직전 버전으로 되돌릴 수 있는지 확인되지 않음")
  # 되돌린 버전이 다른 변경과 함께 승인 없이 다시 나가는 것 방지
  undeployed=$(undeployed_release)
  [[ -z $undeployed ]] || reviews+=("되돌렸거나 배포하지 못한 버전(\`${undeployed:0:8}\`)의 변경이 다시 나감")
}
collect_reviews
review=false
((${#reviews[@]} == 0)) || review=true

write_states() {
  echo "| | 커밋 | digest |"
  echo "| --- | --- | --- |"
  if [[ $deploy == true ]]; then echo "| 대상 | \`$revision\` | \`$digest\` |"; fi
  if [[ -n $production_digest ]]; then
    echo "| 현재 \`production\`(되돌릴 지점) | \`${production:-알 수 없음}\` | \`$production_digest\` |"
  else
    echo "| 현재 \`production\` | 태그 없음(첫 배포) | |"
  fi
  echo "| 지금 응답하는 커밋 | \`${running:-확인 못 함}\` | |"
  echo
  if [[ -n $production && -n $running && $production != "$running" ]]; then
    echo "**\`production\` 태그와 실제 운영이 다름**: 지난 배포가 VM에 반영되지 않았거나 VM에서 되돌린 상태. 아래 비교는 태그 기준."
    echo
  fi
}

write_manual_reason() {
  if [[ -z $base ]]; then
    echo "- **VM 자동 배포 안 됨 — 수동 배포 필요**: 비교할 운영 커밋이 없어 운영 파일 변경 여부를 알 수 없음"
  elif [[ -n $ops_files ]]; then
    echo "- **VM 자동 배포 안 됨 — 수동 배포 필요**: 운영 파일이 바뀜"
    list_files "$ops_files"
  else
    echo "- **수동 배포 필요**: VM 자동 배포가 아직 켜져 있지 않음"
  fi
}

write_env_changes() {
  [[ -z $env_keys ]] || echo "- **새 환경 변수를 VM \`.env.prod\`에 먼저 넣을 것**: $env_keys"
}

write_migrations() {
  local to=$revision path title="새 마이그레이션"
  if [[ -z $base ]]; then echo "- 마이그레이션: 비교할 운영 커밋이 없어 목록 생략"; return; fi
  if [[ -n $rollback_digest ]]; then to=$base title="이미 적용돼 되돌아가지 않는 마이그레이션"; fi
  if [[ -z $migrations ]]; then echo "- $title 없음"; return; fi
  echo "- $title"
  while IFS= read -r path; do
    if migration_is_risky "$to" "$path"; then
      echo "  - \`${path##*/}\` **기존 데이터나 구조를 지우거나 바꿈. 내용과 백업 확인**"
    else
      echo "  - \`${path##*/}\`"
    fi
  done <<< "$migrations"
}

write_compatibility() {
  if [[ -n $rollback_digest ]]; then
    echo "- 되돌리기는 이미지만 바꾸고 DB는 그대로 둠. 대상 이미지가 지금 스키마에서 뜨는지는 확인하지 않음"
    return
  fi
  case ${ROLLBACK_COMPATIBLE:-} in
    true) echo "- 업그레이드·롤백 호환 확인됨. 새 버전이 정상으로 뜨지 않으면 이전 버전이 계속 응답" ;;
    false) echo "- **직전 버전으로 되돌릴 수 없음**: 새 스키마에서 직전 이미지가 뜨지 않음. 이전 버전을 먼저 끄고 배포하며, 복구 방법은 승인 전에 정할 것" ;;
    *) echo "- 업그레이드·롤백 호환 검사 안 함(비교할 직전 이미지 없음)" ;;
  esac
}

# 커밋 제목은 바깥에서 온 글이라 서식으로 읽히지 않도록 네 칸 들여 쓴 코드로 기록
write_commits() {
  local range=$base..$revision title="나가는 커밋" total
  if [[ -z $base ]]; then return; fi
  if git merge-base --is-ancestor "$revision" "$base"; then range=$revision..$base title="빠지는 커밋"; fi
  total=$(git rev-list --count "$range")
  if ((total == 0)); then return; fi
  echo
  echo "#### $title ${total}개$( ((total <= 50)) || echo ' 중 최근 50개')"
  echo
  git log --max-count=50 --no-decorate --format='    %h %s' "$range"
}

write_command() {
  local options=
  # 새 스키마에서 이전 버전이 요청을 받지 않도록 먼저 끄는 방식. VM 자동 배포는 이 방식을 쓰지 않음
  [[ ${ROLLBACK_COMPATIBLE:-} != false ]] || options="--stop-first "
  echo
  if [[ $manual == true || -n $options ]]; then
    echo "#### 태그가 옮겨진 뒤 VM에서 실행할 명령"
  else
    echo "#### 비상용 수동 배포 명령"
  fi
  echo
  echo '```bash'
  # 되돌릴 때는 운영 파일을 새로 받을 이유가 없음
  if [[ -z $rollback_digest ]]; then echo "cd /opt/wavespace && sudo git pull --ff-only"; else echo "cd /opt/wavespace"; fi
  echo "sudo bash scripts/ops/deploy.sh $options$repository@$digest"
  if [[ -n $options ]]; then echo "sudo rm -f .ops/auto-deploy.hold"; fi
  echo '```'
}

write_frontend() {
  if [[ -z $rollback_digest && ${FRONTEND_CHANGED:-} == true ]]; then
    if [[ ${PAGES_DEPLOY_ENABLED:-} != true ]]; then
      echo "- 프론트 변경 있음. Cloudflare Pages가 main 병합 때 바로 배포하며 백엔드 배포를 기다리지 않음"
    elif [[ $deploy == true ]]; then
      echo "- 프론트 변경 있음. 백엔드가 운영에 반영된 것을 확인한 뒤 배포"
    else
      echo "- 프론트 변경 있음. 승인 없이 바로 배포"
    fi
  elif [[ -z $rollback_digest ]]; then
    echo "- 프론트 변경 없음"
  fi
}

write_review() {
  if [[ $review == false ]]; then
    echo "**승인 없이 바로 배포**"
  else
    echo "**승인 필요**"
    echo
    printf -- '- %s\n' "${reviews[@]}"
  fi
  echo
}

write_plan() {
  if [[ $deploy == false ]]; then
    echo "### 배포할 백엔드 변경 없음"
    echo
    write_states
    write_frontend
    return
  fi
  if [[ -n $rollback_digest ]]; then echo "### 되돌리기 계획"; else echo "### 배포 계획"; fi
  echo
  write_review
  write_states
  if [[ $running == "$revision" ]]; then
    echo "- 대상 커밋이 이미 운영에서 응답 중. \`production\` 태그만 맞춤"
  elif [[ $digest == "$production_digest" ]]; then
    echo "- **\`production\`이 이미 이 이미지를 가리킴**. VM은 태그가 바뀔 때만 배포하므로 다시 배포하지 않음"
  fi
  if [[ $manual == true ]]; then write_manual_reason; fi
  write_env_changes
  write_compatibility
  write_migrations
  write_frontend
  if [[ $review == true ]]; then
    echo
    echo "#### 승인 전 확인"
    echo
    echo "- 지난 새벽 03:00 백업 성공(VM에서 \`systemctl status wavespace-backup.service\`)"
    echo "- 지금이 02:45~06:00 KST가 아님. 이 시간에 승인하면 배포하지 않고 실패"
    if [[ ${ROLLBACK_COMPATIBLE:-} == false ]]; then
      echo "- VM 자동 배포를 멈춤(\`sudo touch /opt/wavespace/.ops/auto-deploy.hold\`). 승인한 뒤 아래 명령으로 직접 배포"
    fi
  fi
  write_command
  write_commits
}

plan=$registry_work/plan.md
write_plan > "$plan"
cat "$plan" >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
output "deploy=$deploy"
output "review=$review"
output "manual=$manual"
output "digest=$digest"
if [[ $deploy == true ]]; then output "backend_revision=$revision"; else output "backend_revision=$production"; fi
