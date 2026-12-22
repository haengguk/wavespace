#!/usr/bin/env bash
# PostgreSQL 백업: pg_dump(custom) → 목록 검증 → age 암호화 → SHA-256 → 로컬 보관 → R2 업로드·재검증.
# 설정: /etc/wavespace/backup.env (deploy/backup/backup.env.example 참고). 없으면 로컬 보관만 수행.
# 평문 덤프는 검증·암호화 동안만 디스크에 두고 바로 삭제. 복호화 키(age 개인키)는 서버에 두지 않음.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

config=${WAVESPACE_BACKUP_CONFIG:-/etc/wavespace/backup.env}
if [[ -f $config ]]; then
  # shellcheck disable=SC1090
  source "$config"
fi

BACKUP_DIR=${BACKUP_DIR:-/var/backups/wavespace/postgres}
BACKUP_KEEP_DAYS=${BACKUP_KEEP_DAYS:-7}
BACKUP_LABEL=${BACKUP_LABEL:-daily}
AGE_RECIPIENTS_FILE=${AGE_RECIPIENTS_FILE:-/etc/wavespace/backup/recipients.txt}
R2_ENV_FILE=${R2_ENV_FILE:-}
R2_BUCKET=${R2_BUCKET:-}
R2_PREFIX=${R2_PREFIX:-postgres}
AWS_CLI_IMAGE=${AWS_CLI_IMAGE:-amazon/aws-cli:2.27.0@sha256:e3e329e1d2894b7b4bbb0aacacd0a155262159b2e7a3b4275eb1f24046d3e06c}
BACKUP_PING_URL=${BACKUP_PING_URL:-}
DISK_WARN_PERCENT=${DISK_WARN_PERCENT:-80}
DISK_FAIL_PERCENT=${DISK_FAIL_PERCENT:-90}

[[ $BACKUP_LABEL =~ ^[a-z0-9-]+$ ]] || die "BACKUP_LABEL은 영문 소문자·숫자·하이픈만 허용"
command -v age >/dev/null || die "age 미설치(apt install age)"
[[ -s $AGE_RECIPIENTS_FILE ]] || die "age 수신자 공개키 파일 없음: $AGE_RECIPIENTS_FILE"
require_files

# 배포 중이면 끝날 때까지 최대 30분 대기
acquire_lock "${BACKUP_LOCK_WAIT_SECONDS:-1800}"
postgres_running || die "postgres 컨테이너가 실행 중이 아님"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

usage=$(df -P "$BACKUP_DIR" | awk 'NR == 2 { gsub("%", "", $5); print $5 }')
if (( usage >= DISK_FAIL_PERCENT )); then
  die "디스크 사용률 ${usage}% (한도 ${DISK_FAIL_PERCENT}%). 백업 중단"
elif (( usage >= DISK_WARN_PERCENT )); then
  log "경고: 디스크 사용률 ${usage}%"
fi

stamp=$(date '+%Y%m%d_%H%M%S')
name="wavespace_${BACKUP_LABEL}_${stamp}.dump.age"
work=$(mktemp -d "$BACKUP_DIR/.work.XXXXXX")
cleanup() { rm -rf -- "$work"; }
trap cleanup EXIT

log "pg_dump 시작"
# YouTube 검색 결과는 약관상 30일까지만 보관할 수 있고 다시 검색하면 채워지는 값이라 구조만 백업
dc exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --exclude-table-data=youtube_videos' > "$work/plain.dump"
[[ -s $work/plain.dump ]] || die "덤프 파일이 비어 있음"

# 읽을 수 없는 덤프를 백업으로 남기지 않기 위한 목록 검증
entries=$(dc exec -T postgres pg_restore --list < "$work/plain.dump" | grep -c ' TABLE ' || true)
(( entries > 0 )) || die "덤프 목록에서 테이블을 찾지 못함"
log "덤프 검증 완료: 테이블 항목 ${entries}개, $(du -h "$work/plain.dump" | cut -f1)"

age --encrypt --recipients-file "$AGE_RECIPIENTS_FILE" --output "$work/$name" "$work/plain.dump"
rm -f -- "$work/plain.dump"
(cd "$work" && sha256sum "$name" > "$name.sha256")
mv -f -- "$work/$name" "$work/$name.sha256" "$BACKUP_DIR/"
local_sha=$(cut -d ' ' -f 1 "$BACKUP_DIR/$name.sha256")
log "로컬 보관: $BACKUP_DIR/$name"

if [[ -n $R2_BUCKET && -n $R2_ENV_FILE ]]; then
  [[ -f $R2_ENV_FILE ]] || die "R2 자격 증명 파일 없음: $R2_ENV_FILE"
  remote="s3://$R2_BUCKET/$R2_PREFIX/$name"
  r2() { docker run --rm --env-file "$R2_ENV_FILE" -v "$BACKUP_DIR:/backup:ro" "$AWS_CLI_IMAGE" "$@"; }
  r2 s3 cp "/backup/$name" "$remote" --only-show-errors
  r2 s3 cp "/backup/$name.sha256" "$remote.sha256" --only-show-errors
  # 업로드한 객체를 다시 받아 체크섬 비교
  remote_sha=$(r2 s3 cp "$remote" - | sha256sum | cut -d ' ' -f 1)
  [[ $remote_sha == "$local_sha" ]] || die "R2 업로드 체크섬 불일치: $remote"
  log "R2 업로드·검증 완료: $remote"
else
  log "경고: R2 설정 없음. 로컬에만 보관(VM 손실 시 함께 유실)"
fi

# 보존 기간이 지난 로컬 백업만 정리. R2 보존은 버킷 수명 주기 규칙이 담당.
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'wavespace_*' -mtime +"$BACKUP_KEEP_DAYS" -print -delete

if [[ $BACKUP_LABEL == daily && -n $BACKUP_PING_URL ]]; then
  curl -fsS --max-time 10 --retry 3 "$BACKUP_PING_URL" >/dev/null || log "경고: 백업 성공 신호 전송 실패"
fi
log "백업 완료: $name"
