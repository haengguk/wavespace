# Wavespace 배포 운영 가이드

이 문서는 Wavespace 배포와 운영의 기준 문서다.
구성은 Oracle Cloud ARM VM(Calfit과 공유), Cloudflare Tunnel, Cloudflare Pages, GitHub Actions와 GHCR이다.
실제 배포 직전에는 각 서비스의 무료 한도를 공식 문서에서 다시 확인한다.

마지막 검토일: 2026-12-04

## 1. 구성

| 항목 | 값 |
| --- | --- |
| 프론트엔드 | `https://wavespace.site`, `https://www.wavespace.site` (Cloudflare Pages) |
| API | `https://api.wavespace.site` (Cloudflare Tunnel → VM `127.0.0.1:8090`) |
| 프로필 사진 | `https://media.wavespace.site` (R2 버킷 `wavespace-media` 커스텀 도메인) |
| 도메인 | 가비아 등록, 네임서버는 Cloudflare(Calfit과 같은 계정, Free 플랜) |
| 저장소 | `haengguk/wavespace`(2026-12-07 `mymusicopinions`에서 이름 변경). 기본 브랜치 `dev`, 운영 브랜치 `main` |
| 이미지 | `ghcr.io/haengguk/wavespace-backend` |

```text
브라우저 ── https://wavespace.site ───────▶ Cloudflare Pages (React 정적 파일 + OG 미리보기 Functions)
브라우저 ── https://media.wavespace.site ─▶ R2 wavespace-media (프로필 사진, 백엔드를 거치지 않음)
브라우저 ── https://api.wavespace.site/api ▶ Cloudflare Tunnel (Calfit과 같은 터널, 호스트 이름만 추가)
                                              │ 아웃바운드 연결, 인바운드 포트 없음
Oracle VM (Ubuntu 24.04 ARM64, 2 OCPU/12GB)   ▼
  ├─ cloudflared (호스트 systemd, Calfit이 설치·운영)
  │    ├─ api.calfit.co.kr   → 127.0.0.1:8080  (Calfit, 변경 금지)
  │    └─ api.wavespace.site → 127.0.0.1:8090  (Wavespace)
  ├─ Compose 프로젝트 calfit-oracle (/opt/calfit/BE, 변경 금지)
  └─ Compose 프로젝트 wavespace (/opt/wavespace)
       ├─ proxy     nginx, 127.0.0.1:8090 → 켜져 있는 색의 백엔드
       ├─ backend-blue / backend-green   GHCR 이미지(digest 고정), 포트 공개 없음. 평소에는 한 색만 켜짐
       └─ postgres  postgres:16-alpine, internal 네트워크, 포트 공개 없음

GitHub Actions ── test → ARM64 이미지 빌드 → compose.prod.yaml로 검증 → GHCR 발행 → (되돌리기 어려운 변경만 승인)
                  → production 태그 이동 → API 커밋 확인 → Cloudflare Pages 배포 요청 → 화면 커밋 확인
VM ── production 태그가 바뀌면 타이머가 scripts/ops/deploy.sh 실행 → 서버가 GHCR에서 pull
      (타이머를 켜기 전이나 운영 파일이 바뀐 릴리스는 운영자가 직접 실행)
```

- 프론트와 API는 **같은 등록 도메인** 아래에 둔다. 리프레시 쿠키 `wavespace_rt`가 `SameSite=Strict`라
  `*.pages.dev`와 다른 도메인의 API를 섞으면 새로 고친 뒤 로그인이 유지되지 않는다.
- VM에서는 Gradle을 빌드하지 않는다. 빌드 부하가 같은 VM의 Calfit에 영향을 주지 않도록 이미지는 CI에서만 만든다.
- 배포할 때는 쉬는 색에 새 버전을 띄우고, 정상이면 프록시의 연결을 넘긴 뒤 이전 색을 끈다([10절](#10-업데이트-배포)).
- PostgreSQL 데이터는 external 볼륨 `wavespace_pg16`에 있다. 백엔드 교체와 무관하게 유지된다.
- 프로필 사진은 백엔드가 검사·재인코딩해 R2 `wavespace-media`에 올린다. DB에는 객체 키만 있고, 사진은 DB 백업에 들어가지 않는다.

## 2. 무료 한도 확인 항목

| 서비스 | 확인할 항목 | 공식 문서 |
| --- | --- | --- |
| Oracle Cloud | Always Free Ampere A1 한도, 유휴 인스턴스 회수 조건(계정이 PAYG인지) | <https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm> |
| Cloudflare Pages | 월 빌드 수, Functions 일일 요청 수(Workers 무료 한도) | <https://developers.cloudflare.com/pages/platform/limits/> |
| Cloudflare Tunnel | 무료 사용 조건 | <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/> |
| Cloudflare R2 | 저장 용량(무료 한도는 Standard 클래스만), 월 요청 수, 버킷 잠금·수명 주기 규칙 | <https://developers.cloudflare.com/r2/pricing/> |
| GitHub Actions | ARM64 러너(`ubuntu-24.04-arm`) 사용 조건(공개·비공개 저장소) | <https://docs.github.com/en/actions/using-github-hosted-runners> |

GitHub ARM64 러너를 쓸 수 없는 저장소라면 `ubuntu-24.04`에서 `docker buildx build --platform linux/arm64`로 바꾼다.
Dockerfile은 jar를 빌드 머신 구조로 컴파일하므로 QEMU에서 실행되는 것은 런타임 단계뿐이다.

## 3. 공유 VM 규칙

| 항목 | Calfit (변경 금지) | Wavespace |
| --- | --- | --- |
| Compose 프로젝트 | `calfit-oracle` | `wavespace` |
| 경로 | `/opt/calfit/BE` | `/opt/wavespace` (저장소 clone) |
| 호스트 바인딩 | `127.0.0.1:8080` | `127.0.0.1:8090` |
| DB | MySQL, 볼륨 `calfit_oracle_mysql84` | PostgreSQL, 볼륨 `wavespace_pg16` |
| 백업 | 04:15, `/var/backups/calfit/mysql`, R2 `calfit-db-backups` | 03:00, `/var/backups/wavespace/postgres`, R2 `wavespace-db-backups` |
| 메모리 한도 | MySQL 1GB, API 1.5GB | postgres 1GB, backend 1.5GB(배포 중에는 둘), proxy 64MB |

- `docker system prune`, `docker volume prune`, `docker network prune`처럼 프로젝트 범위를 넘는 정리 명령은 쓰지 않는다.
  오래된 이미지는 `sudo bash scripts/ops/prune-images.sh --dry-run`으로 대상을 확인한 뒤 `--dry-run` 없이 실행해 지운다.
- 스왑, 보안 업데이트, SSH, NSG, cloudflared 같은 호스트 수준 설정은 Calfit에도 영향을 준다. 현재 상태를 확인한 뒤 바꾼다.
- 예약 작업은 서로 겹치지 않게 둔다.

| 시각(KST) | 작업 |
| --- | --- |
| 02:00~02:50 | Wavespace 곡 풀 확장(iTunes·위키데이터·ListenBrainz). 02:50부터 새 조회를 시작하지 않음 |
| 03:00 | Wavespace DB 백업 |
| 03:20 / 03:40 | Wavespace 리프레시 토큰 / 메일 토큰 정리 |
| 03:30 (일요일) | Wavespace 고아 프로필 사진 정리(사진 저장소가 켜진 경우) |
| 03:50 | Wavespace 통계 보관 정리(6개월 지난 방문 기록, 180일 지난 작업 실행 기록, 90일 지난 외부 API 사용 기록, 29일 지난 YouTube 검색 결과) |
| 04:00 | Wavespace Apple 차트 동기화 |
| 04:15 | Calfit DB 백업 |
| 04:30 | Wavespace 곡 재검증 |
| 04:45 | Wavespace 신보 수집(iTunes) |
| 05:00 | Wavespace 아티스트 사진 수집 |
| 05:15 | Wavespace 디깅 대표곡 수집(iTunes) |
| 05:30 | Wavespace 공연 동기화(KOPIS) |

위 Wavespace 작업은 실행마다 `job_runs`에 시작·결과가 남고 관리 화면 '작업' 탭(`/admin/jobs`)에서 마지막 결과·연속 실패·다음 실행을 본다.
외부 데이터 작업 7개(차트·재검증·신보·사진·디깅 대표곡·곡 풀 확장·공연)는 같은 화면에서 바로 실행할 수 있다. 이 서버에서 꺼진 작업, 실행 중인 작업,
같은 작업이 30분 안에 시작된 경우(`APP_ADMIN_JOB_COOLDOWN`, 기본 `30m`)는 막힌다. 수동 실행은 예약 작업과 다른 스레드에서 돌고
한 번에 하나만 받으며, 상한(KOPIS 상세 500회 등)은 예약 실행과 같다.

같은 DB를 쓰는 서버가 잠깐 둘이어도 작업은 한 번만 돈다. 작업을 시작하는 서버가 `job_runs`에 실행 중 기록을 먼저 넣고, 같은 작업의
실행 중 기록이나 같은 예약 시각의 기록이 이미 있으면 건너뛴다(기록은 남기지 않고 로그에 '다른 실행이 이미 처리해 건너뜀').
돌고 있는 작업은 30초마다 만료 시각을 2분 뒤로 늘린다. 서버가 실행 도중 멈추면 늘리지 못해 2~3분 안에 '서버 재시작으로 중단' 실패로 닫히고,
그 전까지는 관리 화면에 실행 중으로 보인다. 어느 서버가 돌렸는지는 `job_runs.runner`(커밋 앞 12자리와 무작위 값)로 확인한다.

## 4. 저장소의 배포 파일

| 파일 | 역할 |
| --- | --- |
| `Dockerfile` | 비루트(uid 10001) 실행 이미지. 로컬 설정 파일은 `.dockerignore`로 제외. `JAR_SOURCE=build`(기본, 이미지 안에서 Gradle 빌드) 또는 `prebuilt`(CI가 넘긴 `build/docker/app.jar`). `REVISION`으로 넘긴 커밋은 `/actuator/info`에 표시 |
| `compose.prod.yaml` | 운영 Compose. `compose.local.yaml`과 합치지 않는다 |
| `.env.example` | VM의 `.env.prod` 예제 |
| `deploy/nginx/nginx.conf` | 프록시 설정. `deploy.sh`가 `.ops/proxy`로 복사해 쓴다 |
| `scripts/ops/deploy.sh` | 설정·메모리 검사 → 배포 직전 백업 → 쉬는 색에 새 버전 → 헬스체크 → 연결 전환과 확인 → 이전 버전 종료. 실패하면 이전 버전이 계속 응답 |
| `scripts/ops/backup-db.sh` | `pg_dump` → 검증 → age 암호화 → SHA-256 → 로컬 7일 보관 → R2 업로드·재검증 |
| `scripts/ops/restore-check.sh` | 백업을 임시 컨테이너에 복원해 운영 이미지로 기동 확인 |
| `scripts/ops/operator-account.sh` | 운영자(관리자) 계정 만들기·비밀번호 다시 정하기·일반 회원으로 되돌리기·목록([16절](#16-운영자-계정)) |
| `scripts/ops/auto-deploy.sh` | GHCR `production` 태그가 바뀌었을 때만 `deploy.sh` 실행. 금지 시간대·보류 파일·잠금·라벨·main 커밋·운영 파일을 먼저 확인([10절](#자동-배포)) |
| `scripts/ops/prune-images.sh` | 현재·직전·그 이전 정상 이미지를 뺀 백엔드 이미지 삭제. 자동 배포가 성공하면 실행. `--dry-run`은 대상만 출력 |
| `deploy/auto-deploy/deploy.env.example` | 자동 배포 설정 예제. 기본값은 꺼짐 |
| `deploy/systemd/wavespace-deploy.*` | 5분마다 `auto-deploy.sh`를 부르는 타이머 |
| `scripts/ci/verify-image.sh` | CI·로컬에서 빈 DB로 이미지 검증. 프록시를 거친 응답과 업로드 전달도 확인. 커밋을 함께 넘기면 이미지에 표시된 커밋과 비교 |
| `scripts/ci/verify-upgrade.sh` | 빈 DB에 직전 이미지 → 새 이미지 → 직전 이미지 순서로 띄워 업그레이드와 롤백이 되는지 확인 |
| `scripts/ci/find-previous-image.sh` | 위 검사의 기준 이미지 찾기. `production` 태그, 없으면 main에서 가장 최근에 발행한 이미지 |
| `scripts/ci/_stack.sh` | 두 이미지 검증이 함께 쓰는 임시 스택(`compose.prod.yaml`, 임시 비밀번호, 정리) |
| `scripts/ci/gradle-retry.sh` | CI의 의존성 단계. Maven Central 429·5xx·연결 오류만 최대 3회 재시도(60초, 120초 대기) |
| `scripts/ci/check-env-keys.sh` | `.env.example`의 앱 변수가 `compose.prod.yaml` `x-backend`의 `environment:`에 모두 있는지 확인 |
| `deploy/backup/*.example` | 백업 설정과 R2 자격 증명 예제 |
| `deploy/systemd/wavespace-backup.*` | 매일 03:00 백업 타이머 |
| `scripts/ci/check-tracked-files.sh` | 비밀값·DB 덤프·로컬 설정이 Git에 추적되면 실패. 파일 이름만 출력 |
| `scripts/ci/check-migrations.sh` | `origin/main`에 있는 Flyway 파일의 수정·삭제, 낮거나 겹치는 새 버전을 막음. 기존 데이터나 구조를 지우거나 바꾸는 문장은 경고 |
| `scripts/ci/changed-areas.sh` | `CI`에서 바뀐 파일로 백엔드·프론트 검사를 돌릴지 판정 |
| `scripts/ci/release-areas.sh` | `Release`에서 백엔드·프론트를 배포할지 판정. 테스트나 CI 파일만 바뀌면 배포하지 않음 |
| `scripts/ci/production-commit.sh`, `scripts/ci/frontend-commit.sh` | 위 판정의 기준인 운영 커밋 읽기. 백엔드는 `production` 이미지, 프론트는 `/version.json` |
| `scripts/ci/publish-image.sh` | 검증한 이미지를 `sha-<커밋>`으로 발행. 이미 발행한 커밋은 덮어쓰지 않음 |
| `scripts/ci/release-plan.sh` | 배포 요약, 승인이 필요한지 판정, 되돌릴 digest 검사([10절](#승인배포되돌리기)) |
| `scripts/ci/check-deploy-window.sh` | 배포 금지 시간대(02:45~06:00 KST)면 실패 |
| `scripts/ci/promote-image.sh` | 배포할 이미지로 `production` 태그 이동과 digest 확인. 운영보다 오래된 커밋은 되돌리기일 때만 허용 |
| `scripts/ci/confirm-release.sh` | 운영의 `/actuator/info`와 readiness가 배포한 커밋으로 바뀔 때까지 대기 |
| `scripts/ci/deploy-pages.sh`, `scripts/ci/_pages.sh` | Pages에 배포를 요청하고 `/version.json`이 그 커밋으로 바뀌어 화면이 열릴 때까지 대기 |
| `scripts/ci/_registry.sh`, `scripts/ci/_migrations.sh` | 위 스크립트가 함께 쓰는 레지스트리 조회·태그 이동과 위험 마이그레이션 판정 |
| `scripts/ci/junit-summary.py` | 실패한 테스트 이름과 첫 줄 메시지를 실행 요약에 표로 기록 |
| `.github/workflows/ci.yml` | PR과 dev 푸시 검사. 저장소 가드는 항상, 백엔드 테스트와 프론트 lint·테스트·build는 그 영역이 바뀌었을 때만. main으로 가는 PR에서는 ARM64 이미지 검증과 롤백 호환 검사도 실행(발행 안 함). 결과는 `ci-ok` 하나로 모음 |
| `.github/workflows/release.yml` | main 푸시마다 운영 중인 커밋과 비교해 바뀐 영역만 검사하고 배포. 백엔드는 ARM64 이미지 검증·발행 → 배포 요약 → (필요할 때만 승인) → `production` 태그 이동 → 운영 반영 확인, 프론트는 그 뒤에 Pages 배포와 확인. digest를 넣어 수동 실행하면 되돌리기([10절](#승인배포되돌리기)) |
| `.github/dependabot.yml` | SHA로 고정한 GitHub 액션의 갱신 PR을 주 1회 올림 |

## 5. 환경 변수

VM의 `/opt/wavespace/.env.prod`(chmod 600)에 둔다. 예제는 `.env.example`이다.
같은 내용을 비밀번호 관리자에도 보관한다(VM 손실 대비).
배포한 이미지(`BACKEND_IMAGE`)와 켜져 있는 색(`COMPOSE_PROFILES`)은 `/opt/wavespace/.env.image`에 있으며 `deploy.sh`가 갱신한다.
`.env.prod`를 고친 뒤에는 `sudo bash scripts/ops/deploy.sh --recreate`로 적용한다. 같은 이미지를 쉬는 색에 띄워 넘기므로 끊기지 않는다.
배포 중에는 두 버전이 DB에 함께 연결하므로 `DB_POOL_MAX_SIZE`는 13을 넘기지 않는다(PostgreSQL 연결 30개 중 3개는 관리자용, 1개는 백업용).

| 변수 | 설명 |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | DB 이름과 관리자 계정. 백업·복구에만 쓴다 |
| `APP_DB_USER`, `APP_DB_PASSWORD` | 앱 계정. 최초 기동 때 슈퍼유저가 아닌 DB 소유자로 생성된다 |
| `POSTGRES_VOLUME_NAME` | 기본 `wavespace_pg16` |
| `WAVESPACE_BIND_PORT` | 기본 `8090`. Calfit이 8080을 쓴다 |
| `JWT_SECRET_KEY` | `openssl rand -base64 64` |
| `APP_FRONTEND_BASE_URL` | `https://wavespace.site`. 메일 링크 기준 주소 |
| `APP_CORS_ALLOWED_ORIGIN_PATTERNS` | `https://wavespace.site,https://www.wavespace.site`. 전체 허용 금지 |
| `APP_OAUTH_REDIRECT_BASE_URL` | `https://api.wavespace.site`. 구글·네이버·카카오 콘솔의 리디렉션 URI와 일치 |
| `APP_MAIL_PROVIDER`, `RESEND_API_KEY`, `APP_MAIL_FROM` | 운영은 `resend`. 키와 발신 주소가 없으면 시작하지 않는다. 발신 주소는 `no-reply@wavespace.site`처럼 Resend에서 인증한 도메인을 쓴다 |
| `GOOGLE_*`, `NAVER_*`, `KAKAO_*` | 아이디와 비밀 둘 다 있는 제공자만 켜진다. 하나도 없으면 로그인·가입 화면에 소셜 버튼이 나오지 않는다 |
| `YOUTUBE_API_KEY` | 선택 |
| `APP_CATALOG_SYNC_ENABLED` | `true`. 같은 DB를 쓰는 서버가 둘이어도 작업은 한 번만 돈다(3절) |
| `APP_CATALOG_SYNC_REVALIDATE_MAX_CALLS`, `APP_CATALOG_SYNC_REVALIDATE_BATCH_SIZE` | 기본 `10`, `200`. 곡 재검증의 하루 iTunes 호출 수와 호출 하나에 묶는 곡 수(1~200). 호출 수가 1이면 사라진 곡을 확정하지 못하고 0이면 재검증을 끈다 |
| `APP_CATALOG_RELEASES_ENABLED` | `true`. 신보 수집(04:45). `APP_CATALOG_SYNC_ENABLED`도 켜져 있어야 돈다 |
| `APP_CATALOG_EXPAND_ENABLED` | `true`. 곡 풀 확장(02:00). `APP_CATALOG_SYNC_ENABLED`도 켜져 있어야 돈다 |
| `APP_CATALOG_EXPAND_*` | 곡 풀 확장의 시각·실행당 수·상한 10개. 비우면 기본값. 문제가 생긴 단계만 끄려면 `ARTISTS_PER_RUN`(대표곡), `SIMILAR_PER_RUN`(유사 연결), `FEEDS_PER_RUN`(장르 피드), `SIMILAR_MIN_MENTIONS`(이름만 있는 팀 찾기)를 0으로 둔다 |
| `APP_DIG_SESSION_*` | 디깅 카드 구성 3개. 비우면 기본값. `SIMILAR_LINK_LIMIT=10`은 비슷한 아티스트를 10명까지만, `DOMESTIC_CARDS=0`은 국내 몫, `SUBGENRE_ENABLED=false`는 하위 장르 카드만 끈다 |
| `APP_DIG_POOL_BACKGROUND_INTERVAL`, `APP_DIG_POOL_BACKGROUND_CAPACITY` | 기본 `6s`, `20`. 높은 평가·디깅 담기 직후 수집의 iTunes 호출 간격과 대기 상한. 검색·미리듣기가 429로 자주 막힐 때만 간격을 늘린다 |
| `APP_DIG_PREFERENCE_*` | 디깅 담기·넘기기를 다음 판에 반영하는 설정 8개. 비우면 기본값. `SAVED_SEEDS=0`은 담기 반영, `SKIP_REST_COUNT=0`은 쉬기, `COLLECT_ON_SAVE=false`는 담기 직후 수집만 끈다 |
| `WIKIMEDIA_USER_AGENT` | `Wavespace/1.0 (https://wavespace.site)`. 비우면 사진 수집과 곡 풀 확장의 국내 아티스트 찾기(위키데이터)를 오류 없이 건너뛴다 |
| `MUSICBRAINZ_USER_AGENT` | 같은 형식. 비우면 아티스트 MBID는 위키데이터 값만 쓴다 |
| `LISTENBRAINZ_USER_AGENT` | 같은 형식. 비우면 아티스트 화면과 디깅의 비슷한 아티스트를 오류 없이 수집하지 않는다 |
| `FANART_API_KEY`, `FANART_CLIENT_KEY` | 선택. Fanart.tv 아티스트 사진·배경. 비상업 무료 키라 수익화하면 비운다. 비우면 위키미디어 사진만 쓴다 |
| `KOPIS_SERVICE_KEY` | KOPIS 공연 정보 키. 비우면 공연 동기화를 건너뛴다. 발급 후 1년 만료, 3개월 안 쓰면 취소 |
| `APP_CONCERT_SYNC_ENABLED` | `true`. 매일 05:30 KST |
| `APP_KOPIS_MIN_INTERVAL` | 기본 `1500ms`. KOPIS 방화벽 차단(HTTP 400)이 잦을 때만 늘린다(15절) |
| `SETLISTFM_API_KEY` | setlist.fm 키. 비우면 세트리스트 기능을 숨긴다. 비상업적 이용만 허용 |
| `APP_MEDIA_ENABLED` | `true`면 프로필 사진 업로드를 켠다. 켜면 아래 R2 값이 모두 있어야 시작한다 |
| `R2_ACCOUNT_ID` | Cloudflare 계정 ID |
| `R2_MEDIA_ACCESS_KEY_ID`, `R2_MEDIA_SECRET_ACCESS_KEY` | `wavespace-media` 버킷 하나에만 Object Read & Write 권한을 준 토큰. 백업 토큰과 따로 둔다 |
| `R2_MEDIA_BUCKET` | `wavespace-media` |
| `JAVA_TOOL_OPTIONS` | 기본 `-XX:MaxRAMPercentage=65 -XX:+ExitOnOutOfMemoryError` |
| `DB_POOL_MAX_SIZE`, `DB_POOL_MIN_IDLE` | 기본 10, 2. PostgreSQL `max_connections=30` 안에서 정한다 |

소셜 로그인 콘솔의 리디렉션 URI는 `<APP_OAUTH_REDIRECT_BASE_URL>/api/auth/oauth2/callback/<google|naver|kakao>`다.
로컬은 `http://localhost:5173/api/auth/oauth2/callback/<제공자>`(Vite 프록시)로 따로 등록한다.

- 카카오: 카카오 디벨로퍼스에서 앱을 만들고 '카카오 로그인'을 켠다. `KAKAO_CLIENT_ID`는 REST API 키다.
  보안 메뉴에서 Client Secret을 발급하고 **활성화**해 `KAKAO_CLIENT_SECRET`에 넣는다(서버는 비밀이 없으면 카카오를 켜지 않는다).
  동의 항목은 콘솔 설정을 따르고 서버는 `scope`를 보내지 않는다. 이메일(`account_email`)은 선택 동의로 두면 된다.
  이메일을 받지 못하면 가입 화면에서 아이디만 정해 가입하고, 이메일은 나중에 프로필에서 등록한다.

Compose가 고정하는 값(`.env.prod`에 넣어도 무시된다):
`SPRING_PROFILES_ACTIVE=prod`, `APP_AUTH_COOKIE_SECURE=true`, `APP_SEED_ENABLED=false`,
`APP_SECURITY_CLIENT_IP_HEADER=CF-Connecting-IP`(127.0.0.1 바인딩과 터널 경유가 전제), `SPRING_DATASOURCE_*`.

카탈로그 배치의 시각·국가(`APP_CATALOG_SYNC_*`)는 기본값을 쓰고, 재검증의 호출 수와 묶음 크기만 바꿀 수 있다.
배치는 iTunes에 3초 이상 간격으로 요청하고, 429를 받으면 `Retry-After` 또는 지수 백오프를 따른다.
재검증은 스토어에서 사라진 곡을 `UNAVAILABLE`로 바꿔 목록·검색·차트에서 숨긴다.
하루 1,400~1,600곡을 확인한다. 응답에 없는 곡은 같은 실행에서 한 번 더 조회하고, 또 없을 때만 숨긴다. 이 조회에 쓸 호출은 스토어마다 하나씩 남겨 둔다.
관리자 작업 화면의 결과에서 되찾은 곡이 확인한 곡의 1%를 넘으면(1,600곡이면 16곡) 묶음이 커서 응답이 빠지는 것으로 보고
`APP_CATALOG_SYNC_REVALIDATE_BATCH_SIZE`를 100, 그다음 50으로 낮춘다.
권리자 요청으로 내릴 곡은 `songs.catalog_status`를 `REMOVED`로 직접 바꾸며, 재검증은 이를 되살리지 않는다.
신보 수집(`APP_CATALOG_RELEASES_*`)은 발매일이 빈 앨범 채우기(최대 10회) → 앨범 차트의 최근 발매 lookup →
최근 180일 리뷰가 있거나 차트에 든 아티스트 순회(실행당 120명, 호출 하나에 10명, 같은 아티스트 3일 간격) 순으로 돈다.
발매일이 최근 60일이고 미래가 아닌 앨범만 저장하며, 하루 iTunes 호출은 30회 안팎이다.
곡 풀 확장(`CATALOG_EXPAND`, 매일 02:00, `APP_CATALOG_EXPAND_*`)은 비슷한 아티스트 목록에 이름만 있는 팀 찾기(위키데이터, 30일에 한 번) →
빈 유사 연결 채우기(DB만) → 저장소의 명단, 하위 장르 인기곡 피드 30개, 위키데이터의 한국 아티스트(30일에 한 번)에서 후보 찾기 →
최대 300명(국내 90명)의 대표곡과 레이블 → 최대 100명의 비슷한 아티스트(ListenBrainz) 순으로 돈다.
iTunes 호출은 실행당 90~150회이고 3초 간격이라 10~30분 걸린다. 03:00 백업 전에 끝나도록 02:50이나 시작한 지 50분 중 먼저 오는 쪽에서 새 조회를 멈추고,
남은 아티스트는 다음 실행이 이어 간다. 시간 때문에 멈춘 실행은 성공이고 조회가 실패한 실행만 부분 성공으로 남는다.
대표곡을 모은 아티스트가 5,000명(`APP_CATALOG_EXPAND_MAX_ARTISTS`)이 되면 더 모으지 않는다. 이름만 있는 팀 찾기와 유사 연결은 그 뒤에도 돈다.
직접 고른 명단은 `src/main/resources/catalog/picked-artists.csv`다. 동명이인이 많아 iTunes 아티스트 ID로 적고, 줄의 형식이 다르거나 ID가 겹치면 서버가 시작하지 않는다.
대상은 직접 고른 명단, 비슷한 아티스트 목록에 이름만 있는 해외 팀(장르마다 한 팀씩, K-Pop 제외), J-Pop 후보, 재즈·일렉트로닉·록·팝(`APP_CATALOG_EXPAND_BOOSTED_GENRES`) 후보를 한 명씩 번갈아 고른 것 순서이고,
모두 아직 조회한 적 없는 팀만 앞에 선다. 앞의 두 줄에 남은 수는 관리자 작업 화면의 "먼저 채울 아티스트"로 본다.
남은 자리를 국내와 해외로 나눈다. 순서를 정하지 않으면 장르 목록의 뒤쪽이 상한에 걸려 통째로 빠진다.
처음 배포한 뒤에는 관리자 작업 화면에서 30분 간격으로 10번쯤 실행해 채운다. 도는 동안 음악 검색이 같은 iTunes 한도를 나눠 쓰고,
부분 성공으로 끝나면 한 시간 이상 쉬었다 다시 실행한다. 02:50~03:20에는 수동 실행도 시작하지 않는다.
비슷한 아티스트는 MBID를 아는 아티스트만 받는다. 새로 모은 아티스트의 MBID와 사진은 아티스트 사진 수집이 실행당 200명씩 채우므로,
채우는 동안 확장 몇 번마다 아티스트 사진 수집도 한 번 실행한다. 다음 확장 실행이 새 MBID로 빈 연결을 채운다.
사진 수집은 위키데이터 항목을 Apple Music ID로 먼저 찾고, 없으면 MBID로 한 번 더 찾는다. MBID로 찾은 항목은 이름이나 별칭이
iTunes 이름과 같을 때만 쓴다. 공동 명의 페이지가 참여자 한 명에 이어져 있어 남의 사진이 붙는 것을 막기 위해서다.
사진 수집은 위키미디어와 MusicBrainz를 1초 간격으로 불러 200명에 한 시간 넘게 걸릴 수 있다. 예약 작업은 스레드 하나에서 차례로 돌기 때문에
새 아티스트가 밀려 있는 동안에는 05:15, 05:30, 06:00 작업이 늦게 시작할 수 있다(건너뛰지는 않음).
디깅 대표곡 수집(`DIG_POOL_SYNC`, 매일 05:15, `APP_DIG_POOL_*`)도 `APP_CATALOG_SYNC_ENABLED`를 따른다.
최근 30일 4.0점 이상 평가·대표 픽·나중에 듣기의 아티스트(최대 30명)를 시드로 등록 → MBID 확인(최대 10명) →
비슷한 아티스트 연결(최대 10명) 순으로 보강한 뒤, 시드와 그 시드에 30번째까지 이어진 아티스트 가운데 최대 60명의 대표곡을 아티스트당 10곡까지 모은다.
그다음 레이블을 아직 읽지 않은 아티스트를 먼저 모은 순으로 최대 300명 보충한다.
iTunes 호출은 하루 10회 안팎에 레이블 보충이 최대 60회 더해지고, 4.0점 이상 리뷰를 저장하거나 디깅에서 담으면 그 아티스트만 즉시 수집한다(`APP_DIG_POOL_ON_DEMAND_ENABLED`).
이 즉시 수집은 검색·미리듣기가 쓸 한도를 남기려고 iTunes를 6초 간격으로 부르고, 아티스트 화면에서 시작한 디깅이 기다리면 비켜 준다.
최대 20명까지 기다리며 넘치면 가장 오래된 아티스트를 새벽 배치에 맡긴다(`APP_DIG_POOL_BACKGROUND_*`).
주간 디깅(`WEEKLY_DIG`, 매주 월요일 06:00, `APP_DIG_WEEKLY_*`)은 외부 호출 없이 DB만 써서 `APP_DIG_WEEKLY_ENABLED`(기본 켜짐)로 따로 켠다.
최근 30일 방문 회원의 이번 주 묶음(15곡)을 실행당 500명까지 미리 만들고, 나머지는 이번 주 탭을 열 때 만든다.
12주가 지난 묶음은 같은 실행에서 지운다. 배포한 주에는 관리자 작업 화면에서 한 번 수동 실행한다.
취향 이웃 계산(`TASTE_NEIGHBOR_SYNC`, 매일 03:55, `APP_TASTE_SYNC_*`)도 외부 호출 없이 DB만 써서 `APP_TASTE_SYNC_ENABLED`(기본 켜짐)로 따로 켠다.
같이 평가한 아티스트가 5팀 이상인 모든 회원 쌍을 한 트랜잭션에서 통째로 다시 넣는다. 배포 직후에는 다음 새벽까지 비어 있으므로 한 번 수동 실행한다.
같은 곡 묶기(`SONG_VERSION_LINK`, 매일 05:50, `APP_SONG_VERSIONS_SYNC_*`)도 외부 호출 없이 DB만 써서 `APP_SONG_VERSIONS_SYNC_ENABLED`(기본 켜짐)로 따로 켠다.
아티스트 번호와 제목이 같고 길이 차이가 3초, 발매 연도 차이가 10년 이내인 곡을 묶어 평가 수와 평균을 합친다. 리뷰는 원래 곡에 그대로 둔다.
발매 연도를 모르는 곡은 연도를 비교하지 않는다.
새 곡은 저장할 때 바로 묶이지만 이미 저장된 곡은 이 작업이 묶으므로, 처음 배포한 직후 관리자 작업 화면에서 한 번 수동 실행한다.
한 사람이 양쪽에 모두 평가한 곡은 묶지 않고 실행 결과에 건수만 남긴다.

검색 창은 방문자의 브라우저가 iTunes에 직접 묻는다. 서버의 iTunes 한도(분당 약 20회)를 모든 방문자가 나눠 쓰지 않게 하기 위해서다.
아이폰은 Apple이 음악 앱 주소로 돌려보내 실패하므로 서버(`/api/music/search`, `/api/music/artists`)로 묻고, 서버는 결과를 하루 저장한다.
검색에 "곡을 불러오지 못했습니다"가 자주 보이면 백엔드 로그에서 `iTunes 호출 실패: HTTP 403` 또는 `429`를 찾는다.

### Cloudflare Pages

| 변수 | 값 | 용도 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `https://api.wavespace.site/api` | 빌드 시 포함. 비밀값을 넣지 않는다 |
| `VITE_MEDIA_BASE_URL` | `https://media.wavespace.site` | 프로필 사진 공개 주소. 비우면 사진 표시·업로드 화면을 숨긴다 |
| `OG_API_BASE` | `https://api.wavespace.site` | 공유 링크 미리보기 Functions가 `/api/og/...`를 조회. 빠지면 미리보기 태그 없이 원본 페이지만 나간다 |
| `NODE_VERSION` | `22` | `frontend/.node-version`과 같게 |

미리보기 Functions의 요청은 Cloudflare 쪽 주소에서 나간다. 그래서 `/api/og` 횟수 제한(IP당 분당 120회)을
여러 사용자가 나눠 쓸 수 있다. 제한에 걸려도 Functions는 원본 페이지를 그대로 돌려준다(fail open).
배포 후 실제 `CF-Connecting-IP` 값을 로그로 확인한다.

네 값 모두 Production 환경에 등록한다. `VITE_*`는 빌드 때 번들에 들어가므로 값을 바꾸면 다시 배포해야 반영된다.

## 6. 배포 전 로컬 검증

```bash
./gradlew clean test
cd frontend && npm ci && npm run lint && npm run test:functions && npm run build
```

빌드 출력의 gzip 크기를 아래 상한과 비교한다. 넘으면 새로 들어온 것이 첫 화면에 정말 필요한지 먼저 확인한다.

| 파일 | 2026-12-15 | 상한 |
| --- | --- | --- |
| 화면 CSS `index-*.css` | 26.6kB | 30kB |
| 글꼴 선언 `pretendard-*.css` | 12.9kB | 글꼴을 바꿀 때만 변함 |
| 첫 진입 JS(`index` + `vendor-*`) | 136KiB | 145KiB |

```bash
docker build --build-arg REVISION=$(git rev-parse HEAD) -t wavespace-backend:local .
bash scripts/ci/verify-image.sh wavespace-backend:local $(git rev-parse HEAD)
bash scripts/ci/check-tracked-files.sh
git fetch origin && bash scripts/ci/check-migrations.sh
```

`verify-image.sh`는 Linux 셸(CI, VM, WSL, 또는 Docker CLI 컨테이너)에서 실행한다. `bash`, `docker compose`, `unzip`이 필요하다.
로컬은 기본값(`JAR_SOURCE=build`)으로 빌드한다. 로컬에서 만든 jar에는 Git에 없는 `application-local.properties`가 들어가므로
`prebuilt`로 빌드하면 `verify-image.sh`가 실패한다. `prebuilt`는 그 파일이 없는 CI 체크아웃의 jar 전용이다.
`check-tracked-files.sh`가 실패하면 배포 전에 추적을 해제하고, 비밀값이었다면 값 자체를 바꾼다.
`check-migrations.sh`는 커밋된 내용만 본다. 두 스크립트는 CI의 `Repository guards`에서도 돈다.

## 7. VM 최초 준비

이 VM은 Calfit 운영 서버다. 아래 작업은 사용자 승인 후 수행하고, 호스트 설정은 먼저 읽기만 한다.

1. 현황 확인: `df -h`, `docker system df`, `free -h`, `swapon --show`, `ss -ltn`(8090 비어 있는지),
   `systemctl status unattended-upgrades`, `sshd -T | grep -E 'passwordauthentication|permitrootlogin'`
2. 스왑이 없으면 4GB 스왑 파일을 만든다(2026-12-05 결정). 메모리가 부족할 때 OOM killer가 DB를 죽이는 상황을 막기 위해서다.
   호스트 설정이라 Calfit에도 적용된다.
   ```bash
   swapon --show; free -h; df -h /; findmnt -no FSTYPE /; ls -la /swapfile   # 스왑 없음, 여유 공간, ext4·xfs, 파일 없음 확인
   sudo fallocate -l 4G /swapfile        # ext4·xfs가 아니면 sudo dd if=/dev/zero of=/swapfile bs=1M count=4096
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   sudo cp /etc/fstab /etc/fstab.bak-$(date +%Y%m%d)
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   sudo systemctl daemon-reload          # 바뀐 fstab을 systemd에 반영
   sudo findmnt --verify                 # 0 errors 확인. 스왑 파일에 대한 "regular file" 경고는 정상
   echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf
   sudo sysctl --system | grep swappiness
   swapon --show; free -h
   ```
   - `vm.swappiness=10`은 메모리가 실제로 부족할 때만 스왑을 쓰게 한다(Ubuntu 기본 60). DB와 JVM이 평소에 스왑으로 밀려나 느려지는 것을 줄인다.
   - 스왑이 생기면 Docker가 `mem_limit`만 둔 컨테이너에 같은 크기의 스왑을 더 허용한다(`memswap_limit` 기본값이 한도의 2배).
     그래서 한도에 닿은 컨테이너가 바로 OOM으로 죽지 않고 느려질 수 있다. 감시에서 응답 지연이 보이면 `docker stats`로 확인한다.
   - 되돌리기: `sudo swapoff /swapfile`, `/etc/fstab`의 `/swapfile` 줄 삭제, `sudo rm /swapfile`, `/etc/sysctl.d/99-swappiness.conf` 삭제 후 `sudo sysctl --system`.
3. 저장소를 받는다.
   ```bash
   sudo git clone --branch main https://github.com/haengguk/wavespace.git /opt/wavespace
   ```
   기본 브랜치가 `dev`라 `--branch main`을 빼면 아직 배포하지 않은 Compose·스크립트를 받는다.
   비공개 저장소면 읽기 전용 deploy key를 쓴다.
4. 환경 파일을 만든다.
   ```bash
   sudo install -m 600 /dev/null /opt/wavespace/.env.prod
   ```
   그다음 `.env.example`을 보며 값을 직접 입력한다.
5. 볼륨을 만든다.
   ```bash
   sudo docker volume create wavespace_pg16
   ```
6. GHCR 패키지가 비공개면 `read:packages` 권한만 있는 토큰으로 로그인한다.
   ```bash
   sudo docker login ghcr.io
   ```
7. 백업 준비
   - `sudo apt install age`
   - 로컬 PC에서 `age-keygen -pq=false -o wavespace-backup-x25519.key`로 **X25519** 키 쌍을 만든다.
     age 1.4부터 기본값인 양자내성 키(`age1pq1...`)는 Ubuntu 24.04 `apt`의 age 1.1.1이 읽지 못해 서버 암호화가 실패한다.
     공개키는 `age1`로 시작하는 62자 한 줄이다(`age-keygen -y <키 파일>`로 다시 볼 수 있다).
     **개인키는 로컬 PC와 비밀번호 관리자 두 곳에 보관**하고, 공개키만 `/etc/wavespace/backup/recipients.txt`에 둔다.
   - `deploy/backup/backup.env.example`을 `/etc/wavespace/backup.env`로,
     `r2.env.example`을 `/etc/wavespace/backup/r2.env`로 복사해 채운다(chmod 600).
   - R2 토큰은 `wavespace-db-backups` 버킷 하나로 범위를 제한한다. 30일 보존은 버킷 수명 주기 규칙으로 설정한다.
     서버가 원격 백업을 지우지 않게 하기 위해서다. 가능하면 버킷 잠금도 건다.
8. 백업 타이머를 설치한다(최초 배포 후 활성화).
   ```bash
   sudo cp /opt/wavespace/deploy/systemd/wavespace-backup.* /etc/systemd/system/
   sudo systemctl daemon-reload
   ```

## 8. 터널과 Pages

1. Cloudflare Zero Trust의 기존 Calfit 터널에 공개 호스트 이름 `api.wavespace.site`를 추가하고 서비스를 `http://127.0.0.1:8090`으로 둔다.
   **Calfit 호스트 이름과 cloudflared 설정 파일은 수정하지 않는다.**
2. Pages 프로젝트를 다음과 같이 설정한다(Workers 프로젝트가 아니라 Pages 프로젝트).
   - 저장소 `haengguk/wavespace` 연결, Production branch `main`
     (이름을 바꾸기 전에 연결해서 Pages 설정 화면에는 `haengguk/mymusicopinions`로 표시된다)
   - Framework preset `None`, 루트 `frontend`, 빌드 명령 `npm ci && npm run build`, 출력 `dist`
   - 5절의 환경 변수
   - `main`에 배포할 커밋이 올라가기 전에는 Pages가 `main`의 예전 코드를 빌드한다. 커스텀 도메인은 최초 배포 때 연결해도 된다.
3. Pages 커스텀 도메인 `wavespace.site`, `www.wavespace.site`를 연결한다.
4. 화면이 백엔드보다 먼저 나가지 않도록 배포 시작을 `Release`에 맡긴다. 끝나기 전까지는 지금처럼 main 병합 때 Pages가 바로 배포한다.
   1. Pages 프로젝트에 배포 훅(deploy hook)을 만든다. 브랜치는 `main`. 주소만 알면 누구나 빌드를 돌릴 수 있으므로 비밀값으로 다루고,
      새어 나갔으면 지우고 다시 만든다.
   2. GitHub Settings → Environments에 `pages`를 만든다. 승인자 없음, 배포 브랜치는 `main`만. 훅 주소를 이 환경의 비밀값
      `PAGES_DEPLOY_HOOK_URL`로 넣는다. 저장소 비밀값으로 두면 다른 브랜치의 워크플로도 읽을 수 있다.
   3. Pages 설정 Build → Branch control에서 production 자동 배포를 끄고, Preview branch는 None으로 둔다.
   4. GitHub 저장소 변수 `PAGES_DEPLOY_ENABLED`를 `true`로 만든다. 지우거나 `true`가 아닌 값으로 바꾸면 `Release`는 화면을 배포하지 않으므로,
      그때는 3번의 자동 배포를 다시 켠다.
5. `public/_redirects`(SPA 경로), `_routes.json`(Functions 범위), `_headers`가 결과물에 포함되는지 확인한다.
6. 프로필 사진 저장소(R2)
   - 버킷 `wavespace-media`를 Standard 클래스로 만들고 커스텀 도메인 `media.wavespace.site`를 연결한다. `r2.dev` 공개 주소는 끈다.
   - 이 버킷 하나에만 Object Read & Write 권한을 준 토큰을 발급해 5절의 `R2_*` 값으로 넣는다. 백업 토큰과 따로 만든다.
   - 연결 후 `.jpg` 응답의 `cf-cache-status`로 캐시되는지 확인하고, 안 되면 캐시 규칙을 추가한다.
     객체에는 `Cache-Control: public, max-age=31536000, immutable`이 붙는다.
   - 사진은 회원이 다시 올릴 수 있는 데이터로 보고 따로 백업하지 않는다. 토큰이 유출되면 폐기하고 새로 발급한다.

## 9. 최초 배포

1. 배포 전 점검: 6절 검증, `main` 브랜치가 배포할 커밋인지, CORS·API 주소가 실제 도메인인지 확인한다.
2. main의 GitHub Actions `Release`에서 `Release plan`이 끝나면 실행 요약에 배포 명령이 나온다.
3. VM에서 실행한다. 빈 DB 최초 배포라 배포 직전 백업은 자동으로 생략된다.
   ```bash
   cd /opt/wavespace && sudo git pull --ff-only
   sudo bash scripts/ops/deploy.sh ghcr.io/haengguk/wavespace-backend@sha256:<digest>
   ```
4. 로그를 확인한다: `sudo docker compose -p wavespace logs backend-blue backend-green | grep -E 'Flyway|Successfully applied|validate|prod'`
   - Flyway 최종 버전, Hibernate validate 성공, `prod` 프로필, 시드 비활성
5. 외부에서 `https://api.wavespace.site/actuator/health/readiness`가 `{"status":"UP"}`인지,
   `https://api.wavespace.site/actuator/info`의 `revision`이 배포한 커밋인지 본다.
   Calfit `https://api.calfit.co.kr` 헬스체크도 그대로인지 확인한다.
6. Pages 배포 후 12절 점검 목록을 수행한다. Pages 자동 배포를 껐다면(8절) `Release`의 `Deploy and confirm frontend`가 화면을 배포한다.
7. 백업 타이머를 켜고 첫 백업을 실행한다.
   ```bash
   sudo systemctl enable --now wavespace-backup.timer
   sudo systemctl start wavespace-backup.service
   ```
   백업을 로컬 PC로 받아 `restore-check.sh`로 복원을 확인한다.

## 10. 업데이트 배포

평소에는 dev → main PR을 병합하면 배포된다([승인·배포·되돌리기](#승인배포되돌리기)). 아래 명령은 VM의 자동 배포를 켜기 전,
배포 요약에 "수동 배포 필요"가 나왔을 때, GitHub을 쓸 수 없을 때 VM에서 직접 실행한다.

```bash
cd /opt/wavespace && sudo git pull --ff-only
sudo bash scripts/ops/deploy.sh ghcr.io/haengguk/wavespace-backend@sha256:<새 digest>
```

- `deploy.sh`의 순서
  1. Compose 설정, 이미지 pull과 구조(arm64), 프록시 설정, 남은 메모리(1.5GB) 확인. 하나라도 맞지 않으면 아무것도 바꾸지 않고 멈춤
  2. **배포 직전 백업**
  3. 쉬는 색(blue 또는 green)에 새 버전을 띄우고 Docker 헬스체크(readiness) 대기. 이전 버전은 계속 응답
  4. 프록시가 새 버전을 보게 바꾸고, 8090을 거쳐 새 커밋이 응답하는지 확인
  5. 이전 버전이 처리 중이던 요청이 끝나기를 기다린 뒤(최대 140초) 이전 버전 종료
- 3번이나 4번에서 실패하면 연결과 프록시 설정을 이전 버전으로 되돌리고 새 버전만 끈다. 꺼진 새 버전의 로그는 다음 배포까지 남는다.
- 배포가 끝나면 `curl -s https://api.wavespace.site/actuator/info`의 `revision`이 배포한 main 커밋인지 확인한다.
  `unknown`이면 CI가 아닌 곳에서 `REVISION` 없이 만든 이미지다.
- 배포 중에는 백엔드가 두 개라 메모리를 약 1GB 더 쓴다. 정기 작업은 DB에서 하나만 실행된다([3절](#3-공유-vm-규칙)).
- 프록시 이미지나 `proxy` 정의가 바뀐 배포는 프록시 컨테이너를 다시 만드느라 1~2초 끊긴다.
- 배포가 중간에 끊겼으면 같은 명령을 다시 실행한다. 두 버전이 함께 켜져 있으면 이전 버전을 끈다.
- `git pull`은 Compose·스크립트 변경을 가져오고, 이미지는 digest로 따로 고른다. Compose 변경이 있는 배포는 diff를 먼저 확인한다.
- 이력은 `/opt/wavespace/.ops/deploy-history.log`, 직전 정상 이미지는 `.ops/previous-image`에 남는다.
- 지금 켜진 색은 `sudo cat /opt/wavespace/.env.image`의 `COMPOSE_PROFILES`나 `docker ps`로 본다.
  `.ops/proxy`의 파일과 `.env.image`는 손으로 고치지 않는다.

| 상황 | 명령 |
| --- | --- |
| 직전 버전으로 되돌리기 | `sudo bash scripts/ops/deploy.sh --rollback`. 끊기지 않으며 1분쯤 걸린다 |
| `.env.prod`를 고친 뒤 적용 | `sudo bash scripts/ops/deploy.sh --recreate` |
| 직전 버전이 새 스키마에서 뜨지 않는 릴리스 | `sudo bash scripts/ops/deploy.sh --stop-first <이미지@digest>`. 이전 버전을 먼저 끄므로 30초~1분 끊긴다 |

### 프록시 최초 도입(1회)

`backend` 컨테이너가 8090을 직접 쓰던 VM을 처음 바꿀 때의 순서다. 운영 파일이 바뀐 릴리스라 자동 배포되지 않는다.

1. VM에서 `free -h`의 `available`이 2GB 이상인지, `grep DB_POOL_MAX_SIZE .env.prod`가 13 이하인지 본다.
2. 릴리스를 승인한 뒤 배포 요약의 명령(`git pull --ff-only`와 `deploy.sh`)을 실행한다.
   새 버전이 먼저 뜨고, 옛 컨테이너가 8090을 놓은 뒤 프록시가 이어받는다. 이때 1~3초 끊긴다.
3. `docker ps`에 `wavespace-proxy-1`과 `wavespace-backend-blue-1`이 `healthy`이고 `wavespace-backend-1`이 없는지 본다.
4. 휴대폰 등 다른 망에서 로그인과 프로필 사진 올리기를 해 본다. 접속자 IP와 업로드가 프록시를 거쳐 전달되는지 확인하는 것이다.
5. GitHub에서 `Release`의 실패하거나 경고로 끝난 확인 작업을 다시 실행해 화면까지 배포한다.

프록시가 새 버전으로 연결하지 못하면 스크립트가 옛 컨테이너를 다시 켠다. 이 한 번만은 되돌아오는 데 기동 시간(30초~1분)만큼 끊긴다.

### 전환 방식 확인 기록

2026-12-30, 로컬 PC(amd64)의 격리된 Docker 29에서 운영과 같은 `/opt/wavespace` 배치로 확인했다.
초당 300건쯤 요청을 계속 보내면서 배포했고 실패한 요청은 재시도하지 않고 셌다. ARM64 VM과 Cloudflare Tunnel을 거친 확인은 아직이다.

| 항목 | 결과 |
| --- | --- |
| 평소 배포 | 요청 19,291건 중 실패 0건. 약 50초 |
| 전환 도중에 걸친 요청(DB를 기다리는 조회, 천천히 보내는 본문) | 둘 다 끝까지 응답을 받았고 이전 버전은 그 뒤에 꺼짐 |
| 뜨지 않는 이미지 | 실패 0건. 11초 만에 새 버전만 끄고 이전 버전이 계속 응답 |
| `--rollback` | 실패 0건. 약 40초 |
| Docker를 다시 시작 | 컨테이너 IP가 서로 바뀌었지만 켜져 있던 색으로 연결. 꺼진 색은 켜지지 않음 |
| 프록시 최초 도입 | 0.9초, 2.3초 끊김(두 번). PostgreSQL 컨테이너는 그대로 |
| 프록시 최초 도입 실패 | 옛 컨테이너로 복귀. 약 46초 끊김 |
| `--stop-first` | 약 33초 끊김. 새 버전이 뜨지 않으면 이전 버전을 다시 켬(약 41초) |
| 잘못된 `nginx.conf` | 문법 오류는 아무것도 바꾸기 전에 멈춤. 문법이 맞는 오류는 약 14초 끊긴 뒤 이전 설정으로 복귀 |
| 연결을 넘긴 직후 스크립트 강제 종료 | 새 버전이 계속 응답. 같은 명령을 다시 실행하면 이전 버전을 끔 |
| 접속자 IP별 로그인 제한, 1.9MB·3MB 업로드, 응답 헤더 | 백엔드에 직접 요청했을 때와 같음 |

### 자동 배포

VM의 `wavespace-deploy.timer`가 5분마다 GHCR의 `production` 태그를 보고, 지난번에 처리한 digest와 다르면 위의 `deploy.sh`를 실행한다.
GitHub은 태그만 옮기고 VM에 접속하지 않는다. 설치해도 `AUTO_DEPLOY_ENABLED=true`로 바꾸기 전에는 아무것도 배포하지 않는다.

- 기준은 "지금 배포된 이미지와 다른가"가 아니라 "태그가 바뀌었는가"다. 그래서 VM에서 한 수동 배포와 `--rollback`을 되돌리지 않는다.
- 처리한 digest는 `/opt/wavespace/.ops/production-seen`에 남는다. 배포에 실패한 digest도 기록하므로 되풀이하지 않는다.
- 02:45~06:00(한국 시간), 보류 파일이 있을 때, 백업이나 수동 배포가 도는 동안에는 미루고 다음 주기에 다시 본다.
- 이미지의 저장소 라벨과 커밋 라벨을 확인하고, 그 커밋이 `main`에 있을 때만 배포한다.
- `compose.prod.yaml`, `scripts/ops`, `deploy`가 VM의 파일과 다르면 배포하지 않는다. VM에서 직접 고친 파일이 있어도 같다.
- 성공하면 오래된 백엔드 이미지를 지우고 현재·직전·그 이전 정상 이미지 3개를 남긴다.

설치 전에 백업이 정상이고(11절) GHCR에 `production` 태그가 있어야 한다.

```bash
cd /opt/wavespace && sudo git pull --ff-only
sudo install -m 600 deploy/auto-deploy/deploy.env.example /etc/wavespace/deploy.env   # 감시 URL은 직접 입력
sudo cp deploy/systemd/wavespace-deploy.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo bash scripts/ops/auto-deploy.sh --mark-seen      # production-seen 초기화. 켜자마자 배포되는 것을 막는다
sudo bash scripts/ops/prune-images.sh --dry-run       # 지울 이미지 미리 보기
sudo sed -i 's/^AUTO_DEPLOY_ENABLED=.*/AUTO_DEPLOY_ENABLED=true/' /etc/wavespace/deploy.env
sudo systemctl enable --now wavespace-deploy.timer
systemctl list-timers wavespace-deploy.timer
```

| 하고 싶은 것 | 방법 |
| --- | --- |
| 잠시 멈춤 | `sudo touch /opt/wavespace/.ops/auto-deploy.hold`. 파일을 지우면 다시 배포한다 |
| 완전히 끄기 | `sudo systemctl disable --now wavespace-deploy.timer` |
| 이번 릴리스 건너뛰기 | `sudo bash scripts/ops/auto-deploy.sh --mark-seen` |
| 실패한 digest 다시 시도 | 원인을 고친 뒤 `sudo bash scripts/ops/deploy.sh <이미지@digest>`. 또는 `sudo rm /opt/wavespace/.ops/production-seen` 후 다음 주기를 기다림 |
| 기다리지 않고 확인 | `sudo systemctl start wavespace-deploy.service` |
| 로그 | `journalctl -u wavespace-deploy.service --since today`, `sudo cat /opt/wavespace/.ops/deploy-history.log` |

| 로그 | 뜻과 조치 |
| --- | --- |
| `운영 파일이 커밋 … 과 달라 수동 배포 필요` | 뒤에 나온 파일을 확인하고 새 환경 변수가 있으면 `.env.prod`를 먼저 채운 뒤, 10절 처음의 `git pull`과 `deploy.sh`로 배포한다 |
| `main에 없는 커밋으로 만든 이미지`, `라벨이 다름` | `production` 태그를 누가 옮겼는지 GitHub Actions 실행 기록부터 확인한다. 태그를 되돌릴 때까지 5분마다 실패로 남는다 |
| `자동 배포 실패` | 이전 버전이 계속 응답하는지 바로 위 `deploy.sh` 로그에서 확인한다 |
| `태그 조회 실패(HTTP 404)` / `(HTTP 401·403)` | `production` 태그가 없음 / 패키지가 비공개로 바뀜 |
| `레지스트리를 확인하지 못함` | 연결 오류나 레지스트리 장애. 다음 주기에 다시 본다. 계속되면 VM의 외부 연결을 확인한다 |

- 배포가 도는 동안 `wavespace-deploy.service`를 멈추지 않는다. 이전 버전을 끄기 전에 끊기면 두 버전이 함께 켜져 있게 된다. 타이머를 끄는 것은 괜찮다.
- `DEPLOY_PING_URL`을 넣으면 성공은 그 주소로, 실패는 뒤에 `/fail`을 붙여 신호를 보낸다. 실패한 뒤 수동으로 배포하면 성공 신호가 가지 않으므로
  감시 서비스에서 직접 정리한다.

### FE/BE 순서

`Release`는 백엔드가 운영에 반영된 것을 확인한 뒤에 화면을 배포한다. 그래서 새 API와 그 API를 쓰는 화면을 한 PR에 넣어도 된다.

- 새 백엔드와 옛 화면이 함께 도는 시간은 남는다(몇 분, 열어 둔 탭은 새로 고칠 때까지). API 변경은 하위 호환으로만 한다.
- 백엔드 승인을 기다리거나 배포에 실패하면 같은 main에 있는 화면 변경도 나가지 않는다. 화면만 고친 PR을 그 뒤에 병합해도 같다.
- 화면 배포 요청은 커밋을 고를 수 없고 main의 최신 커밋을 빌드한다. 기다리는 사이 main에 새 커밋이 들어오면 그 릴리스에 화면 배포를 넘긴다.
- 저장소 변수 `PAGES_DEPLOY_ENABLED`가 `true`가 아니면 이 순서를 지키지 않는다. Pages가 main 병합 때 바로 배포한다(8절 4번).

### 마이그레이션 규칙

- 적용된 Flyway 파일은 수정하지 않는다. 변경은 새 버전으로만 한다.
- 컬럼 삭제·이름 변경은 한 번에 하지 않는다. 추가 → 코드 전환 → 다음 배포에서 제거 순서로 나눈다.
  이렇게 해야 이전 이미지로 롤백해도 새 스키마에서 Hibernate validate가 통과한다.
- 새 `NOT NULL` 열은 기본값과 함께 추가한다. 이전 이미지는 그 열을 모른 채 INSERT하므로 기본값이 없으면 롤백한 뒤 저장이 실패한다.
  CI는 기동까지만 확인해서 이 경우를 잡지 못한다.
- main으로 가는 PR에서 CI가 직전 이미지로 되돌릴 수 있는지 확인하고, 안 되면 머지를 막는다.
  의도한 변경이면 PR에 `rollback-incompatible` 라벨을 붙이고 실패한 작업만 다시 실행한다.
  이때는 직전 버전으로 되돌릴 수 없으므로 배포 전에 복구 방법을 정해 둔다. 승인하기 전에 `sudo touch /opt/wavespace/.ops/auto-deploy.hold`로
  자동 배포를 멈추고, 승인한 뒤 배포 요약에 나온 `--stop-first` 명령을 VM에서 실행한다.
- 마이그레이션은 이전 버전이 요청을 받는 동안 돈다. 큰 표를 오래 잠그는 문장(값을 채우는 `UPDATE`, 인덱스 생성 등)은 그동안 화면을 멈추게 하므로
  걸리는 시간을 먼저 재 보고, 길면 나누거나 `CREATE INDEX CONCURRENTLY`를 쓴다(Flyway가 트랜잭션 밖에서 실행하도록 설정해야 한다).
- `flyway clean`, 운영 DB 초기화, 데이터 삭제 마이그레이션, `baseline-on-migrate=true` 상시 설정을 금지한다.

### 승인·배포·되돌리기

평소에는 병합이 곧 배포 승인이다. 되돌리기 어렵거나 사람이 먼저 할 일이 있는 백엔드 배포만 GitHub에서 따로 승인한다.
배포는 GHCR의 `production` 태그를 새 이미지로 옮기는 것뿐이고, GitHub은 VM에 접속하지 않는다.

1. dev → main PR을 병합하면 `Release`가 돈다. 비교 기준은 직전 푸시가 아니라 지금 운영 중인 커밋이라,
   배포하지 않고 넘어간 변경도 다음 릴리스에 함께 들어간다.
2. 실행 화면의 `배포 계획` 요약 맨 위에 **승인 없이 바로 배포** 또는 **승인 필요**와 그 이유가 나온다. 이유가 하나라도 있으면 멈추고 기다린다.

   | 승인이 필요한 이유 | 승인하기 전에 할 일 |
   | --- | --- |
   | 기존 데이터나 구조를 지우거나 바꾸는 마이그레이션 | SQL과 지난 백업을 확인한다. 이미지를 되돌려도 DB는 돌아오지 않는다 |
   | 직전 버전으로 되돌릴 수 있는지 확인되지 않음 | 배포에 실패했을 때의 복구 방법을 먼저 정한다 |
   | VM에 환경 변수를 먼저 넣어야 함 | VM `.env.prod`에 넣는다 |
   | VM이 스스로 배포하지 않음 | 승인한 뒤 요약에 나온 명령을 VM에서 실행한다 |
   | 앞선 배포가 아직 반영되지 않았거나 VM에서 되돌린 상태 | 이유부터 확인한다. 몇 분 간격으로 병합했다면 앞 배포가 끝난 뒤 승인한다 |
   | 되돌렸거나 배포하지 못한 버전의 변경이 다시 나감 | 문제를 고친 커밋이 들어 있는지 확인한다 |
   | 비교할 운영 커밋이 없음 | 첫 배포가 아니라면 `production` 태그부터 확인한다 |

3. 승인할 때는 `Review deployments`에서 `production`을 승인한다.
4. 태그를 옮기기 직전에 시각을 본다. 02:45~06:00 KST에는 배포하지 않고 실패한다. 06:00 이후 실패한 작업만 다시 실행하면 되고, 승인을 다시 받지 않는다.
5. `Confirm production commit`이 최대 30분 동안 운영의 커밋과 readiness를 확인한다.
6. 화면이 바뀌었으면 `Deploy and confirm frontend`가 Pages에 배포를 요청하고, `https://wavespace.site/version.json`이 그 커밋으로 바뀌어
   첫 화면 스크립트가 열릴 때까지 최대 20분 확인한다. 화면만 바뀐 릴리스는 승인 없이 이 단계로 온다.

승인이 필요한지는 `scripts/ci/release-plan.sh`의 `collect_reviews`, 위험한 SQL 문장은 `scripts/ci/_migrations.sh`가 정한다.
기존 값을 채우는 `UPDATE`도 승인 대상이다. 새 표·열·인덱스 추가와 제약 교체는 아니다.

VM이 스스로 배포하는지는 두 가지로 갈린다.

| 상황 | 태그를 옮긴 뒤 | 30분 안에 바뀌지 않으면 |
| --- | --- | --- |
| 저장소 변수 `AUTO_DEPLOY_ENABLED`가 `true`이고 운영 파일 변경 없음 | VM이 태그를 보고 배포 | 실패. VM 로그 확인 |
| 변수가 없거나 `true`가 아님(VM 타이머 설치 전), 또는 `compose.prod.yaml`·`scripts/ops`·`deploy` 변경 | 요약의 명령을 VM에서 실행 | 경고로 끝나고 화면도 배포하지 않음. 배포한 뒤 이 작업만 다시 실행하면 확인과 화면 배포가 이어짐 |

- `AUTO_DEPLOY_ENABLED`는 VM에 자동 배포 타이머를 켠 다음 Settings → Secrets and variables → Actions → Variables에 만든다.
  타이머를 오래 꺼 둘 때는 `false`로 바꾼다. 비밀값이 아니다.
- 초록불이어도 경고가 있으면 아직 배포되지 않은 상태다. `curl -s https://api.wavespace.site/actuator/info`로 확인할 수 있다.
- 되돌리기: Actions → `Release` → Run workflow에서 브랜치를 **`main`** 으로 바꾸고 `digest`에 되돌릴 이미지의 `sha256:…`를 넣는다.
  빌드 없이 요약 → 태그 이동 → 확인만 돈다. 되돌릴 버전에 없는 마이그레이션이 이미 적용됐으면 승인을 먼저 받는다.
  main에서 만든 이 저장소의 이미지만 받는다.
  직전 digest는 지난 `Release` 요약의 `production 태그 이동 완료`에 있다. DB는 되돌리지 않는다.
- 화면은 되돌리지 않는다. 화면을 되돌리려면 Cloudflare Pages의 Deployments에서 이전 production 배포로 롤백한다.
  다음 릴리스가 main의 화면을 다시 배포하므로, 고친 화면을 다음 병합에 넣는다.
- 급하면 VM에서 `sudo bash scripts/ops/deploy.sh --rollback`을 먼저 실행하고, 위 방법으로 `production` 태그도 맞춘다.
  태그를 그대로 두면 다음 릴리스의 비교 기준이 실제 운영과 어긋난다.
- 승인을 기다리는 릴리스가 둘이면 새것을 승인한다. 나중에 옛것을 승인해도 운영보다 오래된 커밋이라 태그를 옮기지 않고 실패한다.
- 화면 배포가 실패하면 백엔드는 이미 새 버전이다. Pages의 Deployments에서 빌드 기록을 보고, 고친 뒤 실패한 작업만 다시 실행한다.
- `production` 태그를 손으로 옮기지 않는다. `sha-<커밋>` 태그와 같은 이미지를 가리켜야 한다.
- 저장소가 공개라 요약과 로그도 누구나 본다. 환경 변수는 이름만 나온다.

## 11. 백업·복원·롤백

- 매일 03:00 `wavespace-backup.timer`가 백업한다. 배포할 때마다 `predeploy` 백업이 추가로 남는다.
- 로컬은 7일 보관한다. R2는 버킷 수명 주기 규칙으로 30일 보관한다.
- `youtube_videos`는 구조만 백업하고 내용은 뺀다. YouTube API 약관상 30일까지만 보관할 수 있고, 비어 있으면 곡 화면을 열 때 다시 검색해 채운다.
- 월 1회 R2에서 최신 백업을 로컬 PC로 받아 복원을 확인한다.
  ```bash
  bash scripts/ops/restore-check.sh wavespace_daily_YYYYMMDD_HHMMSS.dump.age ~/wavespace-backup-x25519.key \
    ghcr.io/haengguk/wavespace-backend@sha256:<digest>
  ```
  - 임시 PostgreSQL에 복원하고 운영 이미지를 붙여 Flyway·Hibernate validate·readiness를 확인한 뒤 컨테이너를 지운다.
- 분기 1회 age 개인키 사본과 비밀값 사본이 실제로 열리는지 확인한다.
- 애플리케이션 롤백: `sudo bash scripts/ops/deploy.sh --rollback`(직전 정상 이미지). DB는 되돌리지 않는다.
- 데이터 손상: 백업을 별도 DB에 먼저 복원해 범위를 확인한 뒤 복구 방법을 정한다. 검증하지 않은 덤프로 운영 DB를 덮어쓰지 않는다.

### 복구 목표

- RPO: 최대 24시간(일일 백업). 배포 직전에는 추가 백업이 있다.
- RTO 목표: 이미지 문제는 10분 안, VM 손실은 반나절 안
- VM 손실 시 순서:
  1. 새 VM을 만든다. Calfit과 함께 복구한다.
  2. Docker, age, cloudflared를 설치하고 터널을 연결한다.
  3. 비밀번호 관리자에서 `.env.prod`를 복원한다.
  4. R2 최신 백업을 복호화해 새 볼륨에 `pg_restore`한다.
  5. 마지막 정상 digest로 `deploy.sh`를 실행한다.
  6. 헬스체크와 터널 경로를 확인한다.

## 12. 배포 후 점검

- `/actuator/info`의 `revision`과, 화면을 배포했으면 `https://wavespace.site/version.json`의 `revision`이 배포한 커밋인지
- `/` 첫 화면과 직접 URL 새로고침, 공유 링크 미리보기(OG 태그)
- 회원가입·메일 인증, 로그인, 새로 고친 뒤 로그인 유지(리프레시 쿠키), 로그아웃
- 소셜 로그인(설정한 제공자만)
- 음악·아티스트 검색, 곡·앨범 상세와 공개 리뷰 조회
- 리뷰·게시글·댓글 작성·수정·삭제와 작성자 외 차단
- 좋아요·즐겨찾기, 마이페이지 수정과 활동 목록
- 인증 없는 공개 GET 허용, 인증 없는 변경 API 차단
- 공연 탐색·공연 상세, 아티스트 공연 탭, 세트리스트 상세(키를 넣었을 때만). 목록·상세·푸터에 KOPIS 출처 문구가 있는지
- 로그에 JWT, DB 접속 정보, 비밀번호, 스택트레이스가 없는지. KOPIS·setlist.fm 키가 요청 주소째 찍히지 않는지
- 다음 날 02:00~05:30 배치 결과(관리 화면 '작업' 탭 또는 로그)와 03:00 백업 결과(공연 로그는 15절)

동시 좋아요는 PostgreSQL 통합 테스트로 확인한다. 화면에서 몇 번 눌러 보는 것으로 대신하지 않는다.

### 화면이 열리지 않을 때(없는 파일과 캐시)

2026-12-22 배포 직후 모든 주소에서 '화면을 불러오지 못했습니다'가 나왔다. 새 `index.html`은 받았는데 새 첫 실행 파일이 아직
퍼지지 않은 사이에 요청이 들어왔고, Pages가 그 자리에 `index.html`을 200으로 주면서 `/assets/*`의 1년 캐시까지 붙여
Cloudflare 앞단에 HTML이 저장됐다.

- `frontend/public/assets/404.html`과 `frontend/public/fonts/404.html`을 지우지 않는다. 이 파일이 있으면 그 폴더의 없는 파일은
  404로 답하고, Pages가 우리 캐시를 떼고 `no-store`를 붙인다. `public/404.html`은 만들지 않는다. 화면 주소까지 404가 된다.
- 배포 뒤 첫 실행 파일은 브라우저와 같은 조건으로 확인한다. Cloudflare는 `Origin` 헤더가 있는 요청을 따로 저장하므로
  헤더 없이 부르면 정상으로 보일 수 있다. 결과는 `application/javascript`여야 한다.

```bash
U=https://wavespace.site
F=$(curl -s $U/ | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)
curl -s -o /dev/null -H "Origin: $U" -H 'Accept-Encoding: br' -w '%{http_code} %{content_type}\n' "$U$F"
```

- `text/html`이 나오면 Cloudflare 대시보드의 `wavespace.site` → Caching → Configuration → **Purge Everything**으로 지운다.
  대시보드의 주소 하나 지우기(Custom Purge)는 `Origin` 헤더로 저장된 사본을 지우지 못한다. DB와 R2 원본에는 영향이 없다.
- 캐시를 지운 뒤에도 오류가 남은 브라우저는 오류 화면의 새로고침 단추나 Ctrl+Shift+R로 푼다. F5는 저장된 파일을 다시 쓴다.

### CSP 보고 단계와 차단 전환

`frontend/public/_headers`의 CSP는 두 줄이다.

- `Content-Security-Policy`: 배포하면 바로 막는다. 스크립트 출처(`script-src`)와 자원 주소를 타지 않는 `frame-ancestors`·
  `base-uri`·`form-action`·`object-src`만 있다.
- `Content-Security-Policy-Report-Only`: 이미지·음원·요청 주소까지 담은 전체 정책이다. 허용 목록 밖의 리소스를 콘솔에
  기록만 하고 막지는 않으므로 목록에서 빠진 주소가 있어도 운영 화면은 깨지지 않는다.

이미지는 외부 호스트가 예고 없이 바뀐다. 2026-12-15 로컬 점검에서 위키미디어 사진이 `thumb.wikimedia.org`로 이동하도록 바뀐
것이 드러났다. 그래서 이미지·음원·요청 주소는 아래 순서로 운영에서 확인한 뒤에 막는다.

1. 보고 단계로 배포한 뒤 브라우저 개발자 도구 콘솔을 켜고 다음 화면을 차례로 연다.
   첫 화면, 로그인·회원가입, 음악 찾기(곡·앨범·아티스트·장르), 곡 상세(미리듣기 재생, 연결된 영상), 앨범·아티스트 상세,
   리뷰·리스트·회원·커뮤니티 목록, 공연 목록·상세, 프로필 사진·리스트 배너가 있는 화면, 개인정보처리방침.
2. 콘솔에 `[Report Only]`로 시작하는 CSP 위반이 없으면 `_headers`의 강제 줄을 지우고 Report-Only 줄의 헤더 이름을
   `Content-Security-Policy`로 바꿔 배포한다. `securityHeaders.test.js`의 두 정책 비교도 한 정책에 맞춰 고친다.
   위반이 있으면 그 주소가 정상 리소스인지 확인하고 해당 지시어(`img-src`, `media-src` 등)에 추가한 뒤 1부터 다시 한다.
3. 전환 뒤에도 같은 화면을 한 번 더 열어 이미지·미리듣기·영상이 나오는지 확인한다. 문제가 생기면 전환 전의
   두 줄로 되돌려 배포한다.

- Cloudflare Web Analytics는 Pages가 스크립트를 주입하므로 `script-src`에 `https://static.cloudflareinsights.com`을 넣어 두었다.
  결과는 같은 출처의 `/cdn-cgi/rum`으로 보내 `connect-src`는 `'self'`로 충분하다. 스크립트 주소에 버전 경로가 붙으므로
  전체 주소가 아니라 호스트로 허용한다.
- Pages가 스크립트를 주입하는 기능을 더 켜면 그 주소도 `script-src`·`connect-src`에 넣어야 한다. 넣지 않으면 화면은 정상으로
  뜨지만(첫 화면의 실패 안내는 우리 출처의 모듈에만 반응) 그 기능은 동작하지 않는다.
- `index.html`의 인라인 스크립트를 고치면 `script-src`의 `sha256-` 값도 바꿔야 한다. 어긋나면
  `frontend/src/utils/securityHeaders.test.js`가 실패한다.
- `_headers`는 한 줄 2,000자 제한이 있고, Pages Functions가 만든 응답에는 적용되지 않는다. 상세 화면(곡·앨범·아티스트·리뷰·
  리스트·회원·글·공연·세트리스트)은 함수가 정적 응답을 받아 메타 태그만 바꿔 돌려주므로, 배포 뒤 `curl -sI https://wavespace.site/songs/1`로
  `content-security-policy`가 붙는지 확인한다. 없으면 `functions/_lib/handler.js`에서 직접 넣는다.

## 13. 감시와 알림

다음 네 가지를 외부 서비스로 감시한다. 어떤 서비스를 쓸지는 정해야 한다.

- 외부 업타임 체크: `https://api.wavespace.site/actuator/health/readiness`
- 백업 성공 신호: `/etc/wavespace/backup.env`의 `BACKUP_PING_URL`. 신호가 끊기면 알림을 받는다.
- 자동 배포 결과: `/etc/wavespace/deploy.env`의 `DEPLOY_PING_URL`(선택). 배포할 때만 신호를 보내므로 주기 감시가 아니라
  실패 신호(`/fail`)로 알림을 받게 설정한다.
- 디스크: 백업 스크립트가 80%에서 경고하고 90%에서 실패한다. 실패하면 성공 신호가 끊겨 알림으로 이어진다.

## 14. 배포 완료 기록

비밀값을 빼고 남긴다.

- 프론트엔드와 API 주소
- 배포 커밋과 이미지 digest
- Flyway 최종 버전
- 백업 시각과 복원 확인 여부
- 실행한 테스트와 점검 결과
- 남은 작업과 직전 정상 digest

## 15. 공연·세트리스트 운영

공연은 KOPIS(공연예술통합전산망), 지난 공연의 곡 목록은 setlist.fm에서 가져온다.
새 포트·볼륨은 없고 VM 바깥으로 나가는 호출만 늘어난다.

| 구분 | 동작 |
| --- | --- |
| KOPIS 동기화 | 매일 05:30. 대중음악 [오늘−90일, 오늘+180일] 목록을 받고, 상세·시설 조회는 실행당 500회까지(1.5초 간격) |
| 아티스트 연결 | 동기화가 끝나면 같은 실행에서 공연명·출연진을 아티스트 별칭과 맞춘다. 확실한 연결만 화면에 나온다 |
| MBID | 05:00 아티스트 사진 배치가 위키데이터 P434 → MusicBrainz 순으로 채운다. 실행당 200명 |
| setlist.fm | 사용자 요청 때만 호출. 서버 메모리 캐시 6시간, DB에 저장하지 않음. 하루 1,000회 예산, 429·503을 받으면 10분 정지 |

### 키 관리

| 키 | 주의 |
| --- | --- |
| `KOPIS_SERVICE_KEY` | 1인 1키·공유 금지. **발급 후 1년 만료** → 만료 한 달 전에 KOPIS에 연장을 요청한다. 3개월 동안 호출이 없으면 취소되지만 매일 배치가 돌면 해당 없다. 발급일을 키와 함께 비밀번호 관리자에 적어 둔다 |
| `SETLISTFM_API_KEY` | 비상업적 이용만 허용·공유 금지. 약관(2019년판)은 배포 직전에 다시 읽는다. 호출 한도는 setlist.fm 계정의 API 설정 화면에서 확인한다 |
| `YOUTUBE_API_KEY` | Google Cloud Console에서 발급한다. 키 제한은 API를 YouTube Data API v3 하나로, 애플리케이션을 VM의 공인 IP로 둔다. IP를 제한한 키는 로컬에서 쓸 수 없으므로 로컬용 키를 따로 만들어 `application-local.properties`의 `youtube.api.key`(Git 제외)에 넣는다. 약관상 앱 하나에 프로젝트는 하나만 두어야 하므로 같은 프로젝트에서 만들고, 로컬 검색도 하루 100회에 함께 센다. 비어 있거나 거절되면 곡 화면의 영상만 나오지 않는다. 검색은 프로젝트당 하루 100회까지이고(태평양 시간 자정에 초기화, 넘으면 요금 없이 막힘), 찾은 영상은 `youtube_videos`에 29일, 영상이 없던 곡은 7일 동안 두고 다시 검색하지 않는다. 한 사람이 다 쓰지 못하게 새 검색은 IP당 하루 20번까지다(넘으면 429, 서버를 다시 켜면 0부터). 하루 100회를 다 쓰면 초기화될 때까지 유튜브를 부르지 않고 IP 횟수도 세지 않으며, 로그에 `YouTube 하루 검색 한도 소진`과 다시 검색하는 시각이 남는다. 초기화는 한국 시간 오후 5시(미국 서머타임에는 오후 4시)다 |

키를 바꾸거나 이 절의 변수를 고친 뒤에는 백엔드만 다시 띄운다. 이미지는 그대로이고 끊기지 않는다.

```bash
cd /opt/wavespace
sudo bash scripts/ops/deploy.sh --recreate
```

### 최초 적재

- 첫 동기화는 배포 다음 날 05:30에 돈다. 기다리지 않으려면 관리 화면 '작업' 탭에서 공연 동기화를 바로 실행한다(30분 안 재실행은 막힘).
- 목록(2026-12 실측 약 2,150건)은 첫 실행에 모두 저장된다. 상세는 하루 500회 상한이라 **약 5~6일에 나눠** 받는다.
  다가오는 공연부터 받고, 그다음 지난 공연을 받는다.
- 상세를 받기 전 공연은 탐색 목록에는 나오지만 출연진·예매처·가격이 비어 있고, 출연진 기준 아티스트 연결도 아직 없다.
- 기존 아티스트의 MBID는 사진 배치가 하루 200명씩 채운다. MBID가 없는 아티스트는 공연 탭에서 세트리스트 구역이 보이지 않는다.

### 매일 확인할 로그

```bash
sudo docker compose -p wavespace logs --since 24h backend-blue backend-green | grep -E '공연|KOPIS|setlist.fm|MusicBrainz'
```

| 로그 | 뜻과 조치 |
| --- | --- |
| `공연 동기화 완료: 목록 성공, …` / `공연-아티스트 매칭 완료: …` | 정상 |
| `공연 상세 N건은 다음 실행에서 받습니다.` | 초기 적재 중이면 정상. 적재가 끝난 뒤에도 N이 계속 늘면 상한이 모자란 것이다 |
| `KOPIS 호출 실패(…): N초 뒤 다시 시도합니다.` | 방화벽 일시 차단(HTTP 400)이면 재시도로 이어진다. 매일 여러 번 보이면 `APP_KOPIS_MIN_INTERVAL=2000ms`로 늘린다 |
| `KOPIS 목록 조회 실패로 이번 실행을 중단합니다` | 저장한 공연과 기준일은 그대로 두고 다음 날 같은 기간을 다시 본다. 사흘 이상 이어지면 KOPIS 공지와 키 상태를 확인한다 |
| `KOPIS 서비스 키가 등록되지 않았거나 만료되었습니다.` | 키 연장·재발급 후 `.env.prod`를 고치고 `deploy.sh --recreate`를 실행한다 |
| `공연-아티스트 매칭 실패` | 다음 실행에서 다시 맞춘다. 반복되면 앞뒤 로그를 본다 |
| `setlist.fm API 키가 거절되었습니다.` | 키가 취소·변경되지 않았는지 확인한다 |
| `setlist.fm 호출 실패: HTTP 429` | 10분 동안 캐시에 있는 것만 보여 준다. 자주 보이면 한도를 다시 확인한다 |

예산(하루 1,000회)이나 정지 구간에 걸리면 캐시에 없는 세트리스트 요청만 '잠시 후 다시 시도'로 실패하고 나머지 화면은 그대로다.
같은 IP의 세트리스트 API 요청은 분당 30회로 제한된다.

### 수동 보정

관리 화면이 없어 SQL로 고친다. 먼저 `SELECT`로 대상을 확인하고, `BEGIN`·`COMMIT` 안에서 바꾼다.
공연은 `kopis_id`(공연 주소의 `PF…`), 아티스트는 `itunes_artist_id`(아티스트 주소의 `?id=`)로 찾는다.

```bash
cd /opt/wavespace
sudo docker compose -p wavespace -f compose.prod.yaml --env-file .env.prod --env-file .env.image \
  exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

잘못 붙은 연결을 끊는다. 거절한 연결은 남아 다음 매칭에서 다시 붙지 않는다.

```sql
UPDATE concert_artists SET status = 'REJECTED', updated_at = LOCALTIMESTAMP
WHERE concert_id = (SELECT id FROM concerts WHERE kopis_id = 'PF000000')
  AND artist_id = (SELECT id FROM artists WHERE itunes_artist_id = 0);
```

빠진 연결을 붙인다. 아티스트가 `artists`에 있어야 한다. `MANUAL` 연결은 매칭이 건드리지 않는다.

```sql
INSERT INTO concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
SELECT c.id, a.id, 'CONFIRMED', 'MANUAL', LOCALTIMESTAMP, LOCALTIMESTAMP
FROM concerts c, artists a
WHERE c.kopis_id = 'PF000000' AND a.itunes_artist_id = 0
ON CONFLICT (concert_id, artist_id)
DO UPDATE SET status = 'CONFIRMED', match_source = 'MANUAL', updated_at = LOCALTIMESTAMP;
```

별칭을 더한다(공연명에 쓰이는 다른 표기). `normalized`는 소문자로 바꾸고 공백·문장부호를 뺀 값이다.
다음 05:30 매칭부터 지난 90일 이후 공연에 반영된다. 본명처럼 흔한 이름은 다른 사람의 공연에 붙을 수 있어 별칭 대신 공연 단위로 연결한다.

```sql
INSERT INTO artist_aliases (artist_id, alias, normalized, source)
SELECT id, 'Example Band', 'exampleband', 'MANUAL' FROM artists WHERE itunes_artist_id = 0
ON CONFLICT (artist_id, normalized) DO NOTHING;
```

MBID를 지정한다. musicbrainz.org 아티스트 주소의 UUID를 쓰고, setlist.fm을 이름으로 검색해 맞추지 않는다.
`MANUAL` 값은 배치가 덮어쓰지 않는다. 세트리스트 캐시는 MBID 단위라 바로 반영된다.

```sql
UPDATE artists SET musicbrainz_id = '00000000-0000-0000-0000-000000000000', mbid_source = 'MANUAL',
  mbid_checked_at = LOCALTIMESTAMP
WHERE itunes_artist_id = 0;
```

권리자 요청 등으로 공연을 내린다. `REMOVED`는 배치가 되살리지 않는다.

```sql
UPDATE concerts SET catalog_status = 'REMOVED', updated_at = LOCALTIMESTAMP WHERE kopis_id = 'PF000000';
```

### 이용 조건

- KOPIS 출처 문구 `출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)`는 공연 목록·상세 아래와 푸터에서 빼지 않는다.
- setlist.fm 링크는 원본 주소로 걸고 `nofollow`를 붙이지 않는다. 곡명·메모 원문을 번역하거나 고치지 않는다.
- 세트리스트를 DB나 백업에 남기지 않는다. 캐시는 재시작하면 비워진다.
- 이용약관 3조의 KOPIS·setlist.fm 제공 문구와 예매 비대행 문구를 유지한다.

### 기능 끄기

| 하고 싶은 것 | 방법 | 결과 |
| --- | --- | --- |
| 공연 배치만 멈춤 | `APP_CONCERT_SYNC_ENABLED=false` | 저장된 공연은 그대로 보이고 갱신만 멈춘다 |
| 세트리스트 숨김 | `SETLISTFM_API_KEY` 비우기 | 아티스트 공연 탭·공연 상세의 세트리스트 구역이 사라지고 세트리스트 상세는 404 |

## 16. 운영자 계정

관리자 권한은 VM에서만 주고 뺀다. 권한을 바꾸는 API와 화면은 없다.
아이디와 비밀번호는 실행 중에 직접 입력하며, 저장소·문서·셸 기록·DB 로그에 남지 않는다.

```bash
cd /opt/wavespace
sudo bash scripts/ops/operator-account.sh set              # 만들기. 이미 있는 관리자 아이디를 넣으면 비밀번호 다시 정하기
sudo bash scripts/ops/operator-account.sh demote <사용자 이름>  # 일반 회원으로 되돌리기
sudo bash scripts/ops/operator-account.sh list             # 지금 관리자 목록
```

- 비밀번호는 15자 이상이다. 비밀번호를 다시 정하면 그 계정은 모든 기기에서 로그아웃된다.
- 일반 회원이 쓰는 아이디나 이미 있는 이름이면 아무것도 바꾸지 않고 끝난다. 마지막 관리자는 되돌리지 않는다.
- 이메일 없이 만들어도 글을 쓸 수 있다. 메일로 비밀번호를 다시 정할 수 없으므로 잊었을 때도 `set`을 쓴다.
- 관리자는 하루 동안 접속하지 않으면 로그아웃되고, 소셜 계정을 연결할 수 없고, 팔로우 추천·취향 일치·회원 목록·디깅 추천에서 빠진다.
- 관리자 권한이 있는 동안에는 이름 옆에 '운영자'가 보인다. 되돌리면 바로 사라진다.

### 모르는 관리자가 보이거나 비밀번호가 샜을 때

1. `list`로 관리자와 최근 접속을 확인하고, 모르는 계정은 `demote`로 되돌린다. 쓰던 로그인에서도 권한이 바로 사라진다.
2. `set`으로 운영자 비밀번호를 다시 정한다.
3. 관리 화면 '기록' 탭에서 그동안의 관리 작업을 확인한다.
4. `JWT_SECRET_KEY`가 샜다면 `.env.prod`의 값을 `openssl rand -base64 64`로 바꾸고 `sudo bash scripts/ops/deploy.sh --recreate`를 실행한다. 쓰던 액세스 토큰은 모두 무효가 된다.
