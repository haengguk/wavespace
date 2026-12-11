---
version: 1
slug: "frontend-src-pages-concertspage-jsx"
primary_target: "frontend/src/pages/ConcertsPage.jsx"
related_targets: ["frontend/src/pages/ConcertDetailPage.jsx","frontend/src/components/concert"]
---

# 공연 탐색·상세 (C7)

Mode: Operate (탐색) / Read (상세). 기존 "밝은 음반 진열대" 세계를 그대로 상속한다.

- 대상: 국내 대중음악 공연을 날짜·지역으로 훑어보는 지인 사용자, 그리고 포트폴리오 검토자.
- 할 일: 상태 탭(다가오는 공연·공연 중·지난 공연) → 기간 칩·지역 선택·검색으로 좁히기 → 포스터 카드 → 상세에서 일정·공연장·예매처 확인, 연결 아티스트로 이동, 지난 공연이면 세트리스트 요약.
- 제약: KOPIS 출처 문구 필수(목록·상세·푸터), 포스터는 KOPIS URL 그대로(자르기·필터 없음, object-contain), setlist.fm은 응답 url로 출처 링크(rel="noopener"만), 예매처는 외부 링크만, 지도는 네이버 지도 검색 링크.
- 사용자 확정(2026-12-02): 기간은 알약형 칩 줄, 지역은 InlineSelect(2026-12-02 사용자 요청으로 Radix Select + Motion 팝오버 `Select`로 교체). 세트리스트는 요약 + setlist.fm 링크(상세 화면은 C8). 지도는 네이버 지도.
- 레퍼런스 차용: SEED 탭(200ms 표준 곡선 이동 표시자 = 기존 Tabs)·필터 칩(150ms 색 전환, 초기화 버튼)·이미지 프레임(고정 비율, 0.2초 넘을 때만 자리표시)·transitions.dev 스켈레톤→내용 교차 페이드·beui 패널 페이드(불투명도 + 4px)·shadcn/coss 빈 상태(제목·설명·행동 버튼).

## 2026-12-12 개편 (아래 계약보다 우선)

전체 개편의 흰 바탕 + 헤어라인 문법으로 옮겼다. 정확한 값은 `design-full.md`의 Concert 항목을 따른다.

- 탐색: `BrowseLayout` 머리, 상태는 탭 대신 `SegmentedControl`, 조건은 알약 세 개('내한 공연' 토글 · 기간 · 지역). 설명 문구 제거.
- 상세: 회색 카드와 아티스트 칩을 걷고 포스터 머리 + 헤어라인 정보표. 주 행동은 예매처 줄의 검정 '예매 ↗' 알약. 휴대폰은 예매처가 공연 정보보다 먼저, 지난 공연은 세트리스트가 먼저.
- 카드의 '내한'·'페스티벌'은 제목 배지 대신 날짜 뒤 글자. 제목에 이미 있으면 생략.
- 상세를 못 받은 공연은 내부 사정을 알리는 안내 없이 있는 값만.
- 포스터 10px 라운드 + 안쪽 윤곽선. 강조색은 검정.


## Direction contract

THESIS: 공연 화면은 "포스터 진열대"다. 회색 바탕 위에 3:4 포스터가 잘리지 않고 나란히 서고, 카드는 제목 다음에 날짜가 바로 읽힌다. 예매 사이트의 배너 캐러셀, D-day 카운트다운, 색으로 칠한 상태 알약을 거부한다.

OWN-WORLD: 페이지 회색 #f2f3f5, 흰 서피스, 코발트 하나. 포스터 프레임은 서피스 2 면에 4px 라운드, 그림자 없음. 칩은 흰 알약(꺼짐: 뮤트 글자) / 코발트 워시 + 링크 코발트(켜짐). 배지는 '새 글'과 같은 12px 코발트 워시. 출처는 14px 뮤트 문장.

STORY: 방문자는 이번 주·이번 달에 어디서 무슨 공연이 있는지 한눈에 알고, 공연을 눌러 날짜·공연장·가격·예매처를 확인한 뒤 예매처나 아티스트 페이지로 떠난다. 지난 공연은 세트리스트로 이어진다.

FIRST VIEWPORT: 1200px 열. h1 '공연'(28→40px) → 밑줄 상태 탭 → 한 줄 도구 막대(검색칸 | 기간 칩 3개 | '지역 전체 ▾' | 오른쪽 '공연 N개') → 5열(lg)·4열(md)·3열(sm)·2열 포스터 격자가 첫 화면 아래까지. 상세는 왼쪽 포스터(120→280px) + 오른쪽 배지·h1·날짜(17px/600)·공연장(지도 링크)·아티스트 칩, lg에서 오른쪽 340px 예매처 목록이 주 행동.

FORM: 탐색 격자 + 상세 2열(본문 유동 | 340px 사이드), 계획 문서 3.3과 Musicboard 상세 구성을 따른다. seed: none (pinned) — "공연 탐색 `/concerts`… 탭: 다가오는 공연(기본) / 공연 중 / 지난 공연… 카드: 세로 포스터(3:4)" (docs/plan/15-concerts.md 3.3)과 사용자의 필터·세트리스트·지도 답변.

Signature interaction / motion grammar: 필터·탭을 바꾸면 이전 결과가 자리를 지킨 채 흐려지고(불투명도만, 150ms) 새 결과가 4px 아래에서 fade 스프링으로 올라온다. 포스터는 불러오는 순간 서피스 2 면 위로 200ms 페이드. 예매처·외부 링크의 화살표는 올릴 때 오른쪽 위로 2px. 칩 색은 150ms 표준 곡선. 동작 줄이기면 이동 없이 불투명도만.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
