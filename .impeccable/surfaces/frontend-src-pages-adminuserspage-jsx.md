---
version: 1
slug: "frontend-src-pages-adminuserspage-jsx"
primary_target: "frontend/src/pages/AdminUsersPage.jsx"
related_targets: ["frontend/src/pages/AdminUserDetailPage.jsx","frontend/src/pages/AdminAuditPage.jsx"]
---

# 관리 회원·관리 기록 `/admin/users`, `/admin/users/:id`, `/admin/audit` (AF2)

**Mode: Operate.** 운영자가 신고·문의를 받고 "이 사람이 누구고 어떻게 쓰고 있는가"를 한 화면에서 파악한 뒤, 필요하면 정지·로그아웃하고 그 조치가 기록으로 남는 것을 확인하는 화면.

## Direction contract

THESIS: 한 사람의 사정을 한 화면에서 읽는 회원 카드. 관리자 템플릿의 '열 많은 데이터 표 + 행마다 동작 버튼 + 상세 모달'을 거부하고, 신고 화면과 같은 흰 카드 한 장 + 행 목록 틀로 목록을, 카드 흐름으로 상세를 만든다. 동작은 상세 머리에만, 위험한 동작은 확인 대화상자를 거친다.

OWN-WORLD: The Admin Console Rule. 옅은 회색 바탕 위 테두리 있는 흰 카드, 강조는 파랑 하나. 상태 배지는 옅은 면 + 같은 계열 테두리·글자(정지 중 = 빨강 + 점, 관리자 = 파랑, 탈퇴 = 회색). 받은 신고가 있으면 그 수를 빨강 굵게. 숫자 열은 오른쪽 맞춤 tabular-nums. 26주 방문 달력은 파랑 칸 / 회색 테두리 빈 칸 / 기록 전 트랙 회색 칸이고 키보드로 날짜를 옮겨 본다.

STORY: 목록에서 아이디·번호·이메일로 찾고 상태·정렬로 좁힌다(조건은 주소에 남음). 행을 누르면 상세에서 26주 방문 → 계정 → 활동 → 받은 신고 → 관리 기록 순으로 읽고(계획 문서의 계정 → 방문 순서를 바꿈: 방문 칸이 주인공인데 375 폭에서는 계정 여섯 줄 뒤로 밀려 첫 화면 밖이 되기 때문), 머리 오른쪽에서 '모든 기기에서 로그아웃'·'이용 정지'/'정지 해제'를 한다. 조치하면 배지·버튼·관리 기록 맨 위가 바로 바뀌고 토스트가 뜬다. 관리 기록 화면은 날짜별 문장 타임라인으로 누가 무엇을 했는지 읽고, 회원 필터 칩으로 한 사람의 기록만 본다.

FIRST VIEWPORT: 목록 — 탭 줄 → h1 '회원'과 오른쪽 "전체 N명" → 검색칸·상태 세그먼트·정렬 한 줄(모바일 세 줄) → 흰 카드 행 목록(데스크톱 열: 회원 | 가입일 | 최근 방문 | 평가 | 글 | 받은 신고). 상세 — '회원 목록으로' → Avatar 64 · 아이디 h1 · 배지 · 뮤트 한 줄 · 오른쪽 동작 두 개(모바일은 머리 아래 전폭) → 방문 달력 카드(1280px 이상은 계정 카드와 나란히)가 첫 화면 안에 보인다.

FORM: seed: none (pinned) — "모든 목록은 신고 화면에서 이미 쓰는 '흰 카드 하나 + 행 목록 + 펼침' 틀 하나로 통일한다." "방문: 최근 30일 칸 30개(방문한 날 코발트 칸, 안 온 날 헤어라인 칸, 오늘이 오른쪽 끝) … 이 화면의 주인공이다." "날짜별 묶음(소제목 "12월 3일 수요일") → 행: 왼쪽 시각 · 문장 · 아래 14px 뮤트 메모." (docs/plan/18-admin-console-stats.md 3.2·3.3·4.2·6.2)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
