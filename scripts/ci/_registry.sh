# 레지스트리 API로 이미지 digest·라벨을 읽고 태그를 옮기는 함수. source로만 사용.
# 공개 패키지라 읽기는 익명. push 권한으로 열 때만 GITHUB_ACTOR와 GHCR_TOKEN 필요.
# shellcheck shell=bash

registry_work=$(mktemp -d)
trap 'rm -rf -- "$registry_work"' EXIT

manifest_types='application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json'
manifest_types+=', application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json'
revision_label=org.opencontainers.image.revision
source_label=org.opencontainers.image.source

die() { echo "::error::$*" >&2; exit 1; }
output() { printf '%s\n' "$*" | tee -a "${GITHUB_OUTPUT:-/dev/null}"; }

# <이미지 저장소> [pull|pull,push]
registry_open() {
  local host=${1%%/*} name=${1#*/} scope=${2:-pull} credentials=
  registry_api=https://$host/v2/$name
  registry_token=
  # 로컬 시험용 레지스트리는 Docker와 같이 http, 인증 없음
  if [[ $host == localhost:* || $host == 127.0.0.1:* ]]; then
    registry_api=http://$host/v2/$name
    return
  fi
  [[ $scope == pull ]] || credentials="user = \"${GITHUB_ACTOR:?}:${GHCR_TOKEN:?}\""
  registry_token=$(curl --config - --fail --silent --show-error --max-time 30 --retry 3 \
    "https://$host/token?service=$host&scope=repository:$name:$scope" <<< "$credentials" | jq -er .token) \
    || die "레지스트리 토큰을 받지 못함: $host"
}

# 토큰이 프로세스 목록에 보이지 않도록 표준 입력으로 전달
registry_request() {
  curl --config - --silent --show-error --max-time 60 --retry 3 "$@" \
    <<< "${registry_token:+header = \"Authorization: Bearer $registry_token\"}"
}

# <태그|digest>   가리키는 digest 출력. 없으면(404) 빈 값, 그 밖의 응답은 '없음'과 구분해 실패
registry_digest() {
  local response status digest
  response=$(registry_request --head --header "Accept: $manifest_types" \
    --write-out 'http-status: %{http_code}\n' "$registry_api/manifests/$1") || die "레지스트리에 연결하지 못함: $1"
  response=${response//$'\r'/}
  status=$(sed -n 's/^http-status: //p' <<< "$response")
  [[ $status != 404 ]] || return 0
  digest=$(sed -n 's/^docker-content-digest: //Ip' <<< "$response" | tail -n 1)
  [[ $status == 200 && $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "이미지 조회 실패(HTTP $status): $1"
  printf '%s\n' "$digest"
}

# <digest> <라벨>   값이 없으면 빈 값. 여러 구조를 묶은 index면 실제 이미지의 라벨
registry_label() {
  local manifest child config
  manifest=$(registry_request --fail --header "Accept: $manifest_types" "$registry_api/manifests/$1") \
    || die "매니페스트를 읽지 못함: $1"
  child=$(jq -r 'first(.manifests[]? | select(.platform.os != "unknown") | .digest) // empty' <<< "$manifest")
  if [[ -n $child ]]; then
    manifest=$(registry_request --fail --header "Accept: $manifest_types" "$registry_api/manifests/$child") \
      || die "매니페스트를 읽지 못함: $child"
  fi
  config=$(jq -r '.config.digest // empty' <<< "$manifest")
  [[ -n $config ]] || die "이미지 설정이 없는 매니페스트: $1"
  config=$(registry_request --fail --location "$registry_api/blobs/$config") || die "이미지 설정을 읽지 못함: $1"
  jq -r --arg label "$2" '.config.Labels[$label] // empty' <<< "$config"
}

# <digest> <태그>   매니페스트를 바이트 그대로 올려 digest 유지.
# docker pull·push는 이미지 저장 방식과 러너 구조에 따라 매니페스트를 다시 만들어 digest가 달라질 수 있음.
registry_tag() {
  local body=$registry_work/manifest type
  type=$(registry_request --fail --header "Accept: $manifest_types" --output "$body" \
    --write-out '%{content_type}' "$registry_api/manifests/$1") || die "매니페스트를 읽지 못함: $1"
  [[ sha256:$(sha256sum < "$body" | cut -d ' ' -f 1) == "$1" ]] || die "받은 매니페스트가 digest와 다름: $1"
  registry_request --fail --request PUT --header "Content-Type: $type" --data-binary "@$body" \
    --output /dev/null "$registry_api/manifests/$2" || die "태그를 올리지 못함: $2"
}
