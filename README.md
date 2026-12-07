# Wavespace

Wavespace는 iTunes 검색 결과와 사용자 리뷰 데이터를 결합해 음악을 찾고,
리뷰와 추천 게시글로 의견을 나누는 커뮤니티 서비스입니다.

Play. Rate. Share your wave.

## 주요 기능

- 곡, 아티스트, 장르 기반 iTunes 음악 검색
- 곡별 평균 평점, 리뷰 수, 좋아요 수 조회
- 리뷰 작성·수정·삭제와 최신순·인기순 조회
- 자유글과 음악 추천 게시글, 댓글 작성과 좋아요
- 곡 좋아요와 즐겨찾기
- 사용자 프로필 수정과 리뷰·게시글·좋아요 활동 조회
- JWT 인증과 작성자 기반 수정·삭제 권한 검증

## 기술 구성

| 구분 | 기술 |
| --- | --- |
| Backend | Java 17, Spring Boot 3.4.3, Spring Data JPA, Spring Security |
| Frontend | React 19, Vite 7, Axios, Tailwind CSS |
| Database | PostgreSQL, H2(테스트 전용) |
| External API | iTunes Search API, YouTube Data API(선택) |
| Test | JUnit 5, Mockito, Spring Security Test, PostgreSQL Testcontainers |
| Deployment target | Cloudflare Pages, Oracle Cloud ARM VM(Docker Compose), Cloudflare Tunnel, GHCR |

## 구현 특징

### 외부 검색 결과와 내부 통계 결합

iTunes 검색 결과에서 track ID 목록을 모은 뒤 내부 DB를 한 번에 조회합니다. 조회 결과를
`Map<Long, Song>`으로 만들어 각 곡의 평균 평점과 리뷰 수를 메모리에서 결합하므로,
검색 결과마다 DB를 다시 조회하지 않습니다.

### 필요한 곡만 저장

외부 검색 결과를 모두 저장하지 않습니다. 사용자가 리뷰를 작성하거나 음악 추천 게시글에
곡을 연결할 때 `iTunes Track ID`를 기준으로 기존 곡을 찾고, 없을 때만 내부 DB에 저장합니다.

### 좋아요 동시성 제어

곡, 리뷰, 게시글, 댓글 좋아요는 대상 행을 `PESSIMISTIC_WRITE`로 잠근 트랜잭션 안에서
처리합니다. 각 좋아요 테이블의 사용자·대상 복합 유니크 제약으로 중복 데이터도 막습니다.
동시 요청 동작은 `LikeConcurrencyIntegrationTests`에서 확인합니다.

### 콘텐츠 권한과 공개 API 분리

음악, 아티스트, 게시판과 리뷰의 공개 조회는 로그인 없이 사용할 수 있습니다. 작성·수정·삭제,
좋아요, 즐겨찾기와 마이페이지는 인증이 필요하며 콘텐츠 변경은 작성자만 수행할 수 있습니다.

### 운영 스키마와 상태 확인

운영 PostgreSQL 스키마는 Flyway가 V1부터 관리하고 Hibernate는 `validate`로 일치 여부만
검증합니다. PostgreSQL Testcontainers로 빈 DB 마이그레이션과 동시성 동작을 확인하며,
`/actuator/health/liveness`와 `/actuator/health/readiness`로 프로세스와 DB 상태를 분리해 확인합니다.

## 프로젝트 구조

```text
.
├── src/main/java/io/github/haengguk/wavespace
│   ├── config          인증, CORS와 공통 설정
│   ├── controllers     HTTP API 컨트롤러
│   ├── dto             API 요청·응답 모델
│   ├── exceptions      공통 오류 응답
│   ├── models          JPA 엔티티
│   ├── repositories    Spring Data JPA 저장소
│   └── services        비즈니스 로직과 트랜잭션
├── src/main/resources
│   ├── db/migration    Flyway 스키마 마이그레이션
│   ├── application.properties
│   └── application-prod.properties
├── src/test             백엔드 단위·통합 테스트
├── frontend             React 애플리케이션
├── docs                 운영 문서
└── .agents/skills       저장소 전용 Codex Skill
```

## 로컬 실행

### 준비 사항

- Java 17
- Node.js `^20.19.0` 또는 `>=22.12.0`, npm
- Docker Desktop(로컬 PostgreSQL용)

### 1. 로컬 PostgreSQL

```bash
docker compose -f compose.local.yaml up -d --wait
```

`postgres:16-alpine` 하나를 `localhost:5432`에 띄웁니다. 계정과 DB 이름(`mmo`/`mmo`/`mmo_local`)은
로컬 전용 자리표시자이고 데이터는 `mmo_local_pgdata` 볼륨에 남습니다. 데이터를 지우고 다시 시작하려면
`docker compose -f compose.local.yaml down -v`를 실행합니다.

### 2. 백엔드

`src/main/resources/application-local.properties`는 Git에 포함하지 않습니다. 아래 값을 직접 채워
만들고 실제 비밀값은 저장소에 넣지 않습니다.

```properties
# Base64로 인코딩한 로컬 전용 JWT 키(32바이트 이상)
jwt.secret.key=<로컬에서 생성한 키>
# 선택 사항
youtube.api.key=
# 처음 한 번 샘플 사용자·곡·리뷰·게시글을 채움(사용자가 있으면 건너뜀, iTunes 호출 필요)
app.seed.enabled=true
```

운영과 같은 스키마로 확인하도록 PostgreSQL과 Flyway를 켜서 실행합니다(PowerShell).

```powershell
$env:SPRING_DATASOURCE_URL = "jdbc:postgresql://localhost:5432/mmo_local"
$env:SPRING_DATASOURCE_USERNAME = "mmo"
$env:SPRING_DATASOURCE_PASSWORD = "mmo"
$env:SPRING_FLYWAY_ENABLED = "true"
$env:SPRING_JPA_HIBERNATE_DDL_AUTO = "validate"
./gradlew bootRun
```

기본 주소는 `http://localhost:8080`입니다. 시드는 백그라운드에서 한 번 돌며 1분 안팎이 걸립니다.
H2는 테스트 전용이라 로컬 실행에는 PostgreSQL이 필요합니다.

### 3. 프론트엔드

```bash
cd frontend
npm ci
npm run dev
```

기본 주소는 `http://localhost:5173`이며 개발 서버가 `/api` 요청을 백엔드로 전달합니다.

## 검증

백엔드 전체 테스트:

```bash
./gradlew test
```

프론트엔드 정적 검사와 production build:

```bash
cd frontend
npm run lint
npm run build
```

## 배포 준비 상태

배포 구성은 다음과 같습니다.

```text
Cloudflare Pages(React) ─┐
                         └→ Cloudflare Tunnel → Oracle Cloud ARM VM
                                                 └ Docker Compose: Spring Boot + PostgreSQL
GitHub Actions → ARM64 이미지 검증 → GHCR → VM에서 digest 고정 배포
```

- 백엔드 포트와 DB 포트는 인터넷에 공개하지 않습니다.
- 배포는 직전 백업, 헬스체크, 실패 시 자동 롤백 순서로 진행합니다.
- DB는 매일 age로 암호화해 백업합니다.
- 빈 DB에서 Flyway 전체 적용, 백업·복원 확인, 실패 롤백을 로컬 Docker로 리허설했습니다.

서비스 주소는 `https://wavespace.site`(API `api.wavespace.site`, 프로필 사진 `media.wavespace.site`)입니다.
도메인, 프로필 사진용 R2 버킷, Pages 프로젝트는 준비했고 실제 배포 전에는 다음이 남아 있습니다.

- VM 준비와 터널 호스트 추가
- 나머지 운영 환경 변수 등록
- DB 백업 저장소와 외부 감시 설정
- 최초 배포와 스모크 테스트

환경 변수, 공유 VM 규칙, 배포·롤백·백업 절차는 [배포 운영 가이드](docs/deployment.md)를 확인합니다.

## 저장소 작업 지침

Codex를 포함한 자동화 도구의 프로젝트 규칙은 [AGENTS.md](AGENTS.md)에 있습니다. 배포 관련
작업은 저장소 전용 `wavespace-deploy` Skill과 배포 운영 가이드를 함께 기준으로 삼습니다.

## 라이선스

이 프로젝트는 MIT License를 따릅니다.
