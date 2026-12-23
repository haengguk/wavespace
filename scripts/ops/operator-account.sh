#!/usr/bin/env bash
# 운영자(관리자) 계정 관리. 이메일 가입 없이 운영 DB에 직접 반영하고, 아이디와 비밀번호는 실행 중에만 입력받음.
#   scripts/ops/operator-account.sh set [사용자 이름]     계정 만들기. 이미 있는 관리자 아이디면 비밀번호 다시 정하기(이름 기본값 wavespace)
#   scripts/ops/operator-account.sh demote <사용자 이름>  관리자를 일반 회원으로 되돌리기
#   scripts/ops/operator-account.sh list                  지금 관리자 목록. 모르는 계정이 없는지 확인할 때 사용
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

MIN_PASSWORD_LENGTH=15
MAX_PASSWORD_BYTES=72
USERNAME_PATTERN='^[^[:space:]/]{2,20}$'

usage() {
  sed -n '3,5p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 2
}

# 리허설에서만 WAVESPACE_DB_CONTAINER로 다른 컨테이너 지정
db_container() {
  if [[ -n ${WAVESPACE_DB_CONTAINER:-} ]]; then
    printf '%s' "$WAVESPACE_DB_CONTAINER"
    return
  fi
  require_files
  local id
  id=$(dc ps --status running --quiet postgres)
  [[ -n $id ]] || die "실행 중인 운영 DB 컨테이너 없음"
  printf '%s' "$id"
}

# 앞 세 줄은 이름·아이디·비밀번호, 나머지는 SQL. 명령 인자나 호스트 환경 변수로 넘기면 ps에 비밀번호가 보여 표준 입력만 사용.
# 오류가 나도 비밀번호가 든 문장이 DB 로그에 남지 않도록 이 세션의 문장 기록을 끔
run_sql() {
  local name=$1 login=$2 password=$3 container
  container=$(db_container)
  {
    printf '%s\n%s\n%s\n' "$name" "$login" "$password"
    cat <<'SQL'
\set ON_ERROR_STOP on
\set QUIET on
\set VERBOSITY terse
SET log_statement = 'none';
SET log_min_error_statement = 'panic';
SET log_min_duration_statement = -1;
SET TIME ZONE 'Asia/Seoul';
\getenv name OP_NAME
\getenv login OP_LOGIN
\getenv pw OP_PASSWORD
SQL
    cat
  } | docker exec -i -e "REHEARSAL_DB=${WAVESPACE_DB_NAME:-}" "$container" sh -c '
    IFS= read -r OP_NAME; IFS= read -r OP_LOGIN; IFS= read -r OP_PASSWORD
    export OP_NAME OP_LOGIN OP_PASSWORD
    exec psql -X -q -U "$POSTGRES_USER" -d "${REHEARSAL_DB:-$POSTGRES_DB}" -f -'
}

read_password() {
  local again
  printf '비밀번호(%s자 이상, 화면에 보이지 않음): ' "$MIN_PASSWORD_LENGTH" >&2
  IFS= read -rs password; echo >&2
  printf '비밀번호 다시 입력: ' >&2
  IFS= read -rs again; echo >&2
  [[ $password == "$again" ]] || die "두 비밀번호가 다름. 바뀐 것 없음"
  (( ${#password} >= MIN_PASSWORD_LENGTH )) || die "비밀번호가 ${MIN_PASSWORD_LENGTH}자보다 짧음. 바뀐 것 없음"
  (( $(printf %s "$password" | wc -c) <= MAX_PASSWORD_BYTES )) || die "비밀번호가 ${MAX_PASSWORD_BYTES}바이트를 넘음. 바뀐 것 없음"
  [[ ${password,,} != *"${login,,}"* ]] || die "비밀번호에 아이디가 들어 있음. 바뀐 것 없음"
}

set_account() {
  local name=${1:-wavespace} login password
  [[ $name =~ $USERNAME_PATTERN ]] || die "사용자 이름은 공백 없이 2~20자"
  printf '로그인 아이디: ' >&2
  IFS= read -r login
  [[ $login =~ ^[a-z0-9_]{4,30}$ ]] || die "아이디는 4~30자의 영문 소문자, 숫자, 밑줄(_)만 가능"
  read_password
  run_sql "$name" "$login" "$password" <<'SQL'
BEGIN;
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;
SELECT COUNT(*) > 0 AS login_taken,
       COALESCE(BOOL_OR(role = 'ADMIN' AND deleted_at IS NULL), FALSE) AS is_admin
FROM users WHERE lower(login_id) = lower(:'login') \gset
SELECT EXISTS (SELECT 1 FROM users WHERE lower(username) = lower(:'name')) AS name_taken \gset
SELECT NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') AS needs_crypto \gset

\if :needs_crypto
CREATE EXTENSION pgcrypto;
\endif
-- 앱의 BCryptPasswordEncoder와 같은 비용. 다르면 로그인 응답 시간으로 관리자 아이디가 드러남
SELECT crypt(:'pw', gen_salt('bf', 10)) AS hash \gset
\if :needs_crypto
DROP EXTENSION pgcrypto;
\endif

\if :is_admin
UPDATE users SET password = :'hash' WHERE lower(login_id) = lower(:'login');
UPDATE refresh_tokens SET revoked_at = LOCALTIMESTAMP
WHERE revoked_at IS NULL AND user_id = (SELECT id FROM users WHERE lower(login_id) = lower(:'login'));
COMMIT;
\echo 관리자 비밀번호를 바꾸고 모든 기기에서 로그아웃함
\elif :login_taken
DO $$ BEGIN RAISE EXCEPTION '일반 회원이 쓰는 아이디라 바꾸지 않음. 다른 아이디 필요'; END $$;
\elif :name_taken
DO $$ BEGIN RAISE EXCEPTION '이미 있는 사용자 이름이라 만들지 않음. 만들어 둔 관리자라면 그 계정의 아이디 입력'; END $$;
\else
INSERT INTO users (login_id, username, password, role, signup_method, created_at, onboarded_at, terms_agreed_at)
VALUES (:'login', :'name', :'hash', 'ADMIN', 'PASSWORD', LOCALTIMESTAMP, LOCALTIMESTAMP, LOCALTIMESTAMP);
COMMIT;
\echo 관리자 계정을 만듦
\endif
SQL
}

demote_account() {
  local name=${1:-} answer
  [[ $name =~ $USERNAME_PATTERN ]] || usage
  printf '%s 계정을 일반 회원으로 되돌림. 계속하려면 사용자 이름을 다시 입력: ' "$name" >&2
  IFS= read -r answer
  [[ $answer == "$name" ]] || die "이름이 달라 바꾸지 않음"
  run_sql "$name" "" "" <<'SQL'
BEGIN;
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;
SELECT COUNT(*) FILTER (WHERE lower(username) = lower(:'name')) = 1 AS found,
       COUNT(*) FILTER (WHERE lower(username) <> lower(:'name')) = 0 AS is_last
FROM users WHERE role = 'ADMIN' AND deleted_at IS NULL \gset
\if :found
\else
DO $$ BEGIN RAISE EXCEPTION '그 이름의 관리자 없음'; END $$;
\endif
\if :is_last
DO $$ BEGIN RAISE EXCEPTION '마지막 관리자라 되돌리지 않음. 다른 관리자 계정이 먼저 필요'; END $$;
\endif
UPDATE users SET role = 'USER' WHERE lower(username) = lower(:'name') AND role = 'ADMIN';
SELECT signup_method = 'PASSWORD' AND email_verified_at IS NULL AS needs_email
FROM users WHERE lower(username) = lower(:'name') \gset
COMMIT;
\echo 일반 회원으로 되돌림
\if :needs_email
\echo 이메일 인증 전인 계정이라 인증을 마칠 때까지 글을 쓸 수 없음
\endif
SQL
}

list_accounts() {
  run_sql "" "" "" <<'SQL'
SELECT u.username AS "사용자 이름", to_char(u.created_at, 'YYYY-MM-DD HH24:MI') AS "만든 때",
       to_char((SELECT MAX(t.created_at) FROM refresh_tokens t WHERE t.user_id = u.id), 'YYYY-MM-DD HH24:MI') AS "최근 접속",
       CASE WHEN u.email IS NULL THEN '없음' ELSE '있음' END AS "이메일",
       (SELECT COUNT(*) FROM user_identities i WHERE i.user_id = u.id) AS "소셜 연결"
FROM users u WHERE u.role = 'ADMIN' AND u.deleted_at IS NULL ORDER BY u.id;
SQL
}

case "${1:-}" in
  set) shift; [[ $# -le 1 ]] || usage; set_account "$@" ;;
  demote) shift; [[ $# -eq 1 ]] || usage; demote_account "$@" ;;
  list) [[ $# -eq 1 ]] || usage; list_accounts ;;
  *) usage ;;
esac
