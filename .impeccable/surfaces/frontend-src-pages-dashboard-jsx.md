---
version: 1
slug: "frontend-src-pages-dashboard-jsx"
primary_target: "frontend/src/pages/Dashboard.jsx"
related_targets: ["frontend/src/components/home"]
---

# 홈 (로그인 후, `/`)

Mode: Operate. 방문자: 로그인한 리스너. 자주 여는 첫 화면이라 "기록 시작"과 "이어서 듣기"가 가장 가까워야 함.

- 할 일: 곡·앨범 찾아 바로 평가 → 이번 주 디깅 이어 듣기 → 지금 인기 곡 훑기 → 팔로잉·전체 타임라인 읽기. 오른쪽은 인기 리스트·추천 사용자·커뮤니티 최근 글.
- 데이터: `/api/dig/weekly/summary`(남은 수, 다음 곡 최대 3곡), `/api/songs/popular?size=6`, `/api/feed`·`/api/feed/all`, 오른쪽 줄 목록 셋.
- 상태: 디깅 진행 중·처음·다 들음·묶음 없음/오류, 인기 곡 없음, 이메일 미인증 안내(머리 바로 아래).
- 기준 시안: `.impeccable/mocks/song-detail/home-mix.html`. 상세 설계: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외).

## Direction contract

THESIS: 홈의 첫인상은 지금 들을 곡이 정한다. 상단 막대까지 감싸는 머리를 이번 주 디깅 다음 곡의 커버 색으로 칠하고, 그 안에 기록 시작과 이어서 듣기만 둔다. 회색 카드 상자를 나란히 쌓은 대시보드를 거부한다.
OWN-WORLD: 머리 색은 다음 곡 커버 → 지금 인기 곡 1위 → 딥 차콜 #18181b 순서, OKLCH로 눌러 차분하게. 머리 글자는 면 밝기에 따라 검정 또는 흰색, 주 버튼은 검정 알약(어두운 머리에서 흰 알약). 본문은 순백, 커버 선반 · 18px 회색 채움 타일(타임라인) · 1px 헤어라인 줄 목록(오른쪽). 입체감은 커버 그림자뿐, 별은 노랑, 코발트는 로고 파형만.
STORY: 시간대 질문을 읽고 바로 평가하거나, 다음 곡 커버를 보고 이어서 듣기를 누른다. 내려가면 인기 곡 커버 여섯 장, 그 아래 친구의 평가가 이어진다.
FIRST VIEWPORT: 데스크톱은 왼쪽에 56px/800 질문과 60px 흰 알약 칸(안쪽 검정 '바로 평가하기'), 오른쪽에 부채꼴 커버 200px과 남은 곡 수·진행 막대·다음 곡·선 버튼, 바로 아래 '지금 인기 곡' 여섯 장. 모바일은 32px 질문 · 56px 흰 알약 · 디깅 한 줄(48px 썸네일 + 곡명 + 선 단추 '이어서 듣기')로 줄여 390×844 안에 인기 곡 커버가 들어온다.
FORM: seed: none (pinned) — 사용자가 고른 홈 합본 시안 `home-mix.html`.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
