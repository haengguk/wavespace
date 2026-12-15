---
version: 1
slug: "frontend-src-pages-songspage-jsx"
primary_target: "frontend/src/pages/SongsPage.jsx"
related_targets: ["frontend/src/pages/RankingsPage.jsx","frontend/src/pages/NewReleasesPage.jsx","frontend/src/pages/ReviewsPage.jsx","frontend/src/pages/ListsPage.jsx"]
---

# 탐색 목록 (`/songs`, `/rankings`, `/new-releases`, `/reviews`, `/lists`)

Mode: Operate. 조건(탭·정렬·장르·기간)을 바꿔 가며 훑고 한 장·한 줄을 골라 상세로 떠나는 반복 탐색 화면이라, 긴 글을 읽기보다 고르고 좁히는 조작이 중심.

- 할 일: 음악 찾기는 곡·앨범·아티스트 검색과 장르별 곡 훑기(검색 전에는 인기 앨범과 최근 평가된 곡·앨범·아티스트). 순위는 대상(앨범·곡·아티스트)·정렬·장르·발매 연도로 100위까지 보고 줄에서 바로 미리듣기. 새로 나온 앨범은 최근 4주 발매를 화제순·최신순으로 고르기. 리뷰 탐색은 본문 있는 리뷰를 정렬·유형·장르·발매 연도로 찾아 좋아요·상세 이동. 리스트 탐색은 인기·최신 리스트를 훑고 '리스트 만들기'.
- 데이터: `/api/music/search?term=&type=`, `/api/reviews/recent-subjects?type=&size=12`, `/api/albums/popular?limit=6`, `/api/genres/preferred`, `/api/songs/search?genreCode=&size=24`, `/api/rankings?type=&sort=&size=100`, `/api/albums/new-releases?sort=&type=&page=&size=24`, `/api/reviews?order=&page=&size=20`, `/api/lists?sort=`(12개씩 '더 보기').
- 상태: 조건은 모두 주소에 남고 기본값은 빠짐. 조건 변경은 기록을 바꾸지 않고(`replace`), 새 앨범·리뷰의 쪽 이동만 기록에 쌓임. 첫 불러오기는 모양 그대로의 골격(순위 8줄, 커버 격자 12칸, 리뷰 3개, 리스트 4줄), 조건을 바꾸는 동안 이전 결과를 흐리게 남김(`aria-busy`). 빈 결과는 화면·조건마다 다른 문구와 되돌릴 동작 하나(필터 초기화·장르 조건 지우기·평가 많은 순으로 보기·싱글 포함으로 보기·인기순으로 보기·첫 페이지로·음악 찾기·리스트 만들기). 오류는 `ErrorNotice` + '다시 시도'. 인기 앨범 선반은 비거나 실패하면 통째로 숨김. 로그인 전 '리스트 만들기'는 로그인 뒤 편집기로 돌아옴.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 3장 7번·6장 '탐색 목록'·14장 598~611·618·621·666행, `.impeccable/design-full.md` Screens '음악 찾기'·'순위'·'새로 나온 앨범'·'리뷰 탐색'·'리스트 탐색'.

## Direction contract

THESIS: 커버가 없는 목록 화면은 색 면 대신 흰 머리의 큰 제목이 지금 보는 조건을 말하고(순위·리뷰·리스트는 정렬에 따라 h1이 바뀌고 순위·리뷰는 문서 제목도 같음), 그 아래 조건 줄 하나, 그 아래 목록이 열 폭을 다 쓴다. 회색 카드 상자 속 목록, 옆 칸 필터 패널, 정렬 기준 도움말을 거부한다.
OWN-WORLD: 순백 바탕, 색 머리 없음. 글자 #111111·보조 #6e6e73, 고정폭 숫자, Pretendard. 조건은 36px 회색 채움 알약(#f5f5f7, 정렬 알약은 정렬 아이콘)이고 장르·연도 값이 걸리면 검정 면 + 흰 글자, 그때만 고스트 '필터 초기화'. 대상·정렬 전환은 회색 트랙(반경 10) 위 흰 활성 칸이 미끄러지는 세그먼트. 순위·리스트는 상자 없는 1px #e8e8ed 헤어라인 줄이고 줄 전체가 링크라 올리면 10px 둥근 #f5f5f7 채움이 위아래 선을 감춤. 리뷰는 같은 헤어라인 피드. 격자는 반경 10 커버가 올리면 2px 떠오르고, 아래 600 제목·회색 아티스트·노란 별 평균. 주 버튼은 리스트 탐색 머리의 검정 알약 '리스트 만들기'뿐, 코발트는 로고 파형에만.
STORY: 방문자는 제목으로 무엇을 보고 있는지 알고, 알약 한두 개로 좁힌 뒤, 순위 줄 오른쪽 원형 단추로 그 자리에서 미리듣기를 이어 듣거나 커버·줄을 눌러 곡·앨범·리뷰·리스트 상세로 떠난다. 조건을 바꾸면 이전 결과가 흐린 채 자리를 지키다 새 결과가 4px 아래에서 올라오고, 동작 줄이기면 불투명도만 바뀐다.
FIRST VIEWPORT: 1200px 열(리뷰 탐색만 840px 틀 안 760px), 좌우 20/40px. 머리 위 여백 24/48px, h1 28 → md 40px/700, 그 아래 16/24px에 조건 줄(sm 미만은 한 줄을 화면 끝까지 가로로 넘김). 음악 찾기는 h1 오른쪽 회색 '회원 찾기 ›', md부터 세그먼트 탭(곡·앨범·아티스트·장르, 34px 칸) | 남은 폭의 44px 회색 검색칸 한 줄(md 미만은 탭 전폭 윗줄·검색칸 아랫줄 + 52px 디깅 줄), 그 아래 '인기 앨범' 선반 6장(lg 6열, 휴대폰 42% 폭 가로 넘김). 순위는 대상 세그먼트(sm 미만 전폭) + 정렬·장르·발매 연도 알약 → 32px 순위 | 64px 커버 칸(1~3위 64px 커버·24px/700 잉크 순위, 나머지 52px) | 제목·'아티스트 · 연도' | md부터 대상별 열 | 별 평균·'평가 n' | 44px 원형 미리듣기(sm 미만은 평점이 제목 아래). 새 앨범은 h1 아래 '최근 4주 · Apple Music 발매일 기준' → 화제순·최신순 세그먼트·종류·장르 → 2/3/4/6열 커버 격자. 리뷰 탐색은 정렬·유형·장르·발매 연도 알약 → 피드(28px 아바타 작성자 줄, 60/72px 커버 + 44px 미리듣기 대상 줄, 별·제목·본문). 리스트 탐색은 h1 오른쪽 44px 검정 '+ 리스트 만들기' → 인기순·최신순 세그먼트 → 줄(md부터 72px 커버 네 장을 20px씩 겹친 최대 132px 띠 | 17px/600 제목 두 줄·15px 설명 두 줄·24px 아바타 + 작성자 · '항목 N개' | 좋아요·댓글 수, 휴대폰은 커버 다섯 칸이 줄 폭을 채움).
FORM: 흰 머리 + 조건 줄 + 한 열 목록(커버 격자·순위 줄·리뷰 피드·리스트 줄). seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, 커버가 없는 화면은 흰 머리, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장 7번). 순위·리스트의 1200px 전체 폭은 사용자 의견 “오른쪽이 비어 보인다”(같은 문서 14장 606·610행).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
