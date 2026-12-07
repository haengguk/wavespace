#!/usr/bin/env bash
# Gradle 실행 재시도: 공유 러너 IP의 Maven Central 일시 차단(429)·5xx·연결 오류 같은 네트워크성 실패만 재시도.
# 컴파일 오류·없는 의존성(Could not find)처럼 다시 돌려도 같은 실패는 즉시 종료.
# 이미 받은 파일은 Gradle 캐시에 남으므로 재시도는 빠진 것만 다운로드.
#   scripts/ci/gradle-retry.sh <Gradle 작업...>
#   GRADLE_RETRY_ATTEMPTS(기본 3), GRADLE_RETRY_WAITS(기본 "60 120", 초)
set -uo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
attempts=${GRADLE_RETRY_ATTEMPTS:-3}
read -r -a waits <<< "${GRADLE_RETRY_WAITS:-60 120}"
pattern="Received status code (429|5[0-9][0-9])|Server returned HTTP response code: (429|5[0-9][0-9])"
pattern+="|Could not (GET|HEAD) '|Could not get resource '"
pattern+="|Read timed out|Connect timed out|Connection (reset|refused|timed out)|Remote host terminated the handshake"
pattern+="|java\.net\.(SocketTimeoutException|ConnectException|UnknownHostException)"

(($# > 0)) || { echo "Gradle 작업을 지정" >&2; exit 2; }

output=$(mktemp)
trap 'rm -f -- "$output"' EXIT

status=1
for ((i = 1; i <= attempts; i++)); do
  (cd "$root" && bash ./gradlew "$@" --no-daemon) 2>&1 | tee "$output"
  status=${PIPESTATUS[0]}
  ((status == 0)) && exit 0

  if ! grep -Eq "$pattern" "$output"; then
    echo "네트워크와 무관한 실패로 재시도 안 함(종료 코드 ${status})" >&2
    exit "$status"
  fi
  ((i == attempts)) && break

  wait=${waits[i - 1]:-${waits[${#waits[@]} - 1]}}
  echo "::warning title=Gradle 재시도::네트워크성 실패(${i}/${attempts}). ${wait}초 뒤 재시도"
  sleep "$wait"
done

echo "::error title=Gradle 실패::네트워크성 실패 ${attempts}회 반복"
exit "$status"
