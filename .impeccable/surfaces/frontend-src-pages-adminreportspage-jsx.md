---
version: 1
slug: "frontend-src-pages-adminreportspage-jsx"
primary_target: "frontend/src/pages/AdminReportsPage.jsx"
related_targets: ["frontend/src/components/admin"]
---

# 관리자 신고 처리 (/admin/reports)

Scope: 관리자 전용 신고 처리 화면. Mode: Operate.
Audience: 서비스 운영자(관리자 1~2명). Job: 접수된 신고를 대상별로 확인하고 숨기기·기각·작성자 정지를 한 번에 처리. Frequency: 하루 몇 번, 짧게.
Constraints: DESIGN.md의 The Admin Console Rule, 새 의존성 없음, 44px 눌림 영역, 한국어 문구. 처리됨 탭은 정보만(정지 해제 버튼 없음, 사용자 확정). 처리 도구는 펼친 행 안(사용자 확정).

## Direction contract

THESIS: 신고 한 건이 아니라 "대상 하나"가 처리 단위인 대기열. 관리자 표나 대시보드 카드 격자를 거부하고, 알림 목록과 같은 한 줄 행 목록에서 펼치면 맥락과 처리 도구가 그 자리에 열린다.
OWN-WORLD: The Admin Console Rule. 옅은 회색 바탕 위 흰 카드 하나(`.mb-tile`), divide-y 행. 강조는 파랑 하나(탭 표시자·링크), 대기 배지는 빨강 면, 위험 조치는 Danger 버튼(빨간 글자, 옅은 빨강 면, 빨강 테두리). 유형은 회색 테두리의 작은 글자 배지. 그림자 없음. 쪽 넘김은 회원·아티스트 목록과 같은 `Pagination`.
STORY: 관리자는 내비 배지로 대기 수를 보고 들어와, 오래된 신고부터 행을 펼쳐 원문 맥락과 신고 사유를 읽고, 메모와 정지 여부를 고른 뒤 확인 대화상자에서 처리한다. 처리된 행은 목록에서 접혀 사라지고 토스트가 남는다.
FIRST VIEWPORT: 제목 "신고 관리"와 대기 수, 그 아래 접수/처리됨 밑줄 탭, 바로 이어 행 목록(유형 배지 → 작성자·제목 → 본문 두 줄 → 신고 n건·사유 요약·첫 신고 시각). 주 동작은 행 펼침, 펼친 행 하단에 기각(Secondary)·숨기기(Danger).
FORM: 펼침 행 대기열(구조 목록 1순위). seed: none (pinned) — "행: 유형 배지 → 미리보기(작성자, 본문 앞부분, 원문 링크) → 신고 n건과 사유 요약 → 첫 신고 시각. 행을 펼치면 신고자별 사유·상세가 보인다." (계획서 6.4절)
Signature interaction: 처리 완료 행이 높이 0으로 접히며 빠지는 전환(상태 전달), 펼침은 grid-rows 전환. 감속 동작 설정에서는 즉시.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
