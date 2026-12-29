---
name: Wavespace
description: 곡을 찾고 평점과 리뷰로 의견을 나누는 한국어 음악 리뷰 커뮤니티. 커버 색 머리와 무채색 본문
colors:
  paper: "#ffffff"
  surface: "#ffffff"
  fill: "#f5f5f7"
  fill-strong: "#e8e8ed"
  fill-deep: "#dcdce1"
  hairline: "#e8e8ed"
  field-border: "#8e8e93"
  ink: "#111111"
  ink-hover: "#000000"
  ink-muted: "#6e6e73"
  ink-disabled: "#8e8e93"
  on-dark: "#ffffff"
  cover-fallback-light: "#f3f4f6"
  cover-fallback-dark: "#18181b"
  star-amber: "#e59a00"
  star-edge: "#b57600"
  alert-red: "#c62828"
  like-red: "#d91843"
  logo-blue: "#1d4ed8"
typography:
  display-xl:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "3.625rem"
    fontWeight: 800
    lineHeight: 1.06
    letterSpacing: "-0.04em"
  display:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.03em"
  headline-sm:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  avg:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "4rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  stat:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
  lead:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.3
  title:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
  body:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "tnum"
  label:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
  meta:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
rounded:
  thumb: "6px"
  cover: "10px"
  row: "10px"
  tooltip: "8px"
  segment: "8px"
  segment-track: "10px"
  field: "12px"
  dialog: "16px"
  tile: "18px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  gutter: "40px"
  section: "56px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
  button-primary-disabled:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-disabled}"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.fill-strong}"
  button-ghost:
    textColor: "{colors.ink-muted}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.alert-red}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "44px"
  button-head-primary-on-light:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "48px"
  button-head-primary-on-dark:
    backgroundColor: "{colors.on-dark}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "48px"
  icon-button-round:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "44px"
  icon-button-round-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.meta}"
    rounded: "{rounded.tooltip}"
    padding: "6px 10px"
  tile:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "22px"
  row-hover:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.row}"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0 14px"
    height: "44px"
  input-soft:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0 14px"
  input-search:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0 14px"
    height: "44px"
  tab-active:
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    padding: "12px 0"
  tab-inactive:
    textColor: "{colors.ink-muted}"
    typography: "{typography.title}"
    padding: "12px 0"
  chip-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  chip-inactive:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  segment-track:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.segment-track}"
    padding: "4px"
  segment-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.segment}"
    padding: "0 22px"
    height: "34px"
  segment-inactive:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
  pagination-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.title}"
    rounded: "{rounded.segment}"
    size: "44px"
  head-fallback-light:
    backgroundColor: "{colors.cover-fallback-light}"
    textColor: "{colors.ink}"
  head-fallback-dark:
    backgroundColor: "{colors.cover-fallback-dark}"
    textColor: "{colors.on-dark}"
  cover-placeholder:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.cover}"
---

# Design System: Wavespace

<!-- impeccable:design-map -->
Name: Wavespace
Status: 실제 코드 기준(2026-12-14 갱신, `feat/redesign`). 2026-12-11 목표 체계로 먼저 쓰고 구현하며 고쳐 온 문서를 배포될 코드에 맞춤. 목표와 달라 실제를 따른 곳은 docs/plan/30-fe-redesign-cover-head.md(로컬) 14장 결정 기록
Colors: primary: ink #111111; neutral: paper #ffffff; neutral: fill #f5f5f7 → fill-strong #e8e8ed → fill-deep #dcdce1; neutral: hairline #e8e8ed; secondary: star-amber #e59a00; semantic: alert-red #c62828; semantic: like-red #d91843; brand: logo-blue #1d4ed8; data: 커버 머리 색(곡마다, 클램핑), 사진 없는 회원의 기본 그림 `--mb-avatar-empty`(`#e8e8ed` / 사람 `#8e8e93`), 사진 없는 아티스트의 첫 글자 10쌍 `--mb-avatar-*`, 관리자 차트 `--mb-viz-*`, 관리 콘솔 전용 값 `.mb-admin-theme` (+ more in the sidecar)
Fonts: Pretendard Variable (display-xl, display, headline-sm, avg, stat, lead, title, body, label, meta)
Spacing: xs 8px, sm 12px, md 16px, lg 24px, gutter 40px, section 56px
Radius: thumb 6px, cover 10px, row 10px, tooltip 8px, segment 8px, segment-track 10px, field 12px, dialog 16px, tile 18px, pill 9999px
North Star: "커버가 칠한 머리, 조용한 본문"
Rules:
- The Two Layers Rule. 커버가 있는 화면은 상단 막대까지 감싸는 커버 색 머리 + 흰 무채색 본문으로 짠다. 커버가 없는 화면은 흰 머리(24px 제목). 둘은 직선으로 나뉘고 그라데이션으로 섞지 않는다. 이미 고른 이미지가 우선이다. 아티스트 배경 사진이 있으면 사진 띠, 리스트 R2 배너가 있으면 배너 + 흰 머리를 쓰고, 없을 때만 색 머리를 쓴다. 프로필은 최애 4선 1번 곡 색 머리, 리뷰 화면은 맨 위에 크게 싣는 리뷰의 커버 색 머리.
- The Ink Rule. UI 강조는 검정 `#111111` 하나다. 주 버튼, 활성 탭, 선택된 필터 칩, 재생 단추. 코발트(`#1d4ed8`)는 로고 파형과 운영자의 로고 사진에만 남긴다(예외: 누른 좋아요의 하트와 숫자·글자는 빨강 `#d91843`(`--mb-like`, 2026-12-29 사용자 결정), 관리 콘솔은 The Admin Console Rule, 떠 있는 하단 막대는 The Dock Glass Rule).
- The Muted Cover Rule. 커버 대표색을 원색 그대로 칠하지 않는다. OKLCH 밝기 `L' = clamp(L − 0.08, 0.30, 0.70)`, 채도 `C' = min(C × 0.75, 0.12)`, 색상 유지(노랑 `#fdc903` → 머스타드 `#bc9a39`).
- The Contrast Flip Rule. 머리 글자·아이콘·버튼은 머리 면 명도에 따라 검정 `#111111` 또는 흰색 중 대비가 큰 쪽을 쓰고 4.5:1 이상을 지킨다. 둘 다 못 미치면 면 밝기를 내린다.
- The Head Button Rule. 머리 안 주 버튼(리뷰 쓰기 등)도 커버 색이 아니라 검정이다. 어두운 머리 위에서만 흰 바탕 + 검정 글자로 자동 반전한다.
- The Achromatic Fallback Rule. 채도가 낮은 커버(OKLCH `C < 0.035`)는 색을 입히지 않는다. 밝으면 연회색 `#f3f4f6`, 어두우면 딥 차콜 `#18181b`. 추출 실패는 연회색. 홈은 옆에 보이는 다음 디깅 곡(이번 주를 다 들었으면 내 취향 디깅의 곡) → 추천 곡(또는 인기 곡) 첫 곡 → `#18181b` 순서.
- The Tile Rule. 바탕은 순백, 카드는 `#f5f5f7` 회색 채움 타일(반경 18, 경계·그림자 없음). 1px `#e8e8ed` 선은 줄 목록에만 쓴다. 관리 콘솔은 The Admin Console Rule, 커뮤니티는 The Community Thread Rule을 따른다.
- The Community Thread Rule. 커뮤니티 피드와 글 상세(`/community`, `/board/:id`)는 대화처럼 촘촘히 읽히는 것이 우선이라 The Tile Rule과 테두리 금지의 예외다(2026-12-18 사용자 결정). 순백 바탕에 회색 면을 쓰지 않고 1px `#e8e8ed` 선으로만 나눈다: 작성칸·댓글 입력은 아래 선, 첨부 곡은 1px 선을 두른 흰 카드, 선 단추(`Button variant="outline"`, '팔로잉'·'곡 첨부')는 1px `#d4d4d8`. 올리기·글쓰기·팔로우·첨부 곡 재생·댓글 등록은 처음부터 검정이고, 비어 있어도 끄지 않고 빈 칸으로 초점을 보낸다. 피드의 제목은 본문과 같은 15px, 상세의 제목은 20px이다. 공지는 작성칸과 글 목록 사이의 한 줄 목록(최대 3줄, 아바타 칸 36px에 검정 확성기 20px + '공지' 14px/700 + 제목 15px + 댓글 수)이고, 면·배지·강조색 없이 묶음 아래 선 하나로만 나눈다. 반응 줄과 댓글(`DetailReactions`·`CommentSection`)은 리뷰·리스트 상세도 같은 모양이다. 그 밖의 다른 화면은 첨부 곡·재생 단추·팔로우·타일 모두 회색 그대로 둔다.
- The Default Avatar Rule. 사진을 올리지 않은 회원은 어디서나 같은 회색 기본 그림이다(2026-12-22 사용자 결정). 이름 첫 글자나 회원별 색으로 구별하지 않고, 옆에 적힌 이름이 그 일을 맡는다. 아티스트는 사진을 먼저 쓰고, 없을 때만 이름 첫 글자 원을 쓴다(사람 그림은 밴드와 맞지 않고 회원처럼 보임).
- The Operator Mark Rule. 운영자(관리자 권한이 있는 계정)의 이름 옆에는 글·댓글·리뷰·알림·프로필 어디서나 검정 알약 안에 흰 글자로 '운영자'를 붙인다(`OperatorBadge`, 색 머리 위에서는 The Head Button Rule처럼 반전, 2026-12-22 사용자 결정). 파란 체크처럼 유명인 인증으로 읽히는 아이콘은 쓰지 않는다. 사진을 올리지 않은 운영자는 회색 기본 그림 대신 로고(`--mb-avatar-operator` 바탕 + 흰 파형 막대 5개)이고, 이 파랑은 색 머리 위에서도 바뀌지 않는다. 운영자 프로필은 소개와 쓴 글만 보이고 팔로우 단추와 취향 일치는 두지 않는다.
- The Labeled Icon Rule. 글자 없는 둥근 아이콘 버튼은 `aria-label`과 같은 문구의 hover·초점 툴팁을 반드시 단다. 상세 머리의 둥근 단추는 휴대폰에서 원 아래 짧은 이름을 함께 보인다.
- The Plain Label Rule. 라벨·탭·상태 글자는 보통의 한국어 문장 표기로 쓴다.
- The Formal Tone Rule. 화면의 안내·오류·상태 문구는 합쇼체(`~습니다`/`~입니다`)로 통일한다.
- The Tabular Numbers Rule. 개수·평점·날짜·시간 등 모든 숫자는 전역 설정의 tabular-nums로 정렬한다. 예외: 관리자 KPI 카드의 큰 값 하나는 세로로 맞출 열이 없어 비례 숫자(`proportional-nums`)로 쓴다.
- The Admin Console Rule. 관리 콘솔(`/admin/*`)은 판독이 우선이라 The Ink Rule·The Tile Rule과 테두리 금지의 예외다(2026-12-18 사용자 결정). 바탕 `#f3f4f6`, 흰 카드(1px `#d4d8e0`, 반경 14, 그림자 없음), 보조 글자 `#575760`, 강조(주 버튼·활성 탭·링크·차트 기본 막대)는 로고 파랑 `#1d4ed8` 하나다. 의미색(성공 초록·주의 호박·위험 빨강·정보 파랑)은 상태 배지·안내·지표 증감·신고 수·위험 버튼·차트에만 쓰고, 뜻은 늘 글자·아이콘·화살표가 함께 전한다. 값은 `.mb-admin-theme`(`components/admin/admin.css`) 안에만 두고 일반 화면에는 쓰지 않는다.
- The Dock Glass Rule. 1024px 미만에서 떠 있는 하단 탭바와 그 위 미리듣기 막대만 투명한 유리(`.mb-dock-glass`)다(2026-12-18 사용자 결정. 흰 95%·그림자 없음·코발트 금지의 예외). 밝은 유리는 흰 70% + 뒤 배경의 어두운 쪽을 끌어올리는 흐림, 어두운 유리는 커버 색 45%를 섞은 어두운 면 76%. 어두운 색 면(색 머리·디깅 바탕)의 아래 끝이 탭바 가운데보다 아래에 있는 동안만 어두운 유리이고 240ms(디깅 450ms)로 바뀐다. 고른 탭은 로고 코발트 계열(밝은 유리 `#1e40af`, 어두운 유리 `#93c5fd`)과 둥근 바탕, 나머지와 '평가'는 같은 보조 색. 글자는 어떤 커버 위에서도 4.5:1 이상(`indexCss.test.js`가 계산). 탭이 없는 화면의 붙은 막대와 데스크톱 막대는 `.mb-glass` 그대로.
- The Admin Data Color Rule. 관리자 데이터 시각화(누적 막대·도넛·세그먼트 막대 등 "무엇인지"가 주제인 차트)에만 범주 색 5개를 고정 순서로 쓴다: 보라 `#6a4ce2` · 주황 `#f47230` · 청록 `#00b894` · 노랑 `#f2a600` · 분홍 `#ee7fac` (`--mb-viz-1~5`). "얼마나"가 주제인 농도 칸(히트맵·재방문 표)은 파랑 5단계 `--mb-heat-0~4`, "어떤 상태인지"가 주제인 조각은 범주 색 대신 의미색(The Admin Console Rule)을 쓴다. 주황·청록·노랑·분홍은 바탕 대비 3:1 미만이라 범례와 표 보기를 반드시 함께 둔다. 5개를 넘으면 새 색을 만들지 않고 '기타'로 접는다.
Don't:
- Don't 커버 원색을 그대로 머리에 칠하거나, 커버 추출 색을 버튼·링크·글자 색으로 쓰지 않는다.
- Don't 그라데이션, 글로우, 두 번째 강조색을 쓰지 않는다. 색 면은 커버 머리, 디깅 바탕, 온보딩 스테이지(`/welcome`의 왼쪽 패널, 1024px 미만은 위쪽 패널), 리뷰 작성 창의 커버 패널(`ReviewDialog`의 왼쪽, 768px 미만은 위쪽)에만 허용한다. 예외: 아티스트 사진 머리에서 흰 글자 대비를 지키는 검정 막(`.mb-banner-scrim`), 떠 있는 하단 막대의 1px 반사광 고리(The Dock Glass Rule. 바탕은 단색). 랜딩(비로그인 첫 화면 `/`)은 설득 화면이라 히어로 커버 무대 뒤 커버 색 광원과 고른 기능 탭 알약의 커버 색을 쓴다. 관리 콘솔의 강조색과 의미색은 The Admin Console Rule을 따르고, 범주 색(The Admin Data Color Rule)은 차트의 막대·조각·견본에만 쓰고 버튼·링크·글자·배지에는 쓰지 않는다.
- Don't 카드·타일·버튼·칩에 그림자나 경계선을 쓰지 않는다(그림자는 커버, 대화상자·메뉴, 세그먼트 활성, 떠 있는 하단 막대만). 경계선 예외: 색 머리 안의 머리 선 버튼(Head Line)과 둥근 아이콘 버튼은 `--mb-on-cover-line` 1.5px 안쪽 테두리, 일반 입력칸은 `--mb-input-border` 1px, 관리 콘솔의 카드·버튼·배지(The Admin Console Rule), 커뮤니티의 첨부 곡 카드와 선 단추(The Community Thread Rule).
- Don't 흐림(`backdrop-filter`)을 상단 막대·플레이어·모바일 하단 막대 밖에서 쓰지 않는다. `.mb-glass` 막대 바탕은 흰 95% 아래로 내리지 않는다(어두운 커버가 지나갈 때 보조 글자 4.5:1 유지). 떠 있는 하단 막대는 The Dock Glass Rule.
- Don't 보조 글자에 `#6e6e73`보다 옅은 회색을 쓰지 않는다(`#86868b`은 흰 바탕 3.6:1로 미달).
- Don't 메타 글자를 14px 아래로 내리지 않는다(예외: 푸터 고지·약관 줄 12px, 768px 미만 11px / 떠 있는 하단 탭 이름 12px).
- Don't 화면이 저절로 움직이게 하거나 목록을 순차로 등장시키지 않는다. 예외: 랜딩은 스크롤 진행도에 맞춘 히어로 커버 아치·소개 문단 채움과, 화면에 들어올 때 한 번 떠오르는 등장(28px 아래·투명 → 제자리, 큰 그림·카드는 0.97배에서, 글 0.7s·그림 0.85s(1024px 미만은 0.5s), `cubic-bezier(0.22, 1, 0.36, 1)`, 15% 진입, 한 번 보이면 유지)과 같은 묶음 안 제목 → 본문 → 단추·커버 줄의 80ms 간격 순차 등장(2026-12-14 사용자 결정. 1024px 미만은 요소마다 화면에 들어올 때). 히어로 첫 묶음은 스크롤을 기다리지 않고 시작 화면이 걷힐 때 같은 방식으로 등장(제목은 LCP 요소라 투명 없이 위치만 올라옴)을 쓴다. 움직임 줄이기 설정이면 모든 움직임이 멈춘 완성 상태로 보인다. 랜딩 예외는 로그인 화면·다른 화면으로 번지지 않는다. 남의 프로필 '취향 일치'만 랜딩처럼 화면에 들어올 때 숫자와 막대가 0에서 한 번 오른다(0.9s, 2026-12-15 사용자 결정). 디깅 카드는 기기마다 처음 볼 때 한 번만 좌우로 40px 밀렸다 돌아오며 밀기를 알린다(1.8s, 휴대폰 폭이나 터치 기기, 누르면 바로 멈춤, 2026-12-18 사용자 결정).
- Don't 이모지나 글리프 문자를 아이콘 대신 쓰지 않는다. 대문자 eyebrow·넓은 자간·장식 라벨을 쓰지 않는다.
- Don't `alert()`를 쓰지 않는다. 좋아요의 눌림 상태를 추측해 표시하지 않는다. 처음 상태는 서버가 준 값이고, 방금 누른 것만 바로 바꿔 보인 뒤 실패하면 되돌린다.
- Don't 따뜻한 종이색(`#f5f4f0`) 바탕 + 흰 카드 + 코발트 버튼의 이전 체계, `--mmo-*` 토큰, Manrope를 쓰지 않는다.
Do:
- Do 머리 색은 `useCoverTone`(64px 커버를 캔버스로 읽음)으로 정하고, 결과 변수(`--mb-cover`, `--mb-on-cover`, `--mb-on-cover-2`, `--mb-on-cover-2-fill`, `--mb-on-cover-hover`, `--mb-on-cover-line`, `--mb-head-btn`, `--mb-head-btn-ink`)를 머리 요소에만 넣는다.
- Do 배경 사진이 있는 아티스트는 머리 색 대신 사진을 깐다. 아티스트 화면은 큰 머리(`ArtistHero`), 리뷰 상세는 작은 머리 크기 그대로(`BannerPhoto compact`, 막은 전체 검정 0.62 이상). 출처는 머리가 아니라 본문 아래에 둔다.
- Do 상단 막대는 맨 위에서 머리 색, 머리를 지나면 흰 95% + `saturate(180%) blur(20px)` + 헤어라인으로 200ms 전환한다. `backdrop-filter`를 못 쓰는 브라우저와 `prefers-reduced-transparency: reduce`에서는 불투명 흰색.
- Do 1024px 미만의 하단 탭은 가장자리에서 12px 띄운 유리 알약(높이 64px, 최대 480px, 채움형 아이콘 22px 다섯 개, 홈·음악·평가·디깅·나)이고 고른 탭에만 둥근 바탕이 옮겨 다닌다. 커뮤니티·회원·남의 프로필처럼 속한 탭이 없는 화면에서는 아무 탭도 켜지 않는다. 미리듣기 막대는 그 8px 위에 뜨는 58px 유리 알약(The Dock Glass Rule). 하단 탭이 없는 화면(글쓰기·온보딩)과 1024px 이상에서는 화면 아래에 붙은 막대. 세로 500px 이하는 탭(54px)과 미리듣기 막대를 한 줄에 나란히.
- Do 버튼은 알약(본문 44px, 머리 48px). 주·보조(회색 채움)·고스트·위험 + 머리용 주·선 + 둥근 아이콘 버튼.
- Do 작은 글자 링크는 글자 크기를 두고 눌림 영역만 넓힌다: 빈 줄은 `.mb-hit`(약 40px), 제목 바로 아래는 `.mb-hit-under`(약 31px), 말줄임 상자에는 `.mb-hit-box`·`.mb-hit-line`을 함께. 최소 24px.
- Do 섹션 사이 56px(모바일 44px), 컨테이너 1200px, 좌우 여백 40px(모바일 20px).
- Do 디깅 바탕은 지금 카드 커버 색(시작 전에는 부채꼴 맨 앞의 첫 곡)을 450ms(시작 전 조건을 바꿀 때는 200ms)로 전환하고, 줄인 모션에서는 즉시 바꾼다. 서서히 바뀌는 것은 바탕·상단 막대·하단 유리의 바탕뿐이고 글자·아이콘은 한 번에 바뀐다(카드가 나가는 동안 프레임마다 다시 계산하는 요소를 줄임).
- Do 목록에서 방금 더한 한 줄은 250ms 동안 자리가 열리며 나타나고, 지운 줄은 흐려지며 접힌다. 격자와 순서 바꾸기는 남은 항목이 새 자리로 미끄러진다. 처음 그린 목록·더 보기·정렬 변경에는 움직임을 넣지 않고, 줄인 모션에서는 즉시 바뀐다.
- Do 온보딩 스테이지도 디깅 바탕처럼 커버 색을 450ms로 전환하고 줄인 모션에서는 즉시 바꾼다. 무채색 커버는 건너뛰고 색이 있는 첫 커버를 쓰며, 후보가 모두 무채색이면 이전 색을 둔다. 고른 것이 없으면 인기 곡 커버 가운데 가장 선명한 색이다. 넓게 깔리는 면이라 밝기 0.45(OKLCH)보다 어두운 색은 색조를 지킨 채 0.45로 올린다.
- Do 리뷰 작성 창의 커버 패널은 온보딩 스테이지와 같은 색 규칙(0.45보다 어두운 색만 같은 색조로 올림)을 쓰되, 무채색·추출 실패는 올리지 않고 폴백 색 그대로 둔다. 이 창만 대화상자 반경이 24px이다(안쪽 패널 20px).
- Do 커버는 반경 10px, 깊은 부드러운 그림자로 화면에서 유일하게 떠 있게 둔다.
- Do 곡·앨범 상세에는 탭 줄을 두지 않고, 리뷰 전체는 '인기 리뷰'의 '모두 보기'로 연다. 묶음이 넷인 아티스트 상세 탭은 색·사진 머리 안이 아니라 머리 바로 아래 흰 본문 맨 위(머리 끝에서 8px, md 12px)에 프로필과 같은 밑줄 탭으로 두고, 헤어라인은 본문 폭 전체로 잇는다(배경 사진의 밝기에 글자와 밑줄이 영향받지 않게). 머리는 동작 줄에서 끝나고 아래 여백 48px(md 64px)로 위쪽(뒤로 줄 + 여백 약 68px)과 균형을 맞춘다.
- Do 좋아요·댓글·링크 복사 아이콘은 20px에 본문과 같은 검정이고, 누른 좋아요는 속을 채우고 숫자·글자까지 빨강 `--mb-like`이다. 커버 머리 위에서는 둘 다 머리 글자색이고 누르면 속만 채운다. 댓글마다 붙는 좋아요만 16px 회색으로 물러나고, 누르면 같은 빨강이다. 리뷰 탭(`/reviews`)의 한 줄은 768px보다 좁으면 반응이 작성자 줄에 함께 놓이므로 아이콘만 16px로 줄이고 색은 그대로 둔다. 이 빨강은 다른 버튼·배지·링크에 쓰지 않는다.
- Do 리뷰는 별점 → 제목 → 본문을 앞세우고 글은 전체 폭으로 쓴다. 세로로 쌓이는 리뷰는 상자 없는 헤어라인 줄, 옆으로 나란히 놓는 리뷰(곡·앨범의 '인기 리뷰')만 회색 타일로 하고 작성자와 반응을 바닥에 붙인다. 피드의 별점은 곡 행에 둔다. 본문의 주소는 새 창 링크로 바꾸고, 첫 YouTube 영상은 본문과 반응 사이에 둔다('인기 리뷰' 타일과 리뷰 탭에는 두지 않는다). 개인 평가는 별 다섯 개 + 숫자, 별 하나 + 숫자는 평균에만.
- Do 홈 타임라인과 `/reviews` 조건 없는 최신순에서는 한 사람의 하루를 글 3편, 별점 1개(별점은 3개부터)까지만 펼치고, 나머지는 그 사람의 마지막 줄 바로 아래 회색 타일 한 줄로 접는다('지인 님의 다른 리뷰 2편', '지인 님이 평가한 다른 42곡'). 글과 별점은 따로 센다. 헤어라인 목록 안에 회색 타일을 두는 것은 이 접기뿐이다(2026-12-30 사용자 결정).
- Do 타일 바탕은 hover에도 `#f5f5f7` 그대로다. 카드 전체가 링크인 타일만 누르는 동안 한 단계 진해진다.
Map: frontend/src/index.css
Map: frontend/tailwind.config.js
Map: frontend/src/utils/coverTone.js
Map: frontend/src/hooks/useCoverTone.js
Map: frontend/src/components/layout/CoverHead.jsx
Map: frontend/src/components/ui/
Map: frontend/public/fonts/pretendard-43768097
Map: frontend/src/pretendard.css
Map: frontend/src/utils/kick.js
Full: .impeccable/design-full.md (read a section when you need its detail)
