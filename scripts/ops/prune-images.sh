#!/usr/bin/env bash
# 오래된 백엔드 이미지 정리. 현재·직전·그 이전 정상 이미지를 뺀 같은 저장소 이미지만 하나씩 삭제.
# 같은 VM에 Calfit이 있어 docker prune 계열 명령은 쓰지 않음. 지운 이미지는 GHCR에서 digest로 다시 받을 수 있음.
#   scripts/ops/prune-images.sh [--dry-run]
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

dry_run=false
case "${1:-}" in
  '') ;;
  --dry-run) dry_run=true ;;
  *) sed -n '2,4p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac

require_files
acquire_lock 0

current=$(current_image)
[[ $current =~ ^(.+)@sha256:[0-9a-f]{64}$ ]] || die "현재 이미지가 digest로 고정돼 있지 않음: ${current:-없음}"
repository=${BASH_REMATCH[1]}
previous_file=$STATE_DIR/previous-image
history_file=$STATE_DIR/deploy-history.log
KEEP_COUNT=3
keep_ids=()

image_id() { docker image inspect --format '{{.Id}}' "$1" 2>/dev/null; }

is_kept() {
  local id
  for id in "${keep_ids[@]}"; do
    [[ $id != "$1" ]] || return 0
  done
  return 1
}

# 로컬에 없는 이미지면 1 반환
keep() {
  local id
  id=$(image_id "$1") || return 1
  is_kept "$id" || keep_ids+=("$id")
}

keep "$current" || die "현재 이미지를 로컬에서 찾을 수 없음: $current"
if [[ -s $previous_file ]]; then
  keep "$(<"$previous_file")" || log "직전 이미지가 로컬에 없음"
fi
# 이력의 마지막 열이 그때 배포한 이미지. 최근 성공부터 거슬러 올라가며 서로 다른 이미지로 나머지 자리를 채움.
if [[ -f $history_file ]]; then
  while (( ${#keep_ids[@]} < KEEP_COUNT )) && IFS=$'\t' read -r _ result _ image; do
    [[ $result == deployed || $result == rollback ]] || continue
    keep "$image" || true
  done < <(tac "$history_file")
fi

# 다른 저장소 이름이 함께 붙은 이미지는 제외. digest로만 받은 이미지는 --all이 없으면 목록에서 빠질 수 있음.
only_ours() {
  local ref refs
  refs=$(docker image inspect --format '{{range .RepoTags}}{{println .}}{{end}}{{range .RepoDigests}}{{println .}}{{end}}' "$1" \
    2>/dev/null | sed '/^$/d') || return 1
  [[ -n $refs ]] || return 1
  while IFS= read -r ref; do
    [[ $ref == "$repository":* || $ref == "$repository"@* ]] || return 1
  done <<< "$refs"
}

removed=0
while IFS= read -r id; do
  if is_kept "$id" || ! only_ours "$id"; then
    continue
  fi
  if [[ $dry_run == true ]]; then
    log "삭제 대상: $id"
  elif docker image rm "$id" >/dev/null; then
    log "삭제: $id"
  else
    # 컨테이너가 쓰는 이미지는 Docker가 거부. 강제 삭제는 하지 않음.
    log "경고: 삭제하지 못함: $id"
    continue
  fi
  removed=$((removed + 1))
done < <(docker image ls --all --quiet --no-trunc | sort -u)

log "이미지 정리: 유지 ${#keep_ids[@]}개, $([[ $dry_run == true ]] && echo '삭제 대상' || echo '삭제') ${removed}개($repository)"
