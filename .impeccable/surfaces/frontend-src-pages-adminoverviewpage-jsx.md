---
version: 1
slug: "frontend-src-pages-adminoverviewpage-jsx"
primary_target: "frontend/src/pages/AdminOverviewPage.jsx"
related_targets: ["frontend/src/components/admin/AdminLayout.jsx"]
---

# 관리 개요 `/admin` (AF1)

**Mode: Operate.** 운영자 1~2명이 하루 한두 번 들어와 "손댈 것이 있는가"와 "요즘 쓰이고 있는가"를 10초 안에 확인하는 화면. 데스크톱 위주, 휴대폰은 가끔.

## Direction contract

THESIS: 숫자보다 할 일을 먼저 말하는 콘솔. 관리자 템플릿의 '왼쪽 사이드바 + 색 카드 격자 + 면적 차트'를 거부하고, 사이트 상단 내비 아래 밑줄 링크 탭 한 줄과 1200px 흐름으로 간다. 데이터가 하루 0~3건이라 0과 적은 표본을 정직하게 보이는 것이 품질이다.

OWN-WORLD: The Admin Console Rule. 옅은 회색 바탕 위 테두리 있는 흰 카드, 강조는 파랑 하나(막대·탭 표시자·농도 단계), 범주를 나누는 차트만 The Admin Data Color Rule, 지표 증감은 늘면 초록·줄면 빨강(화살표와 함께), 그림자·그라데이션 없음. 시계열 막대는 파랑 한 색, 0인 날은 2px 회색 자국, 기록 전 구간은 빈칸. 숫자는 tabular-nums.

STORY: 들어오면 '확인할 일'이 먼저 보이고(없으면 "지금 확인할 일이 없습니다" 한 줄), 지표 6칸에서 이번 기간과 이전 기간을 비교하고, 아래로 내려가며 추이·구성·재방문·사람을 훑는다. 기간을 바꾸면 이전 값이 흐려진 채 자리를 지키다 바뀐다. 할 일 행과 사람 행은 해당 관리 화면으로 이어진다.

FIRST VIEWPORT: 탭 줄(개요·디깅·콘텐츠·카탈로그·신고·회원·아티스트·작업·기록) → h1 '개요'와 오른쪽 기간 SegmentedControl → "12월 3일 14:20 기준" → 확인할 일 카드(연한 빨강 테두리) → "전체 회원 42명 · 정지 1명" → 지표 6칸 카드(데스크톱 1×6, 태블릿 3×2, 모바일 2×3). 첫 행동은 확인할 일 행.

FORM: seed: none (pinned) — "관리자 템플릿의 '왼쪽 사이드바 + 카드 격자'를 거부한다. 사이트 상단 내비는 그대로 두고, 콘솔 안에서는 밑줄 링크 탭 한 줄로 이동한다." "막대를 쓰는 이유: 하루 0~3건의 정수가 대부분이라 선 그래프는 없는 흐름을 그려 낸다." (docs/plan/18-admin-console-stats.md 2.5·6.2)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
