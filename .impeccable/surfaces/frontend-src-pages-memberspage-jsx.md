---
version: 1
slug: "frontend-src-pages-memberspage-jsx"
primary_target: "frontend/src/pages/MembersPage.jsx"
related_targets: ["frontend/src/components/members","frontend/src/components/search/CommandPalette.jsx"]
---

# 회원 탐색 `/members` (U3) · 검색 팔레트 사람 묶음 (U2)

Mode: Operate. 기존 "밝은 음반 진열대" 세계를 그대로 상속한다.

- 대상: 친구가 가입했는데 프로필로 갈 길이 없던 지인 사용자, 포트폴리오 검토자.
- 할 일: 이름으로 찾기(팔레트 1자부터, 회원 화면 검색칸) → 활발한 순·팔로워 많은 순·최근 가입 순으로 훑기 → 행에서 바로 팔로우하거나 프로필로 이동.
- 제약: 상단 메뉴에 넣지 않음(md 폭 부족). 진입점은 팔레트 '회원 모두 보기', 홈 피드 빈 상태 '회원 더 보기', 커뮤니티 사이드바 '회원 둘러보기', 푸터 '회원'. 프로필 사진 없음(Avatar 이니셜). 가입 시각 없음(최근 가입 순 = id 역순).
- 레퍼런스 차용: SEED List(세로 12px, 아바타 48px, 아바타와 글 12px, 행 상호작용 3개 이하), shadcn Command(그룹 머리말·구분선), Musicboard Members 목록 구성.

## Direction contract

THESIS: 회원 화면은 "명단"이다. 흰 서피스 한 장에 72px 행이 구분선으로 이어지고, 행마다 이름 다음에 활동 숫자와 취향 장르가 한 줄로 읽힌다. 카드 격자 프로필 갤러리, 순위 메달, 팔로워 수 큰 숫자 타일을 거부한다.

OWN-WORLD: 페이지 회색, 흰 서피스 8px 라운드, 행 사이 hairline, 코발트 하나. 아바타는 이름 해시 파스텔 원 + 이니셜. 이름 16px/600, 보조 줄 14px 뮤트 "최근 30일 리뷰 K · 리뷰 N · 팔로워 M · 장르, 장르". 팔로우는 quiet sm 버튼, 자기 행은 뮤트 '나'.

STORY: 방문자는 활발한 사람부터 훑고, 이름으로 좁히고, 마음에 드는 사람을 그 자리에서 팔로우하거나 이름을 눌러 프로필로 간다. 로그인했으면 위에서 취향이 비슷한 3명을 먼저 본다.

FIRST VIEWPORT: BrowseLayout 1200px. 왼쪽 h1 '회원' → (로그인 시 '나와 취향이 비슷한 사람' 카드 3장 → 정렬 이름 h2) → 회원 행 명단 첫 화면 아래까지. 오른쪽 300px '필터' → 아이디 검색칸 → '정렬 기준' 펼침 카드 → 활발한 순일 때 14px 기준 문장. 좁은 화면은 목록 위 한 줄(검색칸 | 정렬 ▾).

FORM: 탐색 2단(BrowseLayout) + 구분선 명단, 계획 문서 17장 1.4·1.5를 따른다. seed: none (pinned) — "틀: /reviews·/lists·/rankings·/board와 같은 BrowseLayout(왼쪽 목록 | 오른쪽 300px 필터 카드)" (docs/plan/17-members-og-category-review-targets.md 1.5).

Signature interaction / motion grammar: 조건을 바꾸면 이전 명단이 자리를 지킨 채 흐려지고 새 명단이 4px 아래에서 올라온다(공연 목록과 같은 문법). 행 전체가 프로필 링크이고 이름에 머물면 기존 미리보기 카드가 소개글을 보여 준다. 동작 줄이기면 불투명도만.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
