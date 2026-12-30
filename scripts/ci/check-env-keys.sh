#!/usr/bin/env bash
# .env.example의 앱 변수가 compose.prod.yaml x-backend의 environment에 모두 있는지 확인.
# backend는 .env.prod 전체가 아닌 목록에 적은 값만 받으므로, 빠지면 운영에서 조용히 기본값으로 동작.
#   scripts/ci/check-env-keys.sh
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
# postgres 서비스·Compose 자체만 쓰는 값
compose_only='^(POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD|APP_DB_USER|APP_DB_PASSWORD|POSTGRES_VOLUME_NAME|WAVESPACE_BIND_PORT)$'

backend_keys=$(awk '
  /^x-backend:/ { in_backend = 1; next }
  in_backend && /^[^ #]/ { exit }
  in_backend && /^  environment:/ { in_env = 1; next }
  in_env && /^  [^ ]/ { in_env = 0 }
  in_env && /^    [A-Z][A-Z0-9_]*:/ { sub(/^ +/, ""); sub(/:.*/, ""); print }
' "$root/compose.prod.yaml")

[ -n "$backend_keys" ] || { echo "compose.prod.yaml에서 x-backend의 environment를 찾지 못함" >&2; exit 1; }

missing=0
while read -r key; do
  [[ $key =~ $compose_only ]] && continue
  if ! grep -qx "$key" <<< "$backend_keys"; then
    echo "::error file=compose.prod.yaml::${key}가 .env.example에 있으나 x-backend의 environment에 없음"
    missing=1
  fi
done < <(grep -oE '^[A-Z][A-Z0-9_]*=' "$root/.env.example" | tr -d '=')

((missing == 0)) && echo "환경 변수 목록 일치"
exit "$missing"
