---
version: 1
slug: "frontend-src-pages-userprofilepage-jsx"
primary_target: "frontend/src/pages/UserProfilePage.jsx"
related_targets: ["frontend/src/pages/ProfilePage.jsx","frontend/src/pages/RatingHistoryPage.jsx"]
---

# 프로필·평가 기록 (`/users/:id`, `/profile`, `/users/:id/history`)

Mode: Operate. 탭을 오가며 한 사람의 활동을 고르고 팔로우·최애 편집·좋아요와 나중에 듣기 정리를 하는 화면이고, 평가 기록도 종류·정렬로 좁히는 목록이라 읽기보다 조작이 중심.

- 할 일: 남의 프로필(`/users/:id`)은 머리에서 이름·소개·'리뷰 · 팔로워 · 팔로잉' 확인 → 팔로우 → 최애·최근 활동 → 옆 칸 취향 일치·평점 → 밑줄 탭(리뷰·들은 기록·나중에 듣기·게시글·리스트). 내 프로필(`/profile`)은 같은 틀에 아바타를 눌러 사진 바꾸기, 이름 옆 톱니바퀴 메뉴('프로필 수정'·'선호 장르 바꾸기' → `/welcome/3`), 최애 편집(옮기기·바꾸기·빼기, 휴대폰은 커버를 눌러 시트), 탭 '좋아요한 곡' 추가, 리스트 탭의 '새 리스트', 이메일 인증 안내. 평가 기록(`/users/:id/history`)은 최근 활동 제목 옆 '평가 기록 전체 보기'로 들어와 종류·정렬로 좁히고 줄을 눌러 리뷰 상세로.
- 데이터: 남 `GET /api/users/{id}`·`/picks`·`/activities`·`/reviews`·`/posts`·`/listens`·`/listen-later`·`/lists`·`/rating-stats`·`/taste-match`. 나 `GET /api/users/me`, `/api/users/{id}`(팔로우 수), `/api/users/me/reviews`·`/posts`·`/liked-songs`·`/rating-stats`, 좋아요 취소 `POST /api/songs/{id}/like`. 평가 기록 `GET /api/users/{id}`, `/api/users/{id}/reviews?sort=createdAt,desc|ratingHalf,desc|ratingHalf,asc&type=`(20개씩 '더 보기').
- 상태: 불러오는 중은 색 머리 골격(지난번 머리 커버로 시작) + 본문 골격, 없는 회원('사용자를 찾을 수 없습니다' → '커뮤니티로'), 실패('다시 시도'), 내 이름의 `/users/:id`는 `/profile`로, `/profile?tab=settings`는 `/profile/edit`로. 최애가 비면 머리 연회색이고 남의 프로필은 최애 구역을 숨김. 소개가 없으면 비움. 모르는 숫자는 '—', 탭 개수는 0이면 숫자를 뺌(남에게 리스트 수는 공개된 것만). 취향 일치는 겹침이 없으면 숨기고 모자라면 'N팀부터' 안내, 평점은 평가 0개면 숨기며 옆 칸이 비면 왼쪽이 전체 폭. 탭마다 빈 상태(내 것은 '음악 찾기'·'글쓰기'·'리스트 만들기' 단추), 좋아요 취소·나중에 듣기 해제는 되돌리기 알림, 로그인 전 팔로우 → 로그인. 탭은 `?tab=`, 평가 기록 조건은 `?sort=&type=`에 남음. 평가 기록은 줄 골격 6개, 오류 '다시 시도', 빈 결과(조건이 있으면 '조건에 맞는 평가가 없습니다').
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장·14장, `.impeccable/design-full.md` Screens '프로필(`/profile`, `/users/:id`)'·'평가 기록(`/users/:id/history`)'.

## Direction contract

THESIS: 프로필의 첫인상은 그 사람의 첫 최애 커버 색이 정함. 상단 막대까지 감싸는 색 머리는 인스타그램 프로필처럼 작고 단정하게 아바타·이름·소개·숫자 한 줄만 두고, 그 아래 흰 본문에서 최애 → 최근 활동 → 탭으로 취향 기록을 읽음. 곡 제목급 초대형 이름, 서피스 띠, 회색 통계 상자·카드, 여러 줄로 쌓인 숫자 묶음을 거부. 평가 기록은 같은 사람의 평가 전체를 날짜 칸이 붙은 헤어라인 줄로 펼친 흰 목록.
OWN-WORLD: 머리는 `CoverHead`: 채워진 첫 최애(곡·앨범) 커버를 The Muted Cover Rule로 누른 면, 최애가 없으면 연회색 `#f3f4f6`, 글자는 면 밝기로 검정/흰색, 소개·숫자 라벨은 `on-cover-2`. 팔로우는 48px 머리 주 알약(팔로잉이면 머리 선), 톱니바퀴는 테두리 없는 32 / md 36px 원, 내 아바타의 카메라 배지는 머리 주 단추 색 + 머리 색 고리. 본문은 순백, 24px/700 섹션 제목과 회색 이동 링크, 10px 라운드 커버(최애는 크게, 최근 활동은 작게), 밑줄 탭(라벨 옆 뮤트 개수), 리뷰·게시글·리스트는 1px 헤어라인 줄, 좋아요한 곡·나중에 듣기는 커버 격자와 검정 60% 모서리 단추. 옆 칸은 상자 없이 40px 숫자(취향 일치 %, 평균)와 노란 분포 막대. 평가 기록은 흰 머리(`PageHead`) + 세그먼트 + 정렬 알약, 줄은 날짜 칸(일 17px/600 + 14px 요일·월) | 52px 커버 | 제목·'아티스트 · 종류' | 리뷰 글 | 작은 별. 강조는 검정 하나.
STORY: 방문자는 머리 색과 아바타로 누구인지 먼저 느끼고, 숫자 줄의 리뷰를 누르면 탭으로 내려가며 팔로워·팔로잉은 목록 창을 엶. 남이면 팔로우를 누르고, 최애 네 장과 최근 평가 커버로 취향을 본 뒤 옆 칸에서 나와의 취향 일치 %·둘 다 높게 평가한 아티스트와 평균·분포를 확인하고 탭에서 리뷰·들은 기록·리스트를 읽음. 본인은 최애를 편집하고 톱니바퀴로 프로필 수정·선호 장르 바꾸기로 감. 최근 활동의 링크로 평가 기록에 가면 최근 평가순은 달 제목으로 묶인 줄을, 별점순은 줄마다 월이 붙은 줄을 훑고 줄을 눌러 리뷰로 감.
FIRST VIEWPORT: 프로필: 1200px 색 머리(좌우 20 / md 40px, 위아래 32 / md 48px). 왼쪽에 아바타 96px(휴대폰 72px)과 글 묶음을 세로 가운데로(사이 20 / sm 28px): 이름 22 → md 28px/700(본인은 옆에 톱니바퀴) → 소개 15px → 숫자 한 줄(라벨 14px, 숫자 600 14 / md 15px, 항목 사이 16 / md 20px). 남의 프로필의 주 동작 '팔로우'는 md 이상 머리 오른쪽 가운데(최소 148px), 휴대폰은 글 묶음 아래 전폭. 머리 아래 32 / md 40px부터 lg에서 본문 유동 | 320px 상단 고정 옆 칸(사이 48px): 왼쪽 '최애'(md 미만 2×2, md 이상 4열) → '최근 활동'(휴대폰 132px 가로 넘김, sm 4 · md 5 · lg 4 · xl 6열 한 줄) → 탭, 오른쪽 취향 일치(남만) → 평점. lg 미만은 옆 칸이 최근 활동과 탭 사이(md~lg는 둘이 나란히). 평가 기록: 1200px 흰 머리 h1 '{이름}의 평가 기록'(28 → md 40px, 이름은 프로필 링크) → 조건 줄(종류 세그먼트, sm 미만 전폭 | 정렬 알약) → 달 제목 14px/600 뮤트 + 날짜 칸 줄 목록이 첫 화면 아래까지.
FORM: 작고 단정한 색 머리 + 무채색 두 칸 본문(유동 | 320px), 평가 기록은 흰 머리 + 날짜 칸 줄 목록. seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장). 프로필 머리 색은 사용자가 질문에 “최애 1번 곡 색 머리”로 답한 결정(같은 문서 14장 2026-12-11)을 2026-12-12 '채워진 첫 칸'의 곡·앨범 커버로 넓힌 것이고, 작은 머리·숫자 세 개는 2026-12-12 사용자 요청.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
