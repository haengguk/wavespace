---
version: 1
slug: "frontend-src-pages-adminjobspage-jsx"
primary_target: "frontend/src/pages/AdminJobsPage.jsx"
related_targets: ["frontend/src/components/admin/jobs"]
---

# 관리 작업 `/admin/jobs` (AF3)

**Mode: Operate.** 운영자가 하루 한두 번 들어와 "새벽 작업이 제대로 돌았는가"를 10초 안에 확인하고, 실패한 작업은 펼쳐 이유를 읽고, 필요하면 외부 데이터·생성 작업을 바로 실행하는 화면.

Audience·job: 운영자 1~2명(지금은 본인), 데스크톱 위주. 성공: 첫 화면에서 실패 작업이 보이고, 지표·최근 10회로 원인을 짐작하고, 30분 제한 등 막힌 이유를 문장으로 안다.
Constraints: DESIGN.md의 The Admin Console Rule, 새 의존성·모션 라이브러리 없음, 44px 눌림 영역, 메타 14px 이상, 색은 늘 글자와 함께(색 점만으로 상태를 전하지 않음), 자동 재생 모션 없음(실행 중 경과 숫자만 바뀜).

## Direction contract

THESIS: 새벽 예약표를 그대로 읽는 작업 대기열. 관리자 대시보드의 '상태 카드 격자 + 글자 없는 신호등 + 깜빡이는 점'을 거부하고, 신고 화면과 같은 흰 카드 하나 + divide-y 펼침 행으로 "무엇이 언제 돌고, 마지막에 어떻게 끝났는가"를 한 줄씩 읽게 한다.

OWN-WORLD: The Admin Console Rule. 옅은 회색 바탕 위 흰 카드 세 장(외부 데이터 · 생성 · 정리)과 외부 API 한 장. 상태는 점 + 글자 배지: 성공 초록, 부분 성공 호박, 실패 빨강 "실패 · 2회 연속", 실행 중 파랑 "실행 중 · 3분째", 건너뜀 회색, 꺼짐은 예약 줄의 글자. 행마다 최근 20회 실행 막대(배지와 같은 색, 건너뜀은 반 높이, 빈 자리는 트랙 회색). 펼침 안은 InfoGrid 지표 → 최근 10회 행 → Secondary '지금 실행'.

STORY: 들어오면 두 카드에서 오른쪽 결과 열을 훑어 빨간 배지를 찾는다. 행을 펼쳐 지표와 최근 실행 요약·오류로 원인을 보고, '지금 실행' → 확인 대화상자(호출량·시간 경고) → 행이 "실행 중"으로 바뀌고 화면이 보이는 동안 5초마다 그 실행을 다시 읽어, 끝나면 결과 토스트. 막혔으면 단추 아래 이유 문장. 개요 '확인할 일'·관리 기록에서 `#JOB`으로 오면 그 행이 펼쳐진 채 열린다.

FIRST VIEWPORT: 탭 줄 → h1 '작업' + 14px 뮤트 "예약 시각은 한국 시간" (꺼진 서버면 그 아래 한 줄 안내) → 섹션 제목 '외부 데이터' → 흰 카드 5행(왼쪽 이름 600 / 아래 14px "매일 05:30 · 다음 실행 내일 05:30", 오른쪽 결과 "오늘 05:30 · 성공 · 12분", 끝에 꺾쇠). 데스크톱 1280×800에서 정리 카드 머리까지 보인다. 주 동작은 행 펼침, 펼친 행 하단의 '지금 실행'.

FORM: seed: none (pinned) — "구역 두 개: '외부 데이터'(4개, 신보 수집이 있으면 5개) · '정리'(3개). 흰 카드 안 divide-y 행(신고 화면의 펼침 행과 같은 틀)." "실패는 경고 레드 글자 "실패 · 2회 연속"(오류이므로 빨강 허용), 건너뜀·부분 성공은 뮤트 글자. 성공에 초록을 쓰지 않는다." (docs/plan/18-admin-console-stats.md 5.5. 카드와 상태 색은 2026-12-18 The Admin Console Rule로 바뀜) 외부 호출 없이 데이터를 만드는 작업(주간 디깅 생성)은 외부 데이터와 정리 사이의 세 번째 구역 '생성'에 두고 수동 실행을 허용한다(docs/plan/28-digging-weekly.md).

Signature interaction: 펼침은 신고 화면과 같은 grid-rows 전환(.mb-reveal)과 꺾쇠 회전. 실행 중 행은 경과 분만 바뀌고 다른 움직임 없음. 감속 동작 설정에서는 즉시.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
