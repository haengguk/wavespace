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

> 2026-12-11 목표 체계로 먼저 쓰고 구현하며 고쳐 온 문서를 2026-12-14 실제 코드(`feat/redesign`) 기준으로 갱신했다. 프런트매터 토큰과 Overview ~ Motion, Components의 공용 부품(Buttons·Round Icon Button·Tooltip·Tiles·Filter Chips·Inputs·Navigation·Tabs·Select·Pagination·Preview Player·ActionList·EmptyState·Cover Head)은 코드에서 확인한 값이다. 목표와 달라 실제를 따른 곳은 `docs/plan/30-fe-redesign-cover-head.md`(로컬) 14장 결정 기록에 있다.
> Screens 중 머리 구조가 바뀐 화면(홈 대시보드·곡 상세·앨범 상세·아티스트·리스트 상세·디깅·프로필)은 새 구조로 다시 썼고 항목 이름에 “개편 구조”라고 표시했다.
> 그 밖에 아직 옛 표현이 남은 Components·Screens 문단(공연·리스트 편집 등)은 개편 전 기록으로, **배치·동작·접근성·키보드 설명은 그대로 유효**하지만 색과 모양은 다음처럼 바꿔 읽는다:
> “코발트·링크 코발트” → 검정 `#111111`(글 속 링크는 밑줄), “코발트 워시”·“accent-soft” → 회색 채움 `#f5f5f7`, “페이지 회색 바탕”·“회색 본문” → 흰 바탕, “서피스 카드·흰 판(8px)” → 회색 채움 타일(18px), “8px 라운드 버튼” → 알약 버튼, “헤어라인 테두리 팝오버” → 흰 면 + 그림자 16px 라운드, “입력칸 8px 라운드” → 12px, “코발트 포커스 링·초점 테두리” → 검정 `#111111`.

## Overview

**Creative North Star: "커버가 칠한 머리, 조용한 본문"**

곡·앨범·아티스트 화면의 맨 위는 그 커버에서 뽑은 색이 상단 막대까지 칠한다. 원색을 그대로 쓰지 않고 한두 톤 눌러, 바탕은 눈부시지 않고 커버가 앞으로 또렷하게 떠오른다. 그 아래 본문은 어떤 화면이든 같은 흰 바탕의 무채색이다. 곡마다 첫인상은 다르지만 읽고 쓰는 부분은 서비스 전체가 같은 모습이다.

UI 자체는 검정 하나로 말한다. 색은 커버 머리와 노란 별, 오류 빨강이 전부다. 면은 경계선이 아니라 흰 바탕과 회색 채움 타일의 차이로 나누고, 입체감은 커버 그림자 하나에 모은다. 리뷰·평가가 0~3개뿐인 상태가 흔하므로 빈 상태, 로딩 스켈레톤, 인라인 오류를 모든 화면이 같은 부품으로 갖춘다.

**Key Characteristics:**
- 커버가 있는 화면: 커버 색 머리(클램핑, 곡마다 다름) + 흰 무채색 본문
- 커버가 없는 화면: 흰 머리(24px 제목) + 같은 본문
- 강조색은 검정 `#111111` 하나, 별은 앰버, 오류만 빨강. 코발트는 로고 파형에만
- 순백 바탕, `#f5f5f7` 회색 채움 타일(18px), 줄 목록만 1px `#e8e8ed` 선
- 관리 콘솔(`/admin/*`)만 예외: 옅은 회색 바탕, 테두리 있는 흰 카드, 로고 파랑 강조(The Admin Console Rule)
- 알약 버튼(본문 44px · 머리 48px)과 툴팁 달린 둥근 아이콘 버튼
- 단일 Pretendard Variable, 본문 15px / 1.6, 모든 숫자 tabular-nums, 제목은 음의 자간
- 상단 막대는 맨 위에서 머리 색, 머리를 지나면 흰 95% + 흐림

## Colors

토큰은 `frontend/src/index.css`의 `--mb-*` 변수이며 Tailwind에서는 `mb.*`로 노출된다. 변수 이름은 개편 전과 같고 값만 바뀐다.

### Primary
- **잉크** (ink, `--mb-text` · `--mb-accent` · `--mb-accent-text`, `#111111`): 본문 글자, 주 버튼 바탕, 재생 단추, 활성 탭 글자와 2px 밑줄, 선택된 필터 칩 바탕, 툴팁 바탕, 포커스 링.
- **잉크 hover** (ink-hover, `--mb-accent-hover`, `#000000`): 주 버튼 hover.

### Neutral
- **페이퍼** (paper, `--mb-bg`, `#ffffff`): 페이지 바탕.
- **서피스** (surface, `--mb-surface`, `#ffffff`): 대화상자·메뉴·입력칸·세그먼트 활성처럼 떠 있는 면.
- **채움** (fill, `--mb-surface-2` · `--mb-accent-soft`, `#f5f5f7`): 타일, 보조 버튼, 둥근 아이콘 버튼, 미선택 칩, 검색칸, 세그먼트 트랙, 흰 면 위 hover, 활성 메뉴 바탕.
- **진한 채움** (fill-strong, `--mb-fill-strong`, 흰 바탕에서는 `--mb-surface-3`): 채움 위 hover, 분포·진행 막대의 바탕.
- **더 진한 채움** (fill-deep, `--mb-fill-deep`): 타일(`.mb-tile`)·회색으로 차오른 줄 안에서 한 단계 더 진해져야 하는 면. 타일 안에서는 `--mb-surface-2`→fill-strong, `--mb-surface-3`·`--mb-border`→fill-deep으로 변수가 한 단계씩 밀린다.
- **헤어라인** (hairline, `--mb-border`, `#e8e8ed`): 줄 목록 구분선만.
- **필드 보더** (field-border, `--mb-input-border`, `#8e8e93`): 일반 입력칸 테두리와 빈 별 외곽선. 흰 바탕 3.3:1.
- **잉크 뮤트** (ink-muted, `--mb-text-2`, `#6e6e73`): 메타, 날짜, 라벨, 비활성 탭, 자리표시자, 아이콘. 흰 바탕 5.0:1, 채움 위 4.6:1. 이보다 옅은 회색 글자는 쓰지 않는다. 예외는 꺼진 주 단추 글자(ink-disabled, `--mb-text-3`) 하나뿐이다(비활성 컨트롤은 대비 기준 밖이고, 읽을 글자에는 쓰지 않음).

### Secondary
- **별 앰버** (star-amber, `--mb-star`): 별점 채움과 별점 분포 막대 중 표가 있는 칸. 표가 없는 칸은 3px 회색 바닥선(`--mb-border`), 필터로 고른 칸은 검정이다(사용자 결정 2026-12-11, 시안의 회색 막대 대신).
- **별 외곽선** (star-edge, `--mb-star-edge`): 채운 별의 외곽선. 앰버 면만으로는 흰 바탕 대비가 2.0:1이라 별 모양이 3:1(WCAG 1.4.11)을 넘도록 진한 앰버 선을 두른다.

### Semantic
- **경고 레드** (alert-red, `--mb-danger`): 오류 문구, 삭제·탈퇴 액션.
- **좋아요 레드** (like-red, `--mb-like`): 누른 좋아요의 하트와 숫자·글자(사용자 결정 2026-12-29). 흰 바탕 5.0:1, 채움 위 4.6:1. 커버 머리 위에서는 머리 글자색으로 바뀐다. 다른 곳에는 쓰지 않는다.

### Data & Brand Colors
UI 강조색이 아니라 데이터나 브랜드 자산이 가져오는 색이다.
- **커버 머리 색**: 커버에서 뽑아 클램핑한 색(아래 Cover Head). 토큰이 아니라 그 곡의 커버가 정한다.
- **아바타 색** (`--mb-avatar-{색}` 바탕 / `--mb-avatar-{색}-ink` 글자): `Avatar.jsx`가 이름 해시로 고르는 10쌍(모든 쌍 7:1 이상). 배열 순서가 해시의 인덱스라 순서를 바꾸면 기존 사용자의 색이 바뀐다.

| 순서 | 바탕 | 글자 |
|---|---|---|
| `blue` | `--mb-avatar-blue` #dbeafe | `--mb-avatar-blue-ink` #1e40af |
| `violet` | `--mb-avatar-violet` #ede9fe | `--mb-avatar-violet-ink` #5b21b6 |
| `pink` | `--mb-avatar-pink` #fce7f3 | `--mb-avatar-pink-ink` #9d174d |
| `orange` | `--mb-avatar-orange` #ffedd5 | `--mb-avatar-orange-ink` #9a3412 |
| `amber` | `--mb-avatar-amber` #fef3c7 | `--mb-avatar-amber-ink` #92400e |
| `green` | `--mb-avatar-green` #dcfce7 | `--mb-avatar-green-ink` #166534 |
| `teal` | `--mb-avatar-teal` #ccfbf1 | `--mb-avatar-teal-ink` #115e59 |
| `cyan` | `--mb-avatar-cyan` #cffafe | `--mb-avatar-cyan-ink` #155e75 |
| `rose` | `--mb-avatar-rose` #ffe4e6 | `--mb-avatar-rose-ink` #9f1239 |
| `indigo` | `--mb-avatar-indigo` #e0e7ff | `--mb-avatar-indigo-ink` #3730a3 |

- **로고 블루** (`--mb-logo`, `#1d4ed8`): `BrandLogo`의 파형과 시작 화면 로고에만 쓴다(관리 콘솔은 같은 값을 강조색으로 쓴다. The Admin Console Rule). 색 머리 위에서는 파형도 머리 글자색(`--mb-on-cover`)을 따른다. 시작 화면(`index.html`)과 파비콘은 CSS가 읽히기 전에 그려져 같은 값을 직접 쓴다.

### Named Rules
**The Ink Rule.** UI 강조는 검정 하나다. 주 버튼·활성 탭·선택 칩·재생 단추가 모두 검정이고, 코발트는 로고 파형에만 남는다(예외: 누른 좋아요의 빨강, 관리 콘솔은 The Admin Console Rule). 커버 머리 색, 별 앰버, 아바타 색, 로고 블루는 데이터·브랜드 색이지 UI 강조색이 아니다.

**The Tile Rule.** 바탕은 순백, 카드는 회색 채움 타일이다. 1px 선은 줄 목록 구분에만 쓰고 카드 테두리로 쓰지 않는다(관리 콘솔은 The Admin Console Rule). 커뮤니티는 The Community Thread Rule을 따른다.

**The Community Thread Rule.** 커뮤니티 피드와 글 상세(`/community`, `/board/:id`)는 대화처럼 촘촘히 읽히는 것이 우선이라 The Tile Rule과 테두리 금지의 예외다(2026-12-18 사용자 결정). 순백 바탕에 회색 면을 쓰지 않고 1px `#e8e8ed` 선으로만 나눈다: 작성칸·댓글 입력은 아래 선, 첨부 곡은 1px 선을 두른 흰 카드, 선 단추(`Button variant="outline"`, '팔로잉'·'곡 첨부')는 1px `#d4d4d8`. 올리기·글쓰기·팔로우·첨부 곡 재생·댓글 등록은 처음부터 검정이고, 비어 있어도 끄지 않고 빈 칸으로 초점을 보낸다. 피드의 제목은 본문과 같은 15px, 상세의 제목은 20px이다. 공지는 작성칸과 글 목록 사이의 한 줄 목록(최대 3줄, '공지' 14px/700 + 제목 15px + 댓글 수)이고, 면·배지·강조색 없이 묶음 아래 선 하나로만 나눈다. 반응 줄과 댓글(`DetailReactions`·`CommentSection`)은 리뷰·리스트 상세도 같은 모양이다. 그 밖의 다른 화면은 첨부 곡·재생 단추·팔로우·타일 모두 회색 그대로 둔다.

**The Field Border Rule.** 일반 입력칸 테두리만 `input-border`다. 검색칸은 회색 채움으로 식별한다. 빈 별 외곽선도 3:1을 넘어야 하는 그래픽이라 같은 색을 쓴다.

**The Admin Console Rule.** 관리 콘솔(`/admin/*`)은 판독이 우선이라 The Ink Rule·The Tile Rule과 테두리 금지의 예외다(2026-12-18 사용자 결정). 바탕 `#f3f4f6`, 흰 카드(1px `#d4d8e0`, 반경 14, 그림자 없음), 보조 글자 `#575760`, 강조(주 버튼·활성 탭·링크·차트 기본 막대)는 로고 파랑 `#1d4ed8` 하나다. 의미색(성공 초록·주의 호박·위험 빨강·정보 파랑)은 상태 배지·안내·지표 증감·신고 수·위험 버튼·차트에만 쓰고, 뜻은 늘 글자·아이콘·화살표가 함께 전한다. 값은 `.mb-admin-theme`(`components/admin/admin.css`) 안에만 두고 일반 화면에는 쓰지 않는다. 차트의 범주 색은 DESIGN.md의 The Admin Data Color Rule 그대로다.

| 자리 | 값 |
|---|---|
| 바탕 / 탭 띠 | `#f3f4f6` / 흰 면 + 아래 1px `#d4d8e0` |
| 카드(`.mb-tile`) | 흰 면, 1px `#d4d8e0`, 14px 라운드 |
| 카드 안 상자 / 펼친 행 | `#f7f7f9` + 1px `#e2e5ec` / `#fafbfc` + 위 1px `#e5e7eb` |
| 보조 글자 | `#575760` |
| 강조 / hover / 옅은 면 | `#1d4ed8` / `#1e40af` / `#eff6ff` |
| 위험: 글자 / 막대·점 / 흰 글자를 얹는 면 | `#b91c1c` / `#dc2626` / `#c62828` |
| 성공: 글자 / 막대·점 | `#047857` / `#059669` |
| 주의: 글자 / 막대·점 | `#92400e` / `#b57600` |
| 차트 보조: 기준 시점 / 지난 칸 / 빈 트랙 / 눈금선 / 0건 자국 | `#64748b` / `#7b8798` / `#e2e8f0` / `#e2e5ec` / `#94a3b8` |
| 농도 0~4단계 | `#f1f5f9` · `#dbeafe` · `#bfdbfe` · `#60a5fa` · `#1d4ed8`(단계마다 글자색 짝 `--mb-heat-N-ink`) |

공용 부품은 그대로 쓰고 면과 테두리만 바꾼다. 보조 버튼과 검색칸은 흰 면 + 1px `#c9cfd9`, 위험 버튼은 `#fef2f2` + 1px `#fca5a5`, 세그먼트는 트랙에 1px `#d4d8e0`. 확인 창과 메뉴의 면은 일반 화면 값(`#f5f5f7` 단계)으로 되돌리고 강조색과 보조 글자만 콘솔 값을 쓴다. 조각 CSS라 관리 화면을 떠난 뒤에도 문서에 남으므로 `.mb-admin-theme` 밖을 건드리는 규칙은 두지 않는다(`adminTheme.test.jsx`가 검사).

## Cover Head

커버가 있는 화면(곡·앨범·아티스트·리뷰·리스트 상세, 홈, 프로필)의 맨 위 색 면과, 디깅의 카드 뒤 바탕이다.

### 색 정하기
1. 커버 URL을 `useCoverTone(url)`에 넘긴다. 캐시(메모리 → `sessionStorage`)에 있으면 첫 그림부터 그 색이다.
2. 다른 출처의 읽기를 허용하는 호스트(`*.mzstatic.com`, `upload.wikimedia.org`, `assets.fanart.tv`)만 별도 `Image`(`crossOrigin="anonymous"`)로 받는다. mzstatic은 `64x64bb` 크기만 받는다. 화면에 보이는 `<img>`에는 `crossOrigin`을 붙이지 않는다. R2(`media.wavespace.site`)와 KOPIS 포스터는 추출하지 않는다.
3. 32×32 캔버스에서 색을 묶어 개수 × 채도 가중치로 대표색을 고른다. 거의 흰색·검정·회색은 점수를 깎는다.

### The Muted Cover Rule (원색 금지)
대표색을 OKLCH(L 밝기, C 채도, h 색상)로 바꿔 한두 톤 누른다.

| 단계 | 규칙 |
|---|---|
| 무채색 판정 | `C < 0.035`이면 색을 입히지 않음: `L ≥ 0.6`이면 연회색 `#f3f4f6`, 아니면 딥 차콜 `#18181b` |
| 누르기 | `L' = clamp(L − 0.08, 0.30, 0.70)`, `C' = min(C × 0.75, 0.12)`, `h` 유지 |
| 추출 실패 | 연회색 `#f3f4f6` |

| 커버 | 대표색 | 머리 면 | 글자 |
|---|---|---|---|
| 잔나비 「For Lovers Who Hesitate」 | `#fdc903` | `#bc9a39` 머스타드 | 검정 7.0:1 |
| NewJeans 「Ditto」 | `#a3243a` | `#79222e` 와인 | 흰색 10.1:1 |
| DAY6 「The Book of Us : Gravity」 | `#161c0e` | `#18181b` 딥 차콜 | 흰색 |
| 흰 바탕 커버 | `#f2e9ea` | `#f3f4f6` 연회색 | 검정 |

### The Contrast Flip Rule
머리 면 위에서 검정 `#111111`과 흰색의 대비를 재서 큰 쪽을 글자색으로 쓴다. 이로써 머리는 “밝은 머리” 또는 “어두운 머리”가 된다. 면의 상대 휘도가 약 0.18~0.20이면 둘 다 4.5:1에 못 미치므로 `L'`을 0.02씩 내려 흰 글자 4.5:1을 맞춘다.

| 변수 | 쓰임 | 밝은 머리 | 어두운 머리 |
|---|---|---|---|
| `--mb-cover` | 머리 면 | 클램핑 색 또는 `#f3f4f6` | 클램핑 색 또는 `#18181b` |
| `--mb-on-cover` | 제목·주 글자·아이콘·로고 파형 | `#111111` | `#ffffff` |
| `--mb-on-cover-2` | 보조 글자(머리 면 위 4.5:1이 될 때까지 불투명도를 올림) | `rgba(17,17,17,.72)` 이상(머스타드 위 `.8`) | `rgba(255,255,255,.78)` 이상 |
| `--mb-on-cover-hover` | 머리 안 hover 면, 막대의 검색칸 채움 | `rgba(17,17,17,.08)`, 그 위 검정 글자가 4.5:1에 못 미치면 `rgba(255,255,255,.3)` | `rgba(255,255,255,.12)`, 그 위 흰 글자가 4.5:1에 못 미치면 `rgba(0,0,0,.16)` |
| `--mb-on-cover-strong` | 채운 단추·칸에 올렸을 때(hover)의 한 단계 진한 채움. 글자가 4.5:1을 지키는 데까지만 | `rgba(17,17,17,.14)`까지 또는 `rgba(255,255,255,.42)`까지 | `rgba(255,255,255,.18)`까지 또는 `rgba(0,0,0,.24)`까지 |
| `--mb-on-cover-2-fill` | 반투명 채움 위 보조 글자(검색칸 자리표시자, 막대 보조 글자) | 채운 면 위 4.5:1이 될 때까지 불투명도를 올린 검정 | 같은 방식의 흰색 |
| `--mb-on-cover-line` | 선 버튼·둥근 버튼 테두리, 빈 별 | `rgba(17,17,17,.3)` | `rgba(255,255,255,.4)` |
| `--mb-head-btn` / `--mb-head-btn-ink` | 머리 주 버튼 바탕 / 글자, 툴팁 | `#111111` / `#ffffff` | `#ffffff` / `#111111` |

### The Head Button Rule
머리 안 주 버튼(리뷰 쓰기, 바로 평가하기, 이어서 듣기)은 커버 색을 쓰지 않는다. 밝은 머리에서는 본문과 같은 검정 버튼, 어두운 머리에서만 흰 바탕 + 검정 글자로 뒤집힌다. 선 버튼과 둥근 아이콘 버튼은 `--mb-on-cover-line` 테두리에 `--mb-on-cover` 아이콘이다.

### 출처 순서
- 곡·앨범·리뷰 상세: 그 대상의 커버. 배경 사진이 있는 아티스트의 리뷰는 색 대신 그 사진을 작은 머리 전체에 깐다.
- 아티스트: 배경 사진(관리자 지정 또는 자동 수집)이 있으면 색 대신 그 사진을 상단 막대 밑부터 깐 사진 머리(`ArtistHero`, 어두운 막 + 흰 글자). 없을 때만 색 머리: 아티스트 사진 → 대표 앨범 커버 → 연회색.
- 리스트 상세: R2 커스텀 배너가 있으면 배너를 맨 위에 그대로 보여 주고 그 아래는 흰 머리다(R2는 다른 출처 읽기를 허용하지 않아 색도 뽑지 않음). 배너가 없을 때만 `CoverHead`: 첫 항목 커버 → 연회색.
- 프로필: `CoverHead`, 첫 최애(곡·앨범)의 커버 → (최애가 비었으면) 연회색 `#f3f4f6`. 다시 열면 지난번 커버로 시작(`useRememberedCover`, 홈과 공용).
- 홈: 이번 주 디깅 다음 곡 → (없거나 다 들었거나 비로그인) 추천 곡(또는 인기 곡) 첫 곡 → 딥 차콜 `#18181b`.
- 리뷰 탐색(`/reviews`): 크게 싣는 리뷰의 커버(아티스트는 사진) → 사진 없는 아티스트는 연회색. 실을 리뷰가 없으면 색 머리 없이 흰 화면. 다시 열면 지난번 커버로 시작.
- 디깅: 지금 카드 커버(시작 전에는 부채꼴 맨 앞의 첫 곡, 로그인 전 소개는 맨 앞 인기 곡). 다음 카드 색은 미리 계산해 둔다.

### 상단 막대와 전환
- 머리가 있는 화면에서 상단 막대는 맨 위일 때 머리 색(경계선 없음), 머리 끝을 지나면 흰 95% + `backdrop-filter` 흐림(수치와 이유는 Elevation & Depth) + 아래 헤어라인으로 200ms 전환한다. 막대 안의 글자·검색 칸·로고·배지도 같은 200ms·같은 곡선(`.mb-topbar-row`)으로 함께 바뀌고, 눌림 축소의 속도만 따로다(2026-12-18). 머리 끝은 `IntersectionObserver` 하나로 감지한다.
- 캐시가 없어 색이 늦게 오면 머리는 연회색으로 그려진 뒤 240ms로 색이 들어온다.
- 디깅 카드를 넘길 때 바탕색은 450ms, 시작 전 조건을 바꿀 때는 200ms로 바뀐다. 색은 넘치지 않는 곡선(`--mb-ease-enter`)만 쓴다. 바탕 위 글자·아이콘은 바탕이 절반쯤 바뀐 70ms에 한 번만 바뀐다(2026-12-20. 45개 남짓한 요소가 함께 서서히 바뀌며 카드가 나가는 동안 화면이 끊겼음).
- 줄인 모션(`prefers-reduced-motion: reduce`)에서는 세 전환 모두 즉시 바뀐다.

## Typography

**Display / Body Font:** Pretendard Variable 하나 (`'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`). 가변 woff2를 92개 dynamic subset(`unicode-range`)으로 나눠 `frontend/public/fonts/pretendard-43768097`에서 직접 서비스하고 `font-display: swap`으로 그린다(`frontend/src/pretendard.css`). 라이선스(OFL)는 `frontend/public/fonts/Pretendard-LICENSE.txt`.

**Character:** 중립적인 고딕. 위계는 크기와 굵기(400/600/700/800), 제목의 음의 자간으로 만든다. 전역에 `word-break: keep-all`, `font-variant-numeric: tabular-nums`, `antialiased`가 걸려 있다.

### Hierarchy
- **Display XL** (800, 58px → 모바일 36px, 줄 높이 1.06, -0.04em): 색 머리의 곡·앨범·아티스트 제목.
- **Display** (700, 40px, -0.03em): 프로필의 큰 숫자, 관리 콘솔 제목, 리스트 상세 제목(md 이상, 줄 높이 1.25, -0.025em). 목록 화면의 제목에는 쓰지 않는다. 홈 머리의 질문 문구는 800, 32px → lg 44px → xl 56px.
- **Headline-sm** (700, 24px, -0.02em, 모바일도 같음): 흰 머리의 화면 제목(`PageHead`), 커버가 있는 화면의 섹션 제목(`SectionHeader`). `PageHead` 화면의 섹션 제목은 제목과 같은 크기가 되지 않게 `SectionHeader small`(h2, 20px)로 낮춘다.
- **Avg** (700, 64px, 줄 높이 1, -0.04em, 고정폭 숫자): 평가 블록의 큰 평균. md 미만 타일에서는 Display 크기(40px)에 800.
- **Stat** (700, 22px, 줄 높이 1.25): 관리 콘솔 숫자 칸(`StatTriplet`·KPI 카드), 홈 디깅 제목, 프로필 머리 이름(모바일), 리스트 상세 제목(모바일, 줄 높이 1.35, -0.02em).
- **Lead** (600, 17px): 대화상자 제목, 타일 제목. 강조가 더 필요한 곳은 700.
- **Title** (600, 15px): 버튼·밑줄 탭 글자, 곡명·작성자명, 폼 라벨.
- **Label** (600, 14px): 필터 칩, 세그먼트 칸. 하단 탭 이름만 12px/600(54px 칸에 22px 아이콘과 이름이 함께 들어가게).
- **Body** (400, 15px, 1.6): 기본 본문. 리뷰·게시글 본문은 최대 68ch.
- **Meta** (400, 14px): 날짜, 아티스트, 통계, 툴팁. 14px 아래로 내리지 않는다. 예외는 푸터(12px, 768px 미만 11px)와 하단 탭 이름(12px)이다.
- **Badge** (600, 12px): 알림 수·관리 화면 배지에만 쓰는 예외 크기(작은 원 안에 들어가야 해서). 개수는 감싼 단추의 `aria-label`로도 읽힌다.
- **키보드 표시** (`.mb-kbd`, 14px): 키캡 모양(채움 바탕, 4px 라운드). 메타 하한을 따른다.

### Size Tokens
글자 크기는 `frontend/tailwind.config.js`의 rem 토큰으로 쓴다. px 임의 값(`text-[15px]`)은 쓰지 않는다.

| 토큰 | rem | 16px 기준 | 쓰는 곳 |
|---|---|---|---|
| `text-body` / `text-title` | 0.9375 | 15px | 본문 / 버튼·탭·라벨 |
| `text-base` | 1 | 16px | 리스트 상세 설명(모바일), 입력칸 |
| `text-lead` | 1.0625 | 17px | Lead, 리스트 상세 설명(md 이상) |
| `text-section` | 1.25 | 20px | 홈 오른쪽 줄 목록 제목, 리스트 줄(`ListRow`) 제목 |
| `text-stat` | 1.375 | 22px | Stat, 리스트 상세 제목(모바일) |
| `text-headline-sm` | 1.5 | 24px | 섹션 제목 |
| `text-headline` | 1.75 | 28px | 머리의 평균 별점, 글 제목 |
| `text-display-sm` | 2 | 32px | 홈 질문(모바일) |
| `text-display-md` | 2.25 | 36px | 색 머리 제목(모바일) |
| `text-display` | 2.5 | 40px | 프로필 큰 숫자, 관리 콘솔 제목, 리스트 상세 제목(md 이상) |
| `text-display-lg` | 2.75 | 44px | 홈 질문(lg), 랜딩 제목 |
| `text-avg` | 4 | 64px | 큰 평균, 랜딩 히어로 제목(lg) |
| `text-display-xl` | 3.625 | 58px | 색 머리 제목, 랜딩 장 제목 |

### Named Rules
**The Plain Label Rule.** 라벨·탭·상태 글자는 보통의 한국어 문장 표기로 쓴다. 대문자 eyebrow, 넓은 자간, 제목 위의 장식 라벨을 쓰지 않는다. 음의 자간은 제목에만 쓴다.

**The Tabular Numbers Rule.** 개수·평점·날짜·시간 등 모든 숫자는 전역 설정의 tabular-nums로 정렬한다.

**The Formal Tone Rule.** 화면의 안내·오류·상태 문구는 합쇼체(`~습니다`/`~입니다`)로 통일한다. 리뷰·게시글처럼 사용자가 쓴 글은 예외다.

## Layout

바탕은 흰색, 콘텐츠는 가운데 정렬 컨테이너 1200px에 좌우 여백 40px(md 미만 20px, `px-5 md:px-10`)이다. 머리는 화면 폭 전체를 칠하고 안쪽만 같은 컨테이너를 쓴다.

- **곡·앨범 상세:** 색 머리(커버 lg 340px · md 260px · 모바일 `clamp(160px, 24svh, 220px)`. 390×844에서는 두 줄 제목까지 둥근 단추 이름이, 390×664에서는 한 줄 제목일 때 주 단추가 하단 탭에 가리지 않는 크기(2026-12-18) + 제목 블록과 동작) → 탭 줄 없이 바로 평가 및 리뷰(큰 평균 | 분포 | 내 별점 세 칸, md 미만은 타일 하나, 그 아래 '인기 리뷰' 소제목과 '모두 보기' → 리뷰 타일 3개) → 수록곡 + 정보 2열(`minmax(0,1fr) 340px`) → 이 곡이 담긴 리스트 선반. 오른쪽 액션 사이드바는 없다.
- **평가와 리뷰(2026-12-15):** 머리의 '평가 N개'와 평가자 줄의 인원은 별점만 남긴 평가까지 센 수다. '모두 보기'로 여는 '리뷰 N' 화면의 목록과 인기 리뷰는 글(제목 또는 본문)이 있는 리뷰만 센다(`writtenReviewCount`, `hasText=true`, 별점 필터와 함께 써도 유지). 평가자 줄은 이름만 그 회원 프로필로 잇고 리뷰 화면으로는 잇지 않는다(리뷰 화면과 세는 대상이 달라서). 별점만 남긴 사람은 리뷰 화면의 정렬 줄 아래 한 줄로 보이고(`RatingOnlyLine`, 별점을 고르면 그 별점만, 2026-12-23), 글 리뷰가 없으면 목록 자리에 바로 보인다(`RatingOnlyList`). 글 리뷰가 0개면 리뷰 화면의 빈 상태가 '리뷰 쓰기'로 내 평가 수정 창을 열어 감상을 더하게 한다. 내가 쓴 리뷰는 글이 있을 때만 정렬과 상관없이 목록 맨 앞에 두고, 따로 제목을 세우지 않고 작성자 이름 옆 검정 '내 리뷰' 알약(12px/600)으로 구분한다. 별점만 남긴 평가는 카드로 세우지 않고 '내 별점' 칸에서 보고 지운다(곡·앨범·아티스트 같음). 내 별점 칸 삭제 확인은 글이 있으면 '리뷰와 별점을 삭제하시겠습니까?', 별점만이면 '내 평가를 삭제하시겠습니까?'. 확인 문구와 단추는 제목 줄 자리(넓은 배치는 점수 줄까지, 아티스트 홈의 한 줄 배치는 별까지)에 겹쳐 흐려졌다 나타나 아래 내용이 밀리지 않는다(2026-12-18). 저장 알림은 글이 있으면 '리뷰를 등록했습니다' + 리뷰 보기, 별점만이면 '평가를 등록했습니다', 바로 별점은 'N점으로 평가했습니다' + 리뷰 쓰기(글이 있으면 리뷰 수정).
- **장르 표기:** 곡·앨범·아티스트 정보와 디깅 카드의 장르는 순위 필터와 같은 한글 묶음 이름(`utils/genreLabel.js`, 백엔드 `PreferredGenre`와 같은 표)으로 보이고, 묶음 밖 장르는 같은 파일의 한글 이름(블루스·레게·펑크 록 등, 표시 전용), 그 표에도 없는 것만 iTunes 이름 그대로 둔다(2026-12-15). 검색 결과·순위 열·리스트 장르 필터·추천 이유도 같은 이름을 쓴다.
- **홈:** 색 머리(질문 + 기록 시작 + 이번 주 디깅) → 추천 곡(또는 인기 곡) 선반 → 별점 타일(한 곡씩 별점 남기기) → 새로 나온 앨범 선반 → 타임라인 헤어라인 피드 | 오른쪽 줄 목록(`minmax(0,1fr) 340px`, 다가오는 내한 공연이 맨 위). 모바일 머리의 디깅은 높이 104px 카드로 낮춰 첫 화면 안에 인기 곡이 걸리게 한다(2026-12-18).
- **목록 화면:** 흰 머리(큰 제목 + 필터 칩·세그먼트) → 격자·선반·줄 목록.
- **리뷰 탐색:** 색 머리(리뷰 한 편을 크게) → 최신 리뷰 줄 목록 | 320px 리뷰 쓰기·추천 곡(또는 인기 곡)(lg 이상, xl부터 간격 72px).
- **읽기 화면(게시글·리뷰 본문):** 760px 단일 열.
- **간격:** 8 / 12 / 16 / 24 / 40 / 56px. 섹션 사이 56px(모바일 44px), 섹션 제목 아래 16px, 제목 위 공간이 아래보다 넓다. 타일 안쪽 22px, 타일 사이 14~16px.
- **선반:** 데스크톱은 격자(곡·앨범 6열, 리스트 3~4열), 모바일은 가로 넘김(`scroll-snap`, 첫 항목이 38~44% 폭이라 다음 항목이 비쳐 보임). 커버 선반 부품은 `Shelf`(md 3열·lg 6열, 모바일 42%). 가로 줄은 세로로 움직이지 않게 잠가 화면 스크롤을 가로채지 않는다.
- **커버 격자(`CoverGrid`):** 2열 → sm 3열 → md 4열 → lg 6열, 가로 16px(md 24px)·세로 32px. lg에서 커버 크기와 간격이 선반과 같다. 처음 불러올 때는 같은 격자의 `CoverGridSkeleton`.
- **헤어라인 줄(`ui/rowClass.js`):** 흰 바탕 줄 목록의 한 줄. 줄마다 위 선 하나(마지막 줄만 아래에도), hover는 좌우 8px 바깥까지 둥근(10px) 회색 채움이고 그 줄의 위아래 선은 감춘다. 올린 동안 줄 안쪽 단추의 채움은 한 단계 진해져 줄과 구분된다(`ROW_HOVER`). 줄 전체가 링크(`ROW_LINK`)다. 순위·아티스트 검색 결과·아티스트 인기 곡이 쓴다.
- **리뷰 상세:** 작은 색 머리(리뷰한 대상) → 흰 본문 720px 리뷰 글(본문에 적힌 첫 YouTube 영상은 글 아래 20px, 열 전체 폭, 14px 라운드) | 340px 같은 대상의 다른 리뷰·작성자의 최근 리뷰(회색 타일 하나씩). 리뷰 글이 주인공이라 머리 글자는 본문 리뷰 제목보다 작다.
- **그리드:** 기본 열은 `grid-cols-1`, 유동 열은 `minmax(0,1fr)`. 긴 곡명이 열을 넓혀 휴대폰에서 화면 밖으로 밀리지 않게 한다.
- **구간:** 768–1279px는 모바일 머리와 간이 플레이어, 데스크톱 메뉴와 3열 플레이어는 lg/xl부터(R8 결정).

## Elevation & Depth

입체감은 커버에 모은다. 면 구분은 흰 바탕과 회색 채움 타일의 차이로 한다.

- **커버:** 본문 `0 1px 2px rgba(0,0,0,.06), 0 14px 36px -10px rgba(0,0,0,.28)`. 색 머리 위 커버는 머리 색을 어둡게 한 같은 모양의 그림자. 흰 커버가 흰 바탕에 묻히지 않도록 모든 정사각형 커버에 바깥 1px 검정 6% 고리와 안쪽 1px 검정 8% 선을 둔다. 안쪽 선은 `outline`(`outline-offset: -1px`)으로 그린다(안쪽 `box-shadow`는 `img`의 그림 밑에 깔려 보이지 않음).
- **떠 있는 면:** 대화상자·메뉴·팝오버는 흰 면 + `0 12px 40px -12px rgba(0,0,0,.25)`, 대화상자 뒤는 `backdrop:bg-black/40`. 세그먼트 활성 면은 `0 1px 2px rgba(0,0,0,.08), 0 2px 8px -2px rgba(0,0,0,.08)`.
- **막대:** 상단 막대(머리를 지난 뒤)·데스크톱 플레이어·하단 탭이 없는 화면의 붙은 플레이어만 흰 95%(`rgba(255,255,255,.95)`) + `backdrop-filter: saturate(180%) blur(20px)` + 헤어라인이다. 흐림은 장식이 아니라 아래로 지나가는 내용이 막대 글자를 흐트러뜨리지 않게 하는 용도라 이 막대들(`.mb-glass`)과 떠 있는 하단 막대(`.mb-dock-glass`)에만 쓰고, 카드·머리·대화상자에는 쓰지 않는다.
  - 95%는 대비에서 나온 값이다. 가장 어두운 커버가 아래로 지나갈 때(검정 위 합성 `#f2f2f2`) 보조 글자 `#6e6e73`이 4.5:1, 검정 글자가 16.9:1이다. 82%면 보조 글자가 3.3:1로 떨어진다.
  - `backdrop-filter`를 못 쓰는 브라우저(`@supports not`)와 `prefers-reduced-transparency: reduce`에서는 불투명 흰색이다.
- **떠 있는 하단 막대(유리):** The Dock Glass Rule. 1024px 미만에서 떠 있는 하단 탭바와 그 위 미리듣기 막대만 투명한 유리(`.mb-dock-glass`)다(2026-12-18 사용자 결정. 흰 95%·그림자 없음·코발트 금지의 예외). 밝은 유리는 흰 70% + 뒤 배경의 어두운 쪽을 끌어올리는 흐림, 어두운 유리는 커버 색 45%를 섞은 어두운 면 76%. 어두운 색 면(색 머리·디깅 바탕)의 아래 끝이 탭바 가운데보다 아래에 있는 동안만 어두운 유리이고 240ms(디깅 450ms)로 바뀐다(판정은 `root: document`. 비우면 휴대폰 미리보기 도구의 iframe 안에서 여백이 무시돼 흰 본문에서 어두워짐). 고른 탭은 로고 코발트 계열(밝은 유리 `#1e40af`, 어두운 유리 `#93c5fd`)과 둥근 바탕, 나머지와 '평가'는 같은 보조 색. 글자는 어떤 커버 위에서도 4.5:1 이상(`indexCss.test.js`가 계산). 탭이 없는 화면의 붙은 막대와 데스크톱 막대는 `.mb-glass` 그대로.
  - 밝은 유리: `rgba(255,255,255,.7)` + `blur(22px) saturate(210%) contrast(45%) brightness(135%)`. 흰 56~68%만으로는 검은 커버 위 고른 탭이 2:1이라, 흐린 배경의 어두운 쪽을 먼저 들어 올린다. 로고 파랑 `#1d4ed8` 그대로면 흰 90%가 필요해 한 단계 진한 `#1e40af`. 캡슐 `rgba(17,17,17,.085)`, 보조 글자 `#404043`, 오류 `#a31515`.
  - 어두운 유리: 같은 순서의 흐림(`saturate(195%) contrast(100%) brightness(106%)`). 캡슐은 한 단계 가라앉은 면에 흰 16% 고리(차콜 커버에서는 면 색만으로 구분되지 않음). 글자·재생 단추는 흰색으로 뒤집고 오류는 `#ffc2bb`.
  - 바탕은 단색만. 그라데이션은 톤 전환이 한 번에 끊긴다. 1px 반사광 고리는 투명 테두리 자리(`::before`)라 높이 64·58px이 유지된다. 플레이어 그림자는 아래 탭바를 덮지 않게 짧다.
  - 겹침 감지는 `coverHeadStore.js`의 `useOverDock`(`IntersectionObserver`, 화면 아래에서 44px). 새로 색 면을 화면 아래까지 까는 화면은 이 훅을 함께 쓴다.
  - `backdrop-filter`를 못 쓰거나 투명도를 줄이면 흰색 / 커버 색을 섞은 어두운 단색이다.
- 카드·타일·버튼·칩에는 그림자를 쓰지 않는다.

### Named Rules
**The Cover Lifts Rule.** 화면에서 떠 보이는 것은 커버(와 잠깐 열리는 대화상자·메뉴)뿐이다. 타일이나 버튼을 그림자로 띄우지 않는다.

## Shapes

- 커버 10px(작은 목록 썸네일 6px), 타일 18px, 대화상자·메뉴 16px(리뷰 작성 창만 24px), 입력칸·검색칸 12px, 세그먼트 트랙 10px · 활성 8px, 툴팁 8px.
- 버튼·칩·둥근 아이콘 버튼·아바타는 완전한 원 또는 알약.
- 활성 탭 밑줄은 2px 검정, 줄 목록 선은 1px 헤어라인. 색 머리 안에는 탭을 두지 않는다.
- 커버 아트는 항상 정사각형이며, 이미지가 없거나 실패하면 채움 면 가운데 음표 아이콘. 공연 포스터만 3:4 틀이다.

## Motion

움직임은 곡선이 아니라 스프링이다. 값은 `frontend/src/index.css`의 `--mb-spring-*`(질량 1 스프링을 `linear()` 이징으로 옮긴 것)이고, 지원하지 않는 브라우저는 같은 이름의 cubic-bezier 근사로 내려앉는다. 새 의존성 없이 CSS 전환·키프레임과 작은 React 코드로 만든다.

| 토큰 | 원래 값 | 용도 |
|---|---|---|
| `settle` | 280/22 | 값에 내려앉기: 세그먼트 강조, 카드 높이 펼침, 버튼 폭, 킥 복귀 |
| `pop` | 520/16 | 아이콘 팝: 별 선택, 좋아요 하트, 복사 체크 |
| `fade` | 420/32 | 작은 이동·문구 교체: 숫자 드럼, 문구 롤 |
| `soft` | 260/24 | 큰 이동: 대화상자 |
| `lead` / `trail` | 620/36, 190/19 | 늘어나는 표시자의 앞 모서리 / 뒤 모서리: 탭 밑줄, 히스토그램 툴팁 |

시간은 두 단계로 읽는다. 스프링의 정착 시간(460~970ms)은 꼬리까지 센 값이고, 눈에는 앞쪽 35~45%에서 끝난 것으로 읽힌다. 그래서 피드백의 기준은 **체감 완료 250ms 이하, 꼬리는 스프링에 맡김**이다. 대화상자 닫힘처럼 사라지는 쪽은 짧은 exit 곡선(150ms)을 쓴다.

**공용 부품**
- `RollingNumber`: 자리별 드럼. 바뀐 자리만 구르고 올림이 생기면 윗자리가 40ms 늦는다. 첫 렌더는 정지.
- `SwapText`: 문구가 위(또는 아래)로 빠지고 새 문구가 들어오며 폭이 settle로 맞춰진다. 링크 복사 라벨과 등록 버튼 문구.
- `IconSwap`: 앞 아이콘이 줄며 돌아 빠지고 뒤 아이콘이 pop으로 들어온다. 링크 복사의 링크 → 체크.
- `SubmitButton`: idle → loading → done. 문구가 내려가며 스피너가 앞자리를 열고, 완료되면 체크가 그려지며 '등록됨'이 올라온다. 버튼은 44px 높이 알약, 검정 `#111111` Primary 그대로이고 원으로 줄어들지 않는다. 완료 표시를 500ms 보여 준 뒤 닫거나 이동한다.
- `ExpandableComment`: 여섯 줄 클램프를 더 보기로 풀 때 높이가 settle로 펼쳐진다. 접을 때는 글이 그대로인 채 높이만 줄고 끝나면 말줄임이 돌아온다. 도중에 다시 눌러도 현재 높이에서 이어진다.
- `kick()`(`frontend/src/utils/kick.js`): 한계를 넘었을 때 요소를 8px 옆으로 한 번 튕기고 settle로 돌아온다. 필수값 누락(평점 묶음·본문 입력창·제목)과 글자 수 한도에서 더 입력하려 할 때(카운터)에 쓴다. 좌우로 흔들지 않는다.
- `shake()`(같은 파일): 좌우로 -7 → 6 → -5 → 4 → -2px, 440ms ease-out. 예외로 커뮤니티 글쓰기·글 수정에서 제목 없이 보내려 할 때만 쓴다(사용자 요청. 본문만 빠졌으면 흔들지 않고 초점과 빨간 자리 문구만). 흔들면서 제목으로 초점, 안내 문구가 빨간 '제목을 입력해 주세요'로 바뀌고 `aria-invalid`. 움직임 줄이기면 흔들지 않는다. 같은 이유를 `aria-describedby`와 숨은 `role="alert"`로 낭독기에도 알린다.
- `Select`: 팝오버가 enter 150ms 불투명도 + fade(scale 0.95 → 1, 위로 4px)로 트리거 쪽 모서리에서 열리고, exit 100ms로 닫힌다(`.mb-select-pop`의 `data-state` 키프레임. 닫힘 키프레임이 끝날 때까지 Radix가 목록을 남겨 둔다). 위로 뒤집혀 열리면 아래에서 올라온다. 꺾쇠는 180° 돈다(`.mb-chevron-flip`). 가리킨 항목 뒤의 서피스 2 면 하나가 settle로 다음 항목까지 미끄러진다(`.mb-select-active`, 검색 팔레트 활성 행과 같은 방식).
- `SegmentedControl`: 흰 면 하나가 고른 칸으로 settle로 미끄러진다(`.mb-seg-indicator`, segment 탭과 같은 표시자). 커버 색 바탕(디깅 조건)에서는 `variant="ink"`로 선택 칩과 같은 강조 면 + 강조 글자를 쓰고 그림자가 없다. 스프링이 넘친 면은 트랙 모양으로 자른다.
- 목록 추가·삭제(2026-12-20 사용자 요청, `frontend/src/utils/listMotion.js`): 세로 목록은 방금 더한 줄만 250ms(`--mb-ease-enter`)에 높이가 열리며 나타나고(`useEnterRow`), 지운 줄은 250ms(`--mb-ease-standard`)에 흐려지며 접힌 뒤 목록에서 빠진다. 커버 격자는 뺀 칸이 150ms에 흐려지고 나머지가 250ms에 새 자리로 미끄러진다. 윗줄·아랫줄로 넘어가는 칸은 다른 칸을 가로지르지 않고 새 자리에서 나타난다. 리스트 편집기의 순서 바꾸기와 빼기도 같은 미끄러짐을 쓴다. 처음 그린 목록·더 보기·정렬 변경에는 쓰지 않는다.
- 글자 수 카운터: 남은 글자가 50자 이하일 때만 '남은 글자 N자'가 나타나고 숫자는 드럼으로 바뀐다.

**규칙**
- 사용자가 누르거나 올리거나 값을 바꿀 때만 움직인다. 자동 재생은 히스토그램 막대 하나다. 예외는 둘이다. 불러오는 동안만 도는 로딩 표시(시작 화면과 메뉴바 로고 파형)와, 사용자가 튼 미리듣기가 나오는 동안만 오르내리는 재생 중 막대(`NowPlayingBars`, 로고와 같은 파형)다. 모두 동작 줄이기 설정에서 멈춘다.
- 넘침은 위치·크기에만 준다. 색과 불투명도는 넘치지 않는다.
- 한 컨트롤 안에서 짧게 이어지는 것(별 다섯 개 채움, 자리별 숫자) 외에는 순차 등장을 쓰지 않는다.
- `prefers-reduced-motion: reduce`이면 이동·확대·회전·킥을 끄고 스피너는 불투명도 맥동으로 바꾸며 색·불투명도 교체와 상태 문구만 남긴다. 체크는 그려지지 않고 바로 보인다.


**개편으로 더해지는 움직임(2026-12-11)**
- 머리 색이 늦게 들어올 때 배경색 240ms, 상단 막대가 머리 색 ↔ 흰 반투명으로 바뀔 때 200ms, 디깅 카드를 넘길 때 바탕색 450ms. 모두 색이라 넘침 없는 `--mb-ease-enter` 곡선을 쓴다.
- 툴팁: 불투명도 + 2px 이동 150ms, 포인터는 400ms 뒤에 나타남.
- 올린 모양(hover)은 마우스 기기에서만 나온다. 터치 기기는 손을 뗀 뒤에도 hover가 남아 회색 줄이나 켜진 단추처럼 보이기 때문이다. Tailwind의 `hover:`·`group-hover:`는 `tailwind.config.js`의 `hoverOnlyWhenSupported`가 처리하고, CSS에 직접 쓴 `:hover`와 `[li:hover+&]` 같은 임의 변형에는 조건을 직접 붙인다(`src/indexCss.test.js`가 검사). 누르는 동안의 모양은 `:active`로 그대로 둔다. 올려야 보이는 단추(커버 위 재생·담기)도 같은 조건에서만 숨긴다. 터치인데 hover가 된다고 알리는 휴대폰이 있어, 조건이 다르면 숨은 채 다시 나타나지 않는다.
- 커버·선반 hover 2~3px 떠오름. 타일은 hover에 바탕을 바꾸지 않고, 카드 전체가 링크인 타일만 누르는 동안 한 단계 진해진다.
- 줄인 모션에서는 색 전환이 즉시 바뀌고 떠오름은 없다.

## Components

모두 `frontend/src/components/ui/`에 있고 `index.js`로 묶여 나온다.

### Buttons
알약 모양, 15px/600, 아이콘·글자 간격 8px, 누르면 `scale(.97)`.
- **Primary:** 검정 `#111111` 바탕, 흰 글자, 높이 44px, 좌우 22px. 영역마다 하나. hover는 `#000`. 최소 폭은 부품에 없고 아티스트 머리 버튼 줄만 md에서 132px.
- **Secondary:** 채움 `#f5f5f7` 바탕, 검정 글자. hover 진한 채움. '취소', '로그인', '미리듣기'(본문).
- **Danger:** Secondary와 같되 글자가 경고 레드.
- **Ghost:** 바탕 없는 뮤트 글자. hover 채움 + 검정. '수정', '삭제', '다시 시도'. 보통 `size="sm"`(보이는 높이 36px, 좌우 12px, 눌림 영역 44px).
- **머리 주(Head Primary):** 높이 48px, 좌우 24px. `--mb-head-btn` 바탕 + `--mb-head-btn-ink` 글자 — 밝은 머리는 검정, 어두운 머리는 흰 바탕 + 검정 글자. 커버 색을 쓰지 않는다.
- **머리 선(Head Line):** 높이 48px, 바탕 없음, `--mb-on-cover-line` 1.5px 안쪽 테두리 + `--mb-on-cover` 글자. hover `--mb-on-cover-hover`.
- **Loading / Disabled:** `loading`이면 회전 `LoaderCircle`과 함께 비활성이고 원래 색을 불투명도 50%로 흐린다(주 단추도 검정 유지). 꺼진 주 단추는 흐린 검정 대신 `surface-2` 채움 + `--mb-text-3` 글자, 나머지 종류는 불투명도 50%. 진행 표시를 단추 안에서 직접 그리는 `SubmitButton`은 `busy`로 회전 표시와 흐림 없이 저장 중·완료 동안 원래 검정을 유지한다. 모두 `not-allowed` 커서. 저장 단추는 바꾼 것이 없거나 필요한 칸이 비었으면 꺼 두고, 형식·일치 검사는 누른 뒤 문구로 알린다.
- `to`를 주면 `Link`로 렌더한다.

### Round Icon Button
`RoundButton`: 글자 없는 원형 단추(좋아요·리스트에 담기·나중에 듣기·더 보기·공유).
- 크기 44px(머리 안 48px), 아이콘 19px. 본문은 채움 바탕, 머리 안은 `--mb-on-cover-line` 테두리. 켜진 상태(나중에 듣기 등)는 검정 면 + 흰 아이콘(머리 안은 `--mb-head-btn`)이고, 올리면 본문·머리의 주 버튼과 같은 색으로 바뀐다. 올린 색은 마우스 기기에서만 그린다(터치 기기는 누른 뒤에도 hover가 남음. 반응 단추와 `PlayButton`도 같음). 채움 없는 `plain`(뮤트 아이콘, hover 진한 채움)과 색 머리 제목 옆 32·36px `coverPlain`(눌림 44px)도 있다.
- `label`이 필수 prop이고, 그 글을 `aria-label`과 `Tooltip`에 똑같이 쓴다. 켜짐 상태가 있는 단추(좋아요)는 `aria-pressed`를 함께 둔다. 숫자가 있으면 라벨에 넣는다('좋아요 12').
- 메뉴를 여는 단추('더 보기')는 `aria-haspopup="menu"`와 `aria-expanded`.

### Tooltip
글자 없는 단추의 이름을 보여 준다.
- 검정 `#111111` 면 + 흰 14px 글자, 반경 8px, 좌우 10px·상하 6px, 단추 아래 6px 가운데. 색 머리 안에서는 `--mb-head-btn` / `--mb-head-btn-ink`.
- 포인터를 올리고 400ms 뒤, 키보드 초점은 즉시 나타난다. 벗어나거나 `Esc`를 누르면 닫힌다. 단추가 연 메뉴가 떠 있는 동안에는 다시 올려도 띄우지 않는다(`muted`). 나타날 때 불투명도 + 2px 이동 150ms, 줄인 모션은 불투명도만.
- 툴팁 글은 `aria-label`과 같고 낭독기에 두 번 읽히지 않게 `aria-hidden`이다. 터치 기기에서는 보이지 않는다(이름은 `aria-label`이 전함). 곡·앨범·아티스트 머리의 둥근 단추는 768px 미만에서 원 아래 6px에 14px 짧은 이름(좋아요 · 리스트 · 나중에 · 디깅 · 더 보기)을 보인다(`RoundButton`의 `caption`). 짧은 이름은 `aria-label`에 들어 있는 말만 쓴다. 화면 아래 막대의 단추는 `side="top"`으로 위에, 화면 오른쪽 끝 단추는 `align="end"`로 단추 오른쪽 선에 맞춰 띄운다.

### Tiles / Containers
`Card`(타일): 채움 `#f5f5f7` 바탕, 18px 라운드, 기본 패딩 22px(모바일 18px), 테두리·그림자 없음. 모든 타일은 hover에도 `#f5f5f7` 그대로다(본인 리뷰 타일도 같음). 카드 전체가 링크인 타일(`.mb-card-hover`)은 누르는 동안만 진한 채움 쪽으로 한 단계. `padded={false}`로 줄 목록을 담을 때는 타일 대신 흰 바탕 + 헤어라인 줄을 쓴다. 상세 화면의 리뷰(`ReviewCard`)와 `EmptyState`·`ActionList`·`ListCard`가 같은 타일을 쓴다. `ReviewCard`의 배치는 아래 Review Card. 타일 안에 타일을 넣지 않는다.

피드 항목은 타일이 아니라 흰 바탕 + 1px `#e8e8ed` 헤어라인이다(`FeedList` + `FeedReview`. 홈 타임라인·프로필 리뷰 탭, 그리고 곡·앨범·아티스트 화면의 리뷰 목록 `ReviewRows`). 세로로 쌓이는 리뷰는 줄, 옆으로 나란히 놓는 리뷰(곡·앨범 첫 화면의 '인기 리뷰' 셋)만 타일이다(2026-12-18 사용자 결정). 목록 맨 위에 선 하나, 항목마다 아래에 선 하나이고 위아래 여백은 24px, 항목 전체의 hover 채움은 없다. 안에 상자를 두지 않고 작성자 줄 → 곡·앨범·아티스트 행(별점 포함) → 리뷰 제목 → 본문 → 반응이 모두 같은 왼쪽 선에서 시작하며, 묶음 사이 간격은 14px이다.
- 작성자 줄: 28px 아바타 · 이름(14px/600) · 작성 시각(7일 안은 '4일 전' 같은 상대 시각, 그 뒤는 날짜. 정확한 시각은 `title`. 상세 화면의 리뷰 카드와 커뮤니티 글도 같음), 오른쪽 끝 `···`(`OverflowMenu`). 모두 한 사람의 글인 프로필에서는 아바타와 이름을 빼고 날짜만(`showAuthor={false}`). 신고(남의 평가)와 수정·삭제(내 평가)는 이 메뉴에만 있고, 로그인 전에는 고를 것이 없어 단추를 그리지 않는다.
- 곡·앨범·아티스트 행: 왼쪽 커버 60px(md 72px, 10px 라운드, 윤곽선은 `CoverArt` 그대로. 아티스트는 원형 사진 + 안쪽 고리 검정 8%) | 가운데 이름(17px/700, 한 줄) + '아티스트 · 곡' / '아티스트 · 앨범' / '아티스트'(14px)와 별점(16px 별 다섯 개 + 숫자. 보조 줄 오른쪽, sm 미만은 한 줄에 들어가지 않아 그 아래) | 오른쪽 44px 원형 미리듣기. 곡 이름 옆이라도 별 하나 + 숫자로 줄이지 않는다(그 모양은 평균 점수). 행 전체가 대상 상세 링크이고 아티스트 이름과 미리듣기만 그 위층에서 따로 눌린다.
- 미리듣기(`PlayButton variant="round"`): `#f5f5f7` 채움 + 검정 ▶, hover `#e8e8ed`. 재생 중에는 검정 채움 + 흰 파형, 올리면 일시정지(마우스 기기만). 소리를 기다리는 동안 회전 원 + `aria-busy`, 들을 수 없으면 50%로 흐림. 들을 수 있는지는 iTunes에 물어야 알 수 있어 ID가 있는 대상에는 먼저 보이고, 없다고 확인되면 감춘다(마우스는 올릴 때, 터치는 화면에 잠시 머물 때 확인).
- 리뷰 제목(20px/800, 곡 이름보다 큼. 리뷰 상세 링크이고, 제목이 없으면 별점이 그 링크) → 본문(15px/1.6, 다섯 줄, 넘치면 '더 보기'로 그 자리에서 펼치고 '접기'로 접음. 접힌 동안만 문단 사이 빈 줄을 줄임). 글은 최대 65ch. 본문은 커버 옆이 아니라 전체 폭에 둔다. 본문의 주소는 링크(`LinkedText`)이고, 본문에 적힌 첫 YouTube 영상은 본문과 반응 사이에 둔다(`SongVideo`, 최대 390px, 12px 라운드, 위 12px). 홈 타임라인·프로필·곡·앨범·아티스트의 리뷰 목록이 모두 같다(2026-12-29 사용자 결정). 별점만 있으면 곡 행에서 바로 반응으로 이어진다.
- 한 사람의 하루 접기(`FoldTile`, 홈 타임라인의 팔로잉·전체와 `/reviews`의 조건 없는 최신순. 2026-12-30 사용자 결정): 한 사람이 같은 날 많이 남겨도 목록을 다 차지하지 않게 한다. 글과 별점은 따로 센다.
  - 글이 있는 리뷰는 최근 3편을 평소 모습으로 보이고, 넷째부터는 세 번째 글 바로 아래 타일 '지인 님의 다른 리뷰 **2편**'으로 접는다(`FoldedReviews`).
  - 별점만 준 평가는 3개부터 접는다. 가장 최근 하나는 평소 리뷰 줄로 보이고, 나머지는 바로 아래 타일 '지인 님이 평가한 다른 **42곡**'(앨범은 '앨범 N장', 아티스트는 '아티스트 N명', 섞이면 'N개')이다(`RatingGroup`). 펼친 목록에는 위에 보인 평가를 다시 넣지 않는다.
  - 타일: 헤어라인 목록 안에 두는 유일한 회색 타일이다. 접힌 것이 있다는 사실이 흰 줄 사이에서 바로 보이도록 The Tile Rule의 면(반경 18)을 쓴다. 머리는 겹친 커버 3장(32px, md 40px) + 한 줄 문구(14px, md 15px. 이름과 수량만 600. 좁으면 이름만 줄이고 무엇이 몇 개인지는 항상 남김) + 오른쪽 끝 '펼치기'/'접기' 글자와 화살표(sm 미만은 흰 원 32px 안의 화살표만). 머리 전체가 단추이고 높이 56px(md 64px)이다.
  - 펼침: 목록은 같은 타일 안에 이어지고, 머리는 상단 막대 아래에 붙어 누구의 묶음인지와 접기가 계속 보인다(세로 500px 이하는 붙지 않음). 맨 아래에는 '리뷰 더 보기'·'평가 더 보기'(남은 것이 있을 때만)와 '접기'를 둔다. 중간이나 맨 아래에서 접으면 타일의 처음으로 돌아가고 초점은 머리로 간다.
  - 펼친 글 리뷰는 그 화면의 줄(홈 `FeedReview`, `/reviews` `ReviewLine`)을 그대로 쓰되 작성자는 뺀다(10편씩).
  - 펼친 별점은 60px 줄(커버 44px | 이름 15px/600 + 아티스트 14px | 별 다섯 개 + 숫자 | 오른쪽 끝 36px 미리듣기)이 20개씩 나온다. sm 미만은 제목이 더 잘리지 않도록 미리듣기를 커버 위에 겹친다(`PlayButton variant="cover"`). 곡은 목록 순서대로 이어 듣고(주소는 묶어서 조회), 앨범은 첫 수록곡, 아티스트는 대표곡 하나다. 들을 수 없는 줄은 단추 자리만 비운다. 이름은 곡·앨범·아티스트, 별점은 리뷰 상세로 간다. 좋아요·댓글·메뉴는 그 화면에 맡긴다.
  - 접지 않는 곳: 프로필, `/reviews`에서 유형·장르·연도를 고르거나 다른 정렬로 볼 때(결과가 빠져 보이지 않게).
- 대상 화면의 목록(`showSubject={false}`): 곡·앨범·아티스트가 이미 화면에 있어 그 행을 빼고, 작성자 줄 아래에 별점(16px 별 + 숫자)을 둔다. 내 리뷰는 맨 앞이고 이름 옆에 검정 '내 리뷰' 알약. 불러오는 동안은 곡 행을 뺀 `FeedSkeleton`.
- 반응(`ReactionRow`, 커뮤니티 글과 공용): `Heart`·`MessageCircle` 20px(리뷰 탭의 한 줄 `ReviewLine`은 md 미만에서 작성자 줄에 함께 놓여 16px) + 숫자, 링크 복사(아이콘만, 누르면 2초 동안 체크). 모두 검정이고 누른 좋아요만 빨강(`--mb-like`)으로 채운다. 높이 32px 알약이고 올리면 옅은 면, 눌림 영역 44px. 안쪽 여백(10px)만큼 왼쪽으로 당겨 아이콘이 위 글과 같은 선에서 시작한다. 이름은 '좋아요 N'·'댓글 N개 보기'·'링크 복사'. 홈 오른쪽 목록의 댓글 수도 같은 둥근 말풍선이다.

`OverflowMenu`(항목은 `contentMenuItems`. 피드·리뷰 상세·리스트 상세·게시글 상세·댓글 공용): `···` 44px 단추로 여는 144px 떠 있는 흰 면(16px 라운드, 줄 44px, 아이콘 16px + 글자, 위험 동작은 빨강). 아래 자리가 모자라면 위로 열린다. 가로로 넘기는 줄처럼 넘친 부분이 잘리는 곳에서 위로 열면 잘릴 때는 아래로 연다. 화살표·Home·End로 옮기고 Esc·Tab·바깥 누름으로 닫히며, 카드 빈 곳을 눌러 닫을 때는 카드 링크로 이동하지 않는다.

`ActionSheet`(곡·앨범·아티스트 머리와 인기 곡 줄의 '동작 더 보기'): 768px 미만은 하단 시트, `anchor`(누른 단추)를 넘기면 768px부터 단추 8px 아래에 붙는 떠 있는 흰 면(`ActionPanel`, 최소 192px, 줄 44px, 아이콘 16px + 글자, 배경을 덮지 않음). 머리의 판은 단추 왼쪽 선, 목록 줄의 판은 오른쪽 선에 맞추고, 아래 자리가 모자라면 위로 열린다. Apple Music 배지는 1px 헤어라인 아래. 링크가 섞여 `menu` 역할 대신 비모달 대화상자이며 위아래 화살표와 Tab으로 옮기고 Esc·바깥 누름으로 닫힌다. 항목을 누르면 닫히므로 링크 복사 같은 결과는 모든 폭에서 토스트로 알린다.

`ListenLinks`(곡·앨범·아티스트의 정보 칸, 곡·앨범의 '동작 더 보기' 아래): Apple Music 공식 배지 아래 'Spotify에서 찾기 ↗'·'YouTube Music에서 찾기 ↗'(14px/600 잉크, 높이 44px, 간격 16px, 좁으면 줄바꿈, 새 창). 두 곳은 곡 번호를 알 수 없어 '아티스트 제목' 검색 결과로 가므로 '듣기'가 아니라 '찾기'이고, 로고는 쓰지 않는다. 스토어에서 내려가 배지가 없어도 검색 링크는 남는다.

`AddToListDialog`(리스트에 담기): 머리에 담을 대상의 56px 커버(아티스트는 원형 사진) · 제목 '리스트에 담기' · '곡 · 아티스트'. 리스트 줄은 80px, 좌우 20px · 간격 12px: 104×56 그림(`ListThumb`) | 제목(최대 두 줄) · 'N개' | '담기'/'담김'. 그림은 R2 배너, 배너가 없거나 못 불러오면 앞 커버 네 장을 16px씩 겹친 띠, 담긴 것이 없으면 음표 칸. 띠 네 장의 폭이 배너와 같아 제목이 같은 세로선에서 시작한다.

### Filter Chips
선택된 칩은 검정 바탕 + 흰 글자, 선택 안 된 칩은 채움 바탕 + 검정 글자(hover 진한 채움). 14px/600(Label), 높이 36px 알약, 좌우 14px, 누름 영역은 44px까지 넓힌다. 여럿 중 하나를 고르는 칩은 `role="radio"`, 여러 개를 켜는 칩은 `aria-pressed`.

### Inputs / Fields
- **Style:** 서피스 배경, 1px `input-border` 테두리, 12px 라운드, 좌우 14px, 높이 44px(텍스트 영역은 상하 8px), 15px, 자리표시자는 뮤트. 라벨은 위에 15px/600, 입력과 8px 간격. 모양은 `frontend/src/components/ui/fieldClass.js`의 `FIELD_CLASS` 하나에서 가져오고 높이·여백만 쓰는 곳에서 덧붙인다. 포커스는 떨어진 바깥 테두리 대신 테두리에 붙은 2px 잉크 선(1px 테두리 + 안쪽 1px 그림자)이라 칸 크기와 글자 위치가 움직이지 않고, `aria-invalid`면 빨간 테두리가 포커스 색보다 우선한다.
- **Soft(작성·편집 화면):** `SOFT_FIELD_CLASS`(같은 파일). 테두리 없는 `surface-2` 면, 12px 라운드, 좌우 14px, 포커스는 2px 잉크(`--mb-text`) 고리, `aria-invalid`면 빨간 고리(평소 1px, 포커스 2px, 포커스 색보다 우선). 고리는 그림자라 칸 크기가 바뀌지 않는다. 겉 상자가 고리를 맡는 곳(닉네임·댓글·피드 글 수정·곡 찾기 창)은 `SOFT_GROUP_FOCUS_CLASS`로, 안쪽 입력칸에 초점이 있을 때만 그린다. 고리만 따로 쓰는 곳(`SearchInput`)은 `SOFT_FOCUS_CLASS`를 쓴다. 라벨은 위에 14px/600 뮤트, 입력과 6px 간격. 리스트 만들기·편집, 계정 설정, 로그인·회원가입·계정 찾기·비밀번호 재설정·메일 인증 대기가 쓰고, 비밀번호 칸은 `PasswordInput soft`, 닉네임 칸(`UsernameField`)은 겉 칸이 같은 면과 고리를 맡는다. 관리 화면의 테두리 입력칸은 6단계에서 다시 본다.
- **Mobile size:** 768px 미만에서 입력 글자는 16px다(`FIELD_CLASS`와 리뷰 작성 창 본문의 `text-base md:text-body`). iOS Safari가 16px 미만 입력칸에 포커스하면 화면을 확대하고 되돌리지 않기 때문이다. 새 입력칸도 16px 아래로 내리지 않는다.
- **Search:** 검색칸(`SearchInput`)과 상단 내비 검색 트리거(높이 44px)는 테두리 없는 채움 `#f5f5f7` 면, 12px 라운드. 둘 다 왼쪽 돋보기 아이콘, `role="search"`. `SearchInput`의 포커스는 Soft 입력칸과 같은 붙은 2px 잉크 고리다. 두 입력은 3:1 테두리 규칙의 예외다. 돋보기 아이콘과 자리표시자로 식별하며, 새 입력칸은 이 예외를 따르지 않는다.
- **Focus:** 전역 `:focus-visible` 검정 `#111111` 2px 외곽선, 2px 간격. 어두운 색 머리 안에서는 `--mb-on-cover`(흰색) 외곽선. 탭·내비 항목처럼 가장자리에 붙은 요소는 오프셋 -2px. 커버를 덮는 재생 단추(`PlayButton variant="cover"`)는 흰 커버와 어두운 커버 모두에서 보이도록 안쪽 흰 선 2px + 바깥 검정 선 2px. 입력칸은 이 외곽선 대신 칸에 붙은 2px 선이나 고리를 쓴다(위 Style·Soft·Search). 마우스나 터치로 연 대화상자에서는 자동으로 옮겨 준 초점에 외곽선을 그리지 않는다(아래 Review Dialog).
- **Error:** 필드 아래 14px 경고 레드 문구(`ErrorNotice`, `role="alert"`). `alert()`는 쓰지 않는다. 가입·소셜 가입·닉네임 변경처럼 형식 안내가 있는 칸은 안내를 그대로 두고 오류를 그 아래(4px)에 따로 보이며, `aria-describedby`는 둘을 함께 가리킨다. 이때 오류는 규칙을 되풀이하지 않고 어긋난 점만 쓴다('비밀번호를 8자 이상 입력해 주세요.'). 칸을 떠날 때 나오는 오류는 마우스를 누르는 중이면 클릭이 끝난 뒤 보여 아래 단추가 밀리지 않게 한다(`useAfterPress`).

### Navigation
상단 고정 64px 막대(안쪽 좌우 20px, md 40px. 본문·푸터와 같아 로고와 제목의 왼쪽 선이 맞음. 세로 500px 이하는 고정하지 않음, 미리듣기 막대의 '자리' 참고). 머리가 있는 화면에서는 Cover Head 절의 색 전환을 따르고, 그 밖에는 흰 막대 + 하단 헤어라인. 왼쪽 `BrandLogo`(파형 + 글자 이미지, 높이 28px, sm 미만 24px), 검색 트리거(채움 면 44px, lg 196px · xl 248px, lg 미만은 44px 검색 아이콘 단추), '음악 ⌄'·'리뷰'·'리스트'·'커뮤니티'·'공연'(15px/600, 높이 44px, 간격 12px · xl 20px, 현재 페이지는 잉크(커뮤니티는 `/board/`, 공연은 `/setlists/` 아래에서도 켜짐), 나머지는 뮤트이고 hover에서 잉크), 오른쪽에 로그인 상태면 알림과 사용자 메뉴(1280px 이상 아바타+이름(104px에서 말줄임), 미만은 44px 아바타만 · 이름은 `aria-label`. 내 프로필·계정 설정·회원·로그아웃(모바일 시트와 같은 이름·경로), Esc·바깥 클릭으로 닫힘), 아니면 '로그인'(Secondary)·'회원가입'(Primary). 랜딩 머리에는 검색 트리거를 두지 않고 Ctrl K와 `/`로만 검색 창을 연다(2026-12-15 사용자 결정). 데스크톱 메뉴는 1024px(lg)부터이고, 그 아래는 모바일 머리(검색 아이콘 + 햄버거 시트)와 하단 탭(`MobileBottomNav`)이다. 시트는 하단 탭에 있는 음악 찾기·디깅을 빼고 새로 나온 앨범 · 순위 → 리뷰 · 리스트 · 커뮤니티 · 공연 · 회원 → 내 계정 순서다.
- **음악 메뉴(`MusicMenu`):** '음악'은 링크가 아니라 '음악 ⌄' 한 덩어리의 44px 높이 단추(`aria-expanded`·`aria-controls`)다. 글자와 꺾쇠 어디를 눌러도 패널을 여닫고 화면은 바뀌지 않는다. W3C APG 내비게이션 공개 패턴이라 `menu` 역할이 아니라 링크 목록이다.
  - 항목: 맨 위에 '음악 찾기'(`/songs`)와 그 바로 아래 '새로 나온 앨범'(`/new-releases`) 두 줄, 헤어라인, 그 아래 순위 묶음 셋('이번 주 인기' · '평점 순위' · '많이 평가된', 14px 뮤트 묶음 제목)마다 앨범 · 곡 · 아티스트 세 줄. 데스크톱 패널은 묶음 셋을 나란히, 모바일 시트는 위아래로 쌓는다. 순위 항목은 `/rankings`의 대상·정렬 조합이다.
  - 아이콘: 18px 선 아이콘. 음악 찾기는 나침반, 새로 나온 앨범은 달력(`CalendarDays`), 순위는 대상(앨범 디스크 · 곡 음표 · 아티스트 마이크)을 나타내 묶음마다 같은 모양을 쓴다. 뮤트 회색이고 hover에서 잉크, 현재 항목에서는 글자와 함께 잉크다. 아이콘마다 색을 주지 않는다(The Ink Rule).
  - 패널: 240px, 떠 있는 흰 면(`.mb-float`: 16px 라운드 + 옅은 고리 + 그림자), 안쪽 6px, 단추 아래 8px(이 여백도 패널 영역이라 마우스가 내려가는 동안 닫히지 않음). 아이콘 왼쪽 끝이 '음악' 글자 왼쪽 끝과 맞도록 패널을 18px 왼쪽으로 뺀다. 항목 44px·15px·좌우 12px·6px 라운드, hover 서피스 2. 지금 보는 순위(대상·정렬 일치)는 600 잉크 + `aria-current="page"`.
  - 열기·닫기: 마우스는 120ms 머물면 열리고 벗어난 뒤 200ms에 닫힌다. 단추를 누르면 열리고, 올려서 열린 상태에서 누르면 닫지 않고 붙잡아 둔다. Esc(단추로 포커스 복귀)·바깥 누름·포커스 이탈·화면 이동으로 닫힌다. 열린 단추에서 ↓는 첫 링크로 간다.
  - 모션: `Select` 팝오버와 같은 `.mb-menu-pop`(열림 fade 스프링 + scale 0.95, 닫힘 100ms exit), 꺾쇠 180°(`.mb-chevron-flip`).
  - 현재 메뉴 표시: `/songs`·`/rankings`·`/new-releases`에서, 그리고 패널이 열린 동안 '음악'이 잉크로 표시된다.
  - 모바일 시트: 누를 수 없는 '음악' 제목(`role="group"`의 이름) 아래에 '새로 나온 앨범'과 '순위'를 12px 들여 늘 펼쳐 둔다(음악 찾기·디깅은 하단 탭에 있어 뺌). 시트는 화면 높이를 넘으면 안에서 스크롤한다.
### Tabs
`Tabs`는 `role="tablist"`와 방향키·Home·End 이동을 지원한다.
- **underline:** 탭 행 하단 헤어라인에 겹치는 2px 검정 밑줄, 칸 상하 12px, 15px/600. 활성은 잉크 글자, 비활성은 뮤트, hover 잉크. 목록·프로필·아티스트 상세·검색 팔레트 탭.
  - **fill:** 탭 5개 이하일 때 줄 너비를 똑같이 나눠 가진다(SEED Tabs 기준). 칸 좌우 패딩 4px(sm 이상 8px), 글자는 줄바꿈하지 않는다. 칸은 글자 폭 아래로 줄지 않아, 좁은 화면·200% 확대처럼 줄이 모자라면 글자를 자르지 않고 줄을 가로로 넘긴다(스크롤바 숨김, 오른쪽 끝 흐림 힌트, 고른 탭이 보이도록 이동). 흐림은 밑줄을 뺀 마지막 탭의 끝이 줄 밖에 있을 때만 나온다. 검색 팔레트의 범위 탭 '전체 · 음악 · 회원 · 리스트'가 쓰고, 아티스트 탭은 768px 미만에서만 같은 방식이다.
  - **개수:** 탭 이름 뒤 한 칸 띄고 뮤트 500 숫자. 활성 탭에서도 숫자는 뮤트로 두어 잉크는 이름과 밑줄에만 쓴다. 상한을 넘으면 '10+'. 검색 중에는 숫자를 숨기되 자리를 남겨 탭 이름이 흔들리지 않게 한다. 검색 팔레트는 음악·회원·리스트 탭에 모두 같은 규칙을 쓴다.
- **검색 팔레트(`CommandPalette`):** 최근 검색이 없으면 추천 곡(또는 인기 곡) 4곡과 디깅 바로가기 한 줄로 시작한다(못 받으면 안내 문구). 검색어와 이름이 같은 아티스트가 있으면(대소문자·공백·기호 무시, 부분 일치 제외) '전체'와 '음악' 탭 맨 위에 한 줄로 올리고, 나머지는 아래 '다른 아티스트' 묶음에 둔다. 아티스트 검색에 없어도 찾은 곡의 아티스트 이름이 같으면 올린다('iu' → IU). 찾은 곡에도 없으면 서비스에 저장된 한글 표기·별명이 정확히 같은 아티스트를 올린다('아이유' → IU, `/api/artists/search`). 동명이인이거나 합작 명의에 붙은 이름이면 올리지 않는다. 이름이 같은 아티스트가 없고 검색어와 제목이 같은 곡·앨범이 있으면(앨범은 '- Single'·'- EP'를 떼고 비교) 같은 두 탭 맨 위 '가장 잘 맞는 결과'에 하나만 올리고 아래 묶음에서는 뺀다. 평가가 없는 곡·앨범은 iTunes 검색 맨 앞에 온 것만 후보다(서비스에 이미 있는 곡도 같음. 한글 제목의 커버곡이 '밤편지' 맨 위에 오지 않게). 평가가 많은 쪽, 같으면 곡이 먼저다. 보조 줄은 '곡 · 아티스트', '앨범 · 아티스트 · 연도'. 열면 초점이 입력칸에 바로 가므로 입력 행의 포커스 고리는 Tab으로 옮겨 다닐 때만 그린다.
- **segment:** 채움 `#f5f5f7` 트랙(10px 라운드, 패딩 4px) 안의 8px 라운드 칸. 활성은 흰 면 + 옅은 그림자 + 잉크이고, 흰 면 하나가 고른 칸으로 settle로 미끄러진다(`.mb-seg-indicator`). 칸 글자는 14px(Label)이고 활성은 잉크, 비활성은 뮤트이며 모두 600이라 바꿔도 칸 폭이 흔들리지 않는다. 정렬·글 분류 같은 묶음 선택(칸 높이 약 32px, 좌우 16px)과 음악 찾기의 검색 대상(`size="lg"`: 칸 높이 34px, 좌우 22px. `fill="mobile"`이면 768px 미만에서 트랙 폭을 칸이 나눠 채움)에 쓴다.

`SegmentedControl`은 segment와 모양이 같은 별도 부품이다. 화면을 바꾸지 않고 같은 목록을 다르게 볼 때 쓴다(순위 정렬).
- 의미: `role="radiogroup"` 안의 `role="radio"` 버튼으로 읽힌다.
- 키보드: 방향키로 옮기면 바로 선택되고, Tab 순서에는 고른 칸만 들어간다.
- 높이: 칸은 상하 6px·좌우 12px(약 32px)이고, 가상 요소로 눌림 영역을 44px까지 넓힌다.
- 모션: 활성 흰 면이 칸 사이를 미끄러진다(`.mb-seg-indicator`). 커버 색 바탕의 `variant="ink"`는 흰 면 대신 선택 칩과 같은 강조 면.
- 초점 테두리: 눌러서 고른 칸에는 그리지 않고(흰 면 + 옅은 그림자만) 키보드로 옮길 때만 그린다(`pointerFocusProps`). segment 탭도 같다. 누른 칸에 초점이 남은 채 아무 키나 치면 브라우저가 검정 테두리를 켜기 때문이다. ink는 선택 면 안쪽 4px에 강조 글자색으로 그린다.

### Stat Triplet (Signature)
`StatTriplet`: 세로 구분선(헤어라인)으로 나뉜 N칸 `dl`. 값 22px/700을 위에, 라벨 14px 뮤트를 아래에 두고(DOM은 `flex-col-reverse`) 접미사(예: '점')는 뮤트 400. 관리 콘솔에 쓴다(프로필 머리의 숫자는 눌리는 단추라 따로 그림). 값이 null·undefined면 컴포넌트가 '—'(em dash)를 그린다. 앱 셸(`App.jsx`)에는 본문으로 건너뛰기 링크가 있어 첫 포커스에 나타난다.

### Rating
- **RatingStars:** 16px(sm)·20px(md)·32px(lg, 별점만 남긴 평가의 상세) 별 다섯 개. 값은 0.5 단위로 반올림해 꽉 찬 별·반 별·빈 별로 그린다. 채움은 앰버, 빈 별은 헤어라인 면 + 필드 보더 외곽선(흰 바탕 3.5:1)이고, 반 별은 채운 별(외곽선 `star-edge` 유지)을 왼쪽 50%만 잘라 빈 별 위에 겹친다(`StarIcon`). `role="img"`, `aria-label="5점 만점에 3.5점"`. 점수 표기는 정수면 "4", 반이면 "4.5"(`frontend/src/utils/rating.js`), 평균은 소수 첫째 자리.
- **RatingInput:** 32px 별 다섯 개의 `radiogroup`. 별마다 왼쪽·오른쪽 반쪽이 각각 숨겨진 라디오(0.5~5.0, 10개, `aria-label="3.5점"`)이고, 화살표 한 번에 0.5씩 움직인다. 반쪽 하나의 눌리는 영역은 최소 24×44px(별 칸 너비 최소 48px). 마우스는 반쪽 hover 미리보기, 터치와 펜은 반쪽 탭이나 좌우로 밀어서 고르기(미는 동안 점수 말풍선, 떼면 확정). 포커스는 별 칸 외곽선(눌러서 연 대화상자에서는 키보드로 옮길 때부터). 빈 별은 투명 채움 + 뮤트 선(lg 미만 회색 타일 위의 내 별점은 헤어라인 채움 + 뮤트 선). 폭이 좁은 온보딩 카드는 `compact`를 쓴다. 라디오는 똑같이 10개지만 별 칸이 27~32px이라 반쪽이 손가락으로 누르기에 좁으므로, 마우스는 반쪽을 그대로 누르고 손가락과 펜은 톡 누르면 1점 단위(왼쪽 반쪽을 눌러도 별 하나), 밀면 0.5점 단위다(2026-12-23). 큰 별로 0.5점을 누르는 길은 커버를 눌러 여는 평가 창에 있다. `compact`도 별 칸 하나가 최소 24×44px이라 별 줄은 120px 이상이고, 온보딩 평가 그리드는 카드가 그보다 좁아지지 않도록 640px 미만에서 2열이다. 고르는 즉시 저장하는 곳(내 별점, 홈 빠른 평가, 온보딩 카드)에서는 `confirmKeys`로 키보드만 미리보기를 거친다: 화살표는 '4점 · 저장 전'만 바꾸고 Enter·Space 또는 초점이 나갈 때 한 번 저장, Esc는 취소. 저장 중에도 `disabled` 대신 `busy`로 초점을 남기고, 실패하면 이전 별점으로 돌아간다(2026-12-15).
- **RatingHistogram:** 높이 96px에 10개 세로 막대(0.5점~5.0점, API `distribution` 10칸 배열). 앰버, 표가 없는 칸은 3px 회색 바닥선. 값이 있으면 '가장 많은 칸과 5명 중 큰 값' 대비 비율(최소 6%)이라 한 명뿐인 분포가 꽉 찬 막대로 보이지 않는다(2026-12-18). `compact`는 막대 영역 48px(최소 6px)에 아래 안내 문장이 없는 낮은 분포로, 아티스트 정보 카드, lg 미만 리뷰 화면 위쪽 카드(`RatingDistributionCard`), md 미만 곡·앨범 첫 화면 타일이 쓴다. 위 28px는 툴팁 자리이고, 바로 위에 글자가 없는 첫 화면 타일만 `flushTop`으로 줄인다. 누를 수 있는 막대에 마우스를 올리면 나머지 누를 수 있는 막대를 50%로 흐린다(별점을 고른 동안은 35%로 흐린 상태 그대로). 아래에 '0.5★ … 5★' 축, 막대 툴팁은 "3.5점 · n명", 전체를 하나의 요약 문구(10칸)로 읽어 준다. 막대 등장은 `.mb-bar`(아래에서 자라는 scaleY, 300ms)이고 `prefers-reduced-motion`이면 끈다. 사이트에서 저절로 재생되는 유일한 모션이다. 누르는 폭은 막대 사이 간격까지 포함해 빈틈이 없다. 누를 수 있는 막대는 터치도 첫 탭에 바로 고르고, 누를 수 없는 막대는 첫 탭에 툴팁을 보인다. 안내 문장은 '막대를 눌러 해당 별점만 볼 수 있습니다.', 고른 동안은 'N점 필터 적용 중'이다. 평가가 있는 막대는 글 리뷰가 없어도 누를 수 있다(2026-12-23).

### Cover Art / Cover Card
`CoverArt`는 정사각형, 10px 라운드(작은 목록 썸네일 6px), 그림자는 Elevation & Depth의 커버 그림자, `loading="lazy"`, 로드 실패 시 플레이스홀더로 대체. 첫 화면의 가장 큰 이미지인 `CoverHead` 커버만 `priority`(`loading="eager"` + `fetchpriority="high"`)로 먼저 받는다. `CoverCard`는 커버 + 제목(600, 2줄 말줄임) + 아티스트(14px 뮤트) + 통계 줄(앰버 별 · 평균 · '리뷰 N' 또는 '리뷰 없음')을 세로로 쌓은 링크 카드로, 카드 면 없이 바탕 위에 놓인다. 제목 줄 수가 달라도 한 줄의 통계·정보 줄은 같은 높이(카드 맨 아래)에 온다(2026-12-18). `play`를 넘기면 커버 오른쪽 아래에 `CoverPlay` 미리듣기 단추를 둔다(온보딩 카드와 같은 단추. 제목 링크 밖이라 눌러도 곡 화면으로 가지 않음).

### List Card / List Row
- **ListCard:** 회색 채움 타일(12px 패딩, 18px 라운드, hover에도 그대로, 누르는 동안만 한 단계 진한 채움). 위에 커버 네 칸을 4px 간격 한 줄로 놓고(겹치지 않음, 80px 안팎이라 썸네일과 같은 6px 라운드와 작은 그림자, 비는 칸은 같은 모서리의 진한 채움 정사각형), 아래에 제목(600, 2줄 말줄임)과 14px 뮤트 메타 한 줄('작성자 · 항목 12개 · 순위 리스트 · 좋아요 3', `ListRow`와 같은 말과 순서, 천 단위 쉼표)을 둔다. 항목이 없으면 메타는 '항목 없음 · 나만 볼 수 있음'. 카드 전체가 링크이고 커버는 `aria-hidden`이다. 곡·앨범 상세의 "담긴 리스트"는 sm 2열, lg부터 3열 그리드다. 프로필의 리스트 탭은 카드 대신 리스트 탐색과 같은 줄(`ListRow`)이다.
- **ListRow:** 리스트 한 줄. 리스트 탐색과 리스트 상세 맨 아래 '다른 리스트'가 같이 쓴다. 다른 리스트에서는 작성자가 섹션 제목에 있어 줄에서 뺀다. 내 비공개 리스트는 '비공개'를 붙인다.
- **CoverFan:** 리스트 앞 커버를 겹쳐 펼친 줄. 첫 장이 맨 위에 쌓인다.
  - 크기: 휴대폰은 다섯 칸 격자, md부터 72px·간격 20px·4장(최대 132px). 칸은 md부터 네 장이 다 찬 132px로 고정해, 커버 수와 상관없이 제목이 같은 세로선에서 시작한다.
  - 줄에 올리면 장마다 2px씩 settle 스프링으로 벌어진다(4px이면 넷째 장이 옆 제목에 붙음). 마우스 기기만, 동작 줄이기면 정지. Kibo UI 아바타 스택의 hover 펼침을 커버에 옮긴 것이다.
  - 모서리 6px, 윤곽선은 `CoverArt`와 같은 바깥 6%·안쪽 8%, 그 밖에 겹친 경계로 2px 바탕색 고리(`--fan-gap`, 줄에 마우스를 올리면 줄 채움색).
- **리스트 항목 막대(`ListToolbar`):** 다른 목록과 같은 `FilterBar` 한 줄(정렬 · 종류 · 장르 · 발매 연도 알약)과 오른쪽 격자/목록 전환(44px 아이콘, `aria-pressed`, 켜지면 잉크). 항목 수와 상관없이 늘 보이고, 좁으면 알약만 가로로 넘기고 보기 전환은 오른쪽에 고정된다.
  - 정렬: 리스트 순서·역순·평점 높은/낮은 순·제목순·발매 최신/오래된 순·최근/먼저 담은 순. 값이 없는 항목은 어느 방향이든 맨 뒤다.
  - 장르·연도: 이 리스트에 있는 값만 고를 수 있다. 발매 연도는 순위·리뷰와 같이 연대로만 고른다.
  - 상태 보존: 고른 값과 보기·페이지는 주소(`?sort=&type=&genre=&year=&view=&page=`)에 남고, 기본값은 주소에서 빠진다. 필터가 걸리면 조건 줄 끝에 '필터 초기화', 줄 아래에 'N개 중 M개'를 보인다.
- **InlineSelect:** '정렬 **리스트 순서** ▾'처럼 라벨(14px 뮤트) + 고른 값(600 잉크) + 꺾쇠가 한 줄인 44px 선택 상자다. 관리자 화면에만 남아 있다.
  - 폭은 고른 값 글자만큼이고, 그 위에 투명한 네이티브 select를 겹친다. 모바일에서는 기기 기본 목록이 열리고, select는 768px 미만에서 16px다.
  - 접근 이름은 라벨이고, 포커스 고리는 label에 그린다.
- **목록 화면 틀(`BrowseLayout`):** 새 앨범·순위·리스트·회원·평가 기록이 쓴다. 흰 머리(`PageHead`: 24px/700 제목 · 설명 14px 뮤트 · 오른쪽 주 동작 · 12px 아래 조건 줄. 위 20px, md 24px · 아래 16px) → 목록. 첫 화면에 목록이 바로 올라오도록 제목을 키우지 않는다(2026-12-16, 이전 40px). 여백은 좌우 20px(md 40px). 커버 격자와 줄 목록(순위·리스트·회원·평가 기록)은 1200px를 다 쓴다. 줄 목록은 넓은 화면에서 이름과 오른쪽 값 사이를 빈칸으로 두지 않고 열로 채우며, 열 폭을 고정해 줄마다 세로선을 맞춘다. 줄 모양은 `ROW_LINE`(흰 바탕 + 헤어라인, 마우스를 올리면 10px 라운드 회색 채움. 그동안 줄 안의 회색 단추는 한 단계 진해짐)이고, 줄 전체가 눌리지 않으면 채움 없는 `ROW_RULE`이다. 조건은 오른쪽 칸에 두지 않는다. 커뮤니티는 같은 `PageHead`에 자기 격자를 쓰고 오른쪽 340px(lg 이상, 상단 고정)에 곁들이 내용이 있다. 리뷰 탐색도 이 틀 대신 자기 격자를 쓴다. 읽는 순서는 제목 → 조건 → 목록.
- **조건 줄(`FilterBar`):** 8px 간격 한 줄. 맨 앞은 정렬이나 대상이다. 2~3가지면 `SegmentedControl`(화면마다 하나만), 그보다 많거나 이미 세그먼트가 있으면 정렬 알약. 그 뒤로 조건 알약, 조건이 걸렸을 때만 '필터 초기화'(누르면 초점은 줄의 첫 단추로). sm 미만은 줄바꿈하지 않고 화면 끝까지 가로로 넘긴다.
  - 알약(`Select variant="sort|value|filter"`): 필터 칩과 같은 36px(눌림 44px). `sort`는 정렬 아이콘 + 값, `value`는 늘 값이 있는 조건(새 앨범의 종류)이고 둘 다 회색 채움. `filter`는 걸기 전엔 이름만('장르 ⌄') 회색, 걸면 값만('K-Pop ⌄') 검정 면 + 흰 글자. 접근 이름은 늘 '장르 전체'·'장르 K-Pop'처럼 온전하다. 눌러서 연 목록의 항목에는 초점 테두리를 그리지 않고 키보드로 옮길 때만 그린다.
- **Select:** `InlineSelect`와 같은 '지역 **전체** ▾' 트리거지만, 목록을 직접 그리는 선택 상자다(공연 지역).
  - 기능: Radix Select가 맡는다. 키보드 이동, 글자 입력으로 항목 찾기, Esc·바깥 클릭으로 닫기, 닫힌 뒤 트리거로 포커스 복귀를 처리한다. Radix는 빈 문자열 값을 받지 않아 '전체'는 `__all__`로 주고받는다.
  - 팝오버: 트리거 아래 8px, 왼쪽 정렬, 화면 가장자리에서 8px 띄운다. 떠 있는 흰 면(`.mb-float`, 16px 라운드 + 그림자)이다. 폭은 트리거 폭과 176px 중 큰 값이다. 높이는 최대 480px(화면에 남은 높이가 더 작으면 그만큼)이고, 넘치면 목록 안에서 스크롤한다.
  - 항목: 44px, 15px이다. 고른 항목은 600 잉크 + 오른쪽 체크로 표시한다. 가리킨 항목 뒤에 서피스 2 면이 깔린다.
  - 모바일에서도 기기 기본 목록 대신 같은 팝오버를 쓴다.
- **Pagination:** SEED Design 기준을 따른다.
  - `<nav>`에 화살표를 포함한 9칸(480px 미만 7칸)을 고정한다. 처음·끝 페이지에서는 화살표 자리를 빈칸으로 남겨 버튼이 흔들리지 않는다.
  - 넘치는 번호는 … 로 줄인다(예: '1 2 3 4 5 … 14').
  - 44px 칸(sm 미만 폭 40px, 8px 라운드)에 현재 페이지는 검정 면 + 흰 글자 + `aria-current="page"`, 목록 아래 가운데에 둔다.
- **리스트 항목 격자(`ItemGrid`):** 3/4/5열이다.
  - 커버(300px 이미지) 아래 제목(14px/600, 1줄 말줄임)과 아티스트(14px 뮤트)를 왼쪽 정렬한다.
  - 번호는 순위 리스트에만, 리스트 순서로 볼 때만 커버 왼쪽 위에 반투명 검정 배지(어두운 커버에서 묻히지 않게 흰 20% 1px 테두리)로 단다. 순위가 아닌 리스트의 커버에는 번호가 없다.
  - 메모는 아티스트 아래에 세 줄까지(14px). 전문은 목록 보기.
- **리스트 항목 목록(`ItemRows`):** 서피스 카드 하나 안의 `ol`이다.
  - 행 구성: (번호 18px/700 뮤트, 32px 칸) · 64px 커버 · 제목(링크가 행 전체로 확장) · '종류 · 아티스트 · 연도' · 메모(15px 본문색), 오른쪽에 평가가 있으면 앰버 별 + 평균. 호버는 `surface-2`다.
  - 메모는 링크 위에 얹어 글자를 선택할 수 있다.
  - 기본 보기: 순위 리스트든 아니든 격자다. 목록은 오른쪽 위 단추로 바꿔 볼 때만 쓴다.
- **편집기 행:** 번호 · 48px 커버 · 제목 · 위·아래·빼기 44px 아이콘 버튼 · 메모 텍스트 영역(300자, 2행). 좁은 화면에서는 버튼이 둘째 줄 오른쪽으로 내려간다. 순서는 버튼으로만 바꾸고(드래그 없음) 이동 뒤에도 초점이 같은 항목의 같은 버튼에 남으며, 상태 문구가 새 위치를 읽어 준다. 저장 막대는 화면 아래에 붙는다(`sticky`, 위쪽 헤어라인).

### Concert (공연)
`frontend/src/components/concert/`에 있다. 데이터는 KOPIS(일정·포스터)와 setlist.fm(세트리스트)이고, 둘 다 출처 표기가 이용 조건이다.
- **ConcertPoster:** 3:4 서피스 2 틀, 10px 라운드(줄 목록의 56px 썸네일은 `small`로 6px), 그림자 없음. 흰 포스터가 바탕에 묻히지 않도록 그림 위에 1px 안쪽 윤곽선(검정 8%)을 겹친다. 포스터는 기획사 저작물이라 KOPIS 주소 그대로 `object-contain`(자르기·필터 없음). 다 받은 뒤에만 200ms 불투명도로 드러나고(`.mb-poster-img`), 캐시에서 바로 뜬 이미지는 처음부터 보인다. 없거나 실패하면 가운데 `Ticket` 아이콘.
- **ConcertCard:** 카드 면 없이 바탕 위에 놓인다. 포스터(올리면 2px 위, `.mb-cover-lift`) → 제목(600, 2줄) → 기간 '12.3 (목) ~ 12.18 (금)'(14px 뮤트, 올해면 연도 생략, 요일 앞은 줄바꿈 없는 공백)과 뒤에 '· 내한'·'· 페스티벌'. 제목에 이미 그 말이 있으면 붙이지 않는다(`concertLabels`) → '지역 · 공연장'(최대 두 줄, 공연장이 다음 줄로 내려가면 가운뎃점을 숨김) → '출연' + 연결된 아티스트 링크(600, 24px 줄 높이, 최대 두 줄). 제목 링크가 카드 전체를 덮고 아티스트 링크만 위층에서 따로 눌린다.
- **ConcertBadge:** 12px/600, 4px 라운드. 기본은 코발트 워시, '공연 중'만 코발트 면 + 흰 글자. 상태를 다른 색으로 칠하지 않는다.
- **공연 조건(`ConcertFilters`):** 검색칸(휴대폰 전체 폭, sm부터 240px) · 상태 `SegmentedControl`(다가오는 공연/공연 중/지난 공연) · `FilterBar`의 알약 세 개('내한 공연' 토글, '기간 ▾', '지역 ▾'). lg부터 한 줄, sm~lg는 알약이 다음 줄, 휴대폰은 검색 → 상태 → 가로로 넘기는 알약. '내한 공연'은 목록 없이 켜고 끄는 조건이라 `chipClass` + `aria-pressed`(SEED 토글 칩). 조건이 걸리고 결과가 있을 때만 알약 끝에 '필터 초기화'.
- **출연 아티스트(공연 상세):** 제목 아래 '이름 ›' 글자 링크(700, 15→17px, `.mb-more`). 곡 상세의 아티스트 링크와 같은 문법이고 칩은 쓰지 않는다.
- **ConcertMeta:** 위아래 헤어라인 `dl`. 라벨 열(88→128px, 뮤트) + 왼쪽 정렬 본문(본문 색, 60ch, `whitespace-pre-line`). KOPIS 안내 원문이 길고 줄바꿈이 섞여 InfoGrid의 오른쪽 정렬 대신 쓴다. 머리에 이미 있는 기간·공연장은 넣지 않고, 있는 값만 보인다.
- **TicketLinks:** 헤어라인 줄, 64px 이상에 예매처 이름(600) + 도메인(14px 뮤트) + 오른쪽 36px 검정 알약 '예매 ↗'. 줄 전체가 링크다. 예매처가 여럿이어도 줄마다 같은 알약을 둔다(공연에서 하는 주 행동이고 예매처 사이에 우열이 없음). 아래에 '공연 정보는 바뀔 수 있으니 예매처에서 다시 확인하세요.'
- **바깥 링크 화살표(`.mb-ext`):** 예매처·네이버 지도·출처 링크의 `ArrowUpRight`는 올리거나 포커스하면 오른쪽 위로 2px. 동작 줄이기면 정지.
- **SourceCredit:** `KopisCredit`은 KOPIS 예시 문구 그대로 14px 뮤트 링크(목록·상세 아래, 푸터는 문장). `SetlistFmCredit`은 응답 `url`로 `rel="noopener"`만(nofollow 없음). 세트리스트가 보이는 화면마다 하나(아티스트 공연 탭·공연 상세는 아티스트 페이지, 세트리스트 상세는 그 세트리스트).
- **ConcertRow:** 좁은 자리(아티스트 홈 탭 미리보기)의 한 줄 카드. 서피스 목록 묶음 안에서 56px 3:4 포스터 · 제목(600, 2줄, '공연 중'이면 앞에 코발트 면 배지) · 기간 · '지역 · 공연장' · `ChevronRight`. 행 전체가 링크다.
- **SetlistRow:** 64px 이상 세트리스트 헤어라인 줄. 날짜(600, 공연 상세에서는 앞에 '아티스트 · ')와 '공연장, 도시, 국가 · 투어'(14px 뮤트 1줄) | 'N곡' | `ChevronRight`(올리면 2px). 줄 전체가 세트리스트 상세 링크다. 안쪽 이동은 '›', 바깥 이동(예매·지도·출처)만 '↗'.
- **세트리스트 곡 행:** 56px 이상 헤어라인 줄. 번호(뮤트, 28px 칸, 세트를 넘어 이어짐) · 곡명(600, 녹음 재생은 뮤트) + '녹음'·'원곡: …'·'with …' 배지 · 원문 메모(14px 뮤트) · 평가가 있으면 '★ 4.6'(14px/600) · 오른쪽 끝 36px 미리듣기 단추. 곡은 저장된 곡 → 아티스트의 iTunes 곡 목록 순서로 제목을 맞춰 찾고, 미리듣기는 세트리스트 순서로 이어진다. 못 찾은 곡은 돋보기로 `/songs?q=아티스트 곡명`. 녹음 재생에는 번호가 없고, 녹음·커버곡은 찾지 않는다. 곡명·메모·세트 이름은 setlist.fm 원문 그대로다.
- **결과 전환:** 조건을 바꾸면 이전 결과가 자리를 지킨 채 50%로 흐려지고(`.mb-results[aria-busy]`), 새 결과가 4px 아래에서 fade 스프링으로 올라온다(`.mb-rise`, 이동과 불투명도는 따로라 불투명도는 넘치지 않음). 첫 표시는 불투명도만(`.mb-fade-in`). 스켈레톤은 첫 로딩에만.

### Review Card
`ReviewCard`: 곡·앨범 첫 화면의 '인기 리뷰' 타일. 옆으로 나란히 놓거나 넘기는 자리에만 쓰고 세로 목록은 `ReviewRows`다(모바일 16px, sm 20px 패딩). 위에서부터 별점 줄(16px 별 + 숫자 | 작성 시각 · `···`) → 리뷰 제목(17px/700) → 본문(15px/1.65, 여섯 줄 + '더 보기/접기'. 주소는 링크, 영상은 두지 않음) → 헤어라인 아래 작성자 줄(24px 아바타 · 이름 14px/600 · 내 리뷰면 검정 '내 리뷰' 알약 | 좋아요·댓글 아이콘 + 숫자). 본문 칸이 남는 높이를 채워, 나란히 놓인 카드의 길이가 달라도 작성자 줄은 늘 바닥에 맞는다. 대상은 화면 머리에 있어 카드에 다시 적지 않는다. 자리가 모자라면 이름만 말줄임한다. 제목이 리뷰 상세 링크이고, 제목이 없으면 별점이 그 링크다. `···`의 이름은 목록·본문의 '더 보기'와 겹치지 않게 '리뷰 메뉴'이고, 신고(남의 리뷰)와 수정·삭제(내 리뷰)가 들어 있다. 삭제는 카드 맨 아래 인라인 확인을 거치고 오류도 그 자리의 `ErrorNotice`다. 별점 옆 숫자는 반 별을 확인하게 하는 것이라 `aria-hidden`이고, 읽는 문구는 별의 `aria-label` 하나다.

### Review Dialog
네이티브 `<dialog>`(`DialogShell`, `showModal`), 폭 min(800px, 100%-32px), 24px 라운드(다른 대화상자는 16px), 테두리 없는 흰 면 + 그림자, 뒤는 검정 40%. 2026-12-18에 커버 색 패널 | 글쓰기 면 두 칸으로 개편했다(사용자 결정). 어디서 열든 평가하는 대상(`target`)을 넘긴다.
- **커버 패널:** 768px부터 왼쪽 292px 칸 안에 바깥 여백 14px를 둔 20px 라운드 색 면. 188px 커버(아티스트는 원, `.mb-cover-lift-head` 그림자) → 제목(20px/700, 두 줄까지) → '아티스트 · 곡 · 연도' → `--mb-on-cover-line` 선 → 별 → 점수('★ 4.5 / 5', 24px/700. 앞의 별은 20px, 768px 미만은 16px). 별·초점선·구분선은 `coverScopeStyle`로 면의 글자색을 따른다(앰버 별은 커버 색 위에서 3:1에 못 미치는 일이 잦음). 색은 `stageToneOf`: 0.45보다 어두운 색만 같은 색조로 올리고 무채색은 폴백 색 그대로 둔다. 위키미디어 사진은 색을 읽을 수 없어 연회색이다.
- **점수:** 고르기 전에는 '별을 눌러 평가하세요'(768px 미만은 생략), 올리거나 미는 동안에는 미리보기 값. 별점 없이 제출하면 같은 자리에 흰 알약 + 경고 레드 문구가 나타나고 별이 흔들리며 첫 별로 초점이 간다. 미리보기 동안 오류는 눈에만 감춘다.
- **글쓰기 면:** `surface-2` 18px 라운드 면 하나에 제목(17px/600, 높이 52px) · 1px 선 · 본문(15px, 모바일 16px)을 담는다. 마우스나 터치로 누르면 테두리 없이 커서만 보이고, 키보드로 옮기면 초점이 간 칸에만 안쪽 2px 외곽선을 그린다(`data-pointer-focus`. 2026-12-18 사용자 요청으로 면 전체를 두르던 고리를 걷어 냄). 라벨은 낭독기에만 두므로 안내 문구 끝에 '(선택)'을 붙인다. 제목은 피드와 리뷰 머리에 크게 실리므로 안내 문구를 '제목 또는 한 줄 평 (선택)'으로 두고 40자까지 받으며(서버 검증도 같음), 10자 이하로 남으면 칸 오른쪽에 'N자 남음'이 나타난다(2026-12-18). 본문의 남은 글자 수는 면 안 오른쪽 아래, 300자부터 보인다. 본문은 글이 길어지면 창을 키우다가(최대 26rem과 화면 높이의 절반 중 작은 값) 안에서 스크롤한다.
- **아래 줄:** 왼쪽 들은 날 칩(`chipClass`, 36px)과 오른쪽 44px 제출 단추. 처음에는 꺼져 있어 '+ 들은 날 추가'로 보이고(2026-12-21 사용자 결정: 예전에 들은 곡을 평가해도 오늘 들은 것으로 남지 않게), 누르면 오늘 날짜로 켜진다. '오늘 들음 ⌄'·'어제 들음'·'12월 3일 들음'·'2025.03.01 들음'(올해가 아닐 때)은 달력을 열고, 달력 아래 '들은 날 기록 안 함'을 누르면 '+ 들은 날 추가' 칩으로 바뀐다. 달력의 연도·월은 브라우저 기본 목록 대신 공용 `Select`(`variant="value" compact`, 최근 연도부터, 높이 272px까지)이고 둘 중 하나만 열린다. 연도를 연 채 월을 누르면 바로 월로 넘어간다. 들은 기록 창의 달력도 같다. 끄고 켤 때 초점은 새로 나온 칩으로 간다. 들은 기록 창(`ListenDialog`)은 날짜 칸 하나다. '다시 들음'은 2026-12-18에 리뷰 창·들은 기록 창·들은 기록 목록에서 모두 뺐다(서버 칸은 남아 있음). 저장 실패와 날짜 오류는 이 줄 바로 위에 둔다.
- **768px 미만:** 전체 화면 한 열. 위는 화면 폭 전체의 색 머리(뒤로 · 제목 · 닫기 → 64px 그림과 제목 → 별과 점수), 글쓰기 면이 남는 높이를 채우고, 아래 줄은 위 헤어라인과 함께 고정. 480px 미만은 들은 날 칩과 제출 단추(전체 폭)를 두 줄로 나눈다. 세로 500px 이하에서 폭이 768px 이상이면 두 칸을 유지하되 그림을 64px로 줄인다.
- **동작:** 처리 중에는 배경 클릭·Esc로 닫히지 않는다. 연 뒤 평점·제목·본문이 바뀌었으면 Esc·배경 클릭·닫기·'다른 음악 고르기' 모두 `UnsavedDialog`('작성 중인 내용을 버리시겠습니까?', Danger '버리고 닫기' / '계속 쓰기', 초점은 '계속 쓰기')를 먼저 띄우고, 바뀐 것이 없으면 바로 닫는다. 신고 창도 사유를 고르거나 내용을 쓴 뒤에는 같은 확인('신고를 그만둘까요?')을 거친다. 확인 창은 원래 대화상자 안이 아니라 형제로 렌더링한다. 안에 두면 확인 창의 `close`·`cancel` 이벤트가 React 트리를 따라 바깥 대화상자 처리기까지 전파된다. 머리의 닫기·뒤로 단추는 원형 고스트다.
- **첫 초점:** 대화상자가 열리면 첫 초점은 평점이다. 새 리뷰는 첫 별(0.5점), 기존 평점으로 여는 수정은 선택된 별이다. 기본 초점(머리의 닫기 단추)에 두면 바로 평가할 수 없고, 수정에서 선택 안 된 첫 별에 두면 화살표 한 번에 기존 평점이 바뀐다. `showModal()`은 첫 포커스 요소로 포커스를 옮겨 React `autoFocus`를 덮으므로, 검색형 대화상자는 `showModal()` 직후 입력에 직접 `focus()`한다.

모든 `DialogShell` 창의 초점 테두리: 마우스나 터치로 연 창은 `showModal()` 전에 `data-pointer-focus`를 붙여 첫 초점에 외곽선을 그리지 않는다. Tab·방향키·Enter 등으로 옮기기 시작하면 바로 그리고, 다시 누르면 감춘다. 키보드로 연 창은 처음부터 그린다. 글을 치는 키는 옮기는 조작으로 치지 않고, 터치한 입력칸의 Enter는 화면 키보드의 완료 단추로 보아 터치로 친다(`pointerFocus.js`). 처리기는 캡처 단계에 붙어 쓰는 쪽의 `onKeyDown`·`onPointerDown`과 함께 실행된다.

### Cover Head (Signature)
`CoverHead`(개편 전 `DetailHero`를 대신함): 화면 폭 전체를 칠하는 머리. 색은 위 Cover Head 절의 규칙으로 `useCoverTone`이 정하고 변수 7개를 자기 `style`에 넣는다. 상단 막대는 이 머리가 보이는 동안 같은 색이다.
- 안쪽: 컨테이너 1200px. 커버 340px(모바일 `clamp(160px, 24svh, 220px)`, 가운데) + 아래 정렬 제목 블록(Display XL 제목, 24px 아티스트 링크, 부제, 별 + 평균 + 리뷰 수·좋아요), 그 아래 머리 주 버튼 · 머리 선 버튼 · 둥근 아이콘 버튼. 머리는 동작 줄에서 끝나고 아래 여백 48px(md 64px)로 위쪽(뒤로 줄 + 여백 약 68px)과 균형을 맞춘다. 세로 500px 이하(200% 확대, 가로로 든 휴대폰)에서는 커버를 120px로, 폭 480px 이상이면 160px로 줄여 글 옆에 두고 글자·간격도 한 단계 줄여 평가 단추까지 첫 화면에 둔다. 알약 단추 둘이 한 줄에 들어가지 않는 폭(320px)에서는 위아래로 놓는다. 평점·미리듣기를 확인하기 전에도 그 자리를 잡아 단추가 밀리지 않는다.
- 별점 줄의 별은 0.5점 단위로 반올림한 그림이라 낭독기에서 숨기고, 보이는 평균과 같은 '5점 만점에 4.3점' 하나만 읽는다(`HeadAverage`, 곡·앨범·아티스트 공용).
- 좋아요·나중에 듣기 실패는 단추 줄 바로 아래 흰 면 위 `ErrorNotice` 한 곳에 보인다(`HeadActionError`, 곡·앨범·아티스트 공용). 열린 화면이 첫 화면이든 리뷰 화면이든 같고, 하단 탭에 가려지면 가려진 만큼만 스크롤한다.
- 곡이나 내 평가·담은 상태를 확인하기 전에는 좋아요·나중에 듣기·평가하기와 내 별점을 꺼 둔다. 비로그인은 로그인 화면으로 이어지므로 꺼 두지 않고, 아직 저장되지 않은 곡은 평가를 막지 않는다.
- 뒤로 단추: 주소로 바로 들어온 화면은 그 안에서 리뷰를 닫거나 탭·필터·쪽을 바꾸고 댓글로 내려간 뒤에도 앱 밖이 아니라 목록(리뷰는 대상 화면)으로 간다(`utils/directEntry.js`, 곡·앨범·아티스트·리뷰·게시글·리스트 상세 공용).
- 탭은 머리 안에 두지 않는다. 어두운 머리에서 흰 밑줄이 아래 흰 본문과 맞닿아 어색하기 때문이다. 곡·앨범 상세에는 탭 줄이 없고, 아티스트 탭은 머리 바로 아래 흰 본문 맨 위(머리 끝에서 8px, md 12px)의 밑줄 탭(`Tabs` 기본, 프로필과 같은 모양)이다. 헤어라인이 본문 폭 전체로 이어진다(2026-12-16, 이전 segment).
- 모바일: 가운데 정렬, 알약 두 개 한 줄 + 이름이 붙은 둥근 아이콘 버튼 한 줄(원 48px + 이름 26px).
- 작은 머리(`DetailCoverHead compact`, 리뷰 상세. 뒤로 줄은 앱 안에서 왔으면 '‹ 뒤로', 바로 들어왔으면 '‹ {리뷰한 대상 제목}'): 커버 96px(md 160, lg 200)를 모바일에서도 제목 블록 옆에 두고 왼쪽 정렬. 제목 20→28px/800, 아티스트 15→17px 링크, 종류·연도, '커뮤니티 평균 ★ 4.3 / 5 · 평가 N', 머리 선 버튼(48px) '미리듣기'(`HeadPreviewButton`. 곡은 그 곡, 앨범은 첫 수록곡, 아티스트는 대표곡. 열자마자 조회해 들을 수 없으면 감춤)와 '{종류} 보기 ›'. 아래 여백 40px(md 48px). 그림이 없으면(사진 없는 아티스트) 그림 칸 없이 한 열로 그린다. 배경 사진이 있는 아티스트는 크기와 배치를 그대로 두고 `backdrop`에 배경(`BannerPhoto compact`)을 상단 막대 밑부터 머리 전체에 깐다(2026-12-15 사용자 선택). 작은 글자가 사진 어디에나 놓이므로 막은 가운데를 풀지 않고 전체 검정 0.62 이상(`.mb-banner-scrim-compact`), 글자는 흰색(`PHOTO_TONE`). 불러오지 못하면 색 머리로 돌아간다.
- 색이 아직 없으면 연회색으로 그리고, 커버 이미지는 `priority`로 먼저 받는다.

### Artist Hero
`ArtistHero`: 아티스트 화면의 머리. 곡·앨범 상세 머리와 크기·형식이 같다(1440px에서 상단 막대 포함 537px, 같은 '뒤로' 줄(바로 들어왔으면 '‹ 음악'), 이름 36→58px/800, 아래 여백 40→64px, 본문 최소 높이 md 260px·lg 340px. 높이는 배경 사진이 있을 때만). 배경 사진(관리자 지정 또는 자동 수집)이 있으면 사진을 상단 막대 밑부터 화면 폭 전체로 깐다(`CoverHead underBar`, 색은 `PHOTO_TONE` 고정 차콜 + 흰 글자, 다 받은 뒤 불투명도로 드러남). 막대는 맨 위에서 투명해 사진이 이어 보이고, 16px 넘게 내려가면 글과 겹치지 않도록 차콜로 채운다. 안쪽은 '뒤로' 줄 → 원형 사진(96→176→200px, 사진이 있을 때만) 옆에 이름 → 메타 줄('장르 · N년 첫 발매 · 앨범 N장', 정보 카드의 iTunes 값) → 별점 줄(흰 별 + 평균 + '평가 N개', 없으면 '아직 평가가 없습니다') → 버튼 줄(`ArtistHeadActions`)이다. 버튼 줄은 머리 주 '평가하기'(상태에 따라 '로그인하고 평가하기'·'내 평가 수정') · 머리 선 '미리듣기'(대표곡이 없으면 그리지 않음) · 디깅('이 아티스트에서 디깅', 아래 곡 상세의 '디깅 자리' 참고) · 둥근 단추 리스트에 담기·나중에 듣기·동작 더 보기(`ActionSheet`: 링크 복사 · 공유)로 곡·앨범 머리와 같은 자리다. 모바일은 가운데 정렬이고 사진이 위 330px에서 끝나 같은 차콜 면으로 이어진다. 사진이 보일 자리는 56px만 남겨 첫 화면(390×844)에 '인기 곡' 제목까지 보인다(첫 줄은 하단 탭 뒤). 프로필 확인 중에는 사진 자리를 먼저 잡고, 이름은 자리가 정해질 때까지(최대 800ms) 투명하게 두어 옮겨 가는 모습이 보이지 않는다.
- **배경이 없을 때(색 머리):** 배경이 없거나 불러오지 못하면 `CoverHead`로 칠한다. 색 출처는 아티스트 사진이 다른 출처 읽기를 허용하는 호스트(Fanart.tv, 작은 `/preview/` 이미지)면 사진, 아니면(위키미디어 `Special:FilePath`는 리다이렉트에 CORS 헤더가 없음) 대표 앨범 커버(그 아티스트 이름으로 낸 정규 앨범 → EP·싱글 → 인기 곡 커버. 피처링 참여곡 제외) → 연회색이다. 프로필 응답 전에는 색을 정하지 않는다. 안쪽 구성은 사진 머리와 같고(앨범 커버를 원으로 잘라 사진처럼 쓰지 않음), 사진 머리용 최소 높이를 쓰지 않고 내용 높이로 감싼다(사진 없는 아티스트 1440px에서 상단 막대 포함 410px, 아래 여백 40px·md 48px). 프로필 응답 전에는 배경이 올 수 있어 사진 머리 높이를 잡아 둔다.
- **어두운 막(`.mb-banner-scrim`):** 사진 전체를 덮는 검정 막. md부터(또는 세로 500px 이하)는 위쪽 막과 아래쪽 막을 따로 겹쳐, 머리가 낮아도 두 막의 순서가 뒤집혀 가로 경계선이 생기지 않는다. 글자가 놓이는 위(상단 막대 64px까지 0.64 이상, '뒤로' 줄 120px까지 0.56 이상)와 아래(md 이상 이름 ~ 버튼 줄 290px까지 0.6 이상)는 흰 사진 위에서도 흰 글자 4.5:1을 지키고, 글자 없는 가운데만 0.42로 풀어 얼굴을 덜 가린다. 위·아래 끝 기준 px라 머리 높이가 달라도 같다. md 미만은 바닥이 머리 색으로 이어진다. 막을 옅게 하거나 이름 ~ 버튼 줄을 높이면 이 대비부터 다시 잰다. 자동으로 고른 배경은 위쪽 120px가 막대·뒤로 줄에 덮이므로 초점을 8%로 둔다.
- **출처:** 사진·배경의 작성자·라이선스·원본은 정보 카드 아래 `ArtistPhotoCredit`(14px 메타)이 표기한다. 리뷰 상세는 본문과 댓글 아래에 같은 표기를 둔다. 띠 위에는 출처를 두지 않는다.
- **아티스트 사진 크기:** Fanart.tv 원본은 1000px(수백 KB)이라 60px 이하 원은 같은 그림의 200px 미리보기(`/preview/`)만 받고, 큰 원은 미리보기를 먼저 깔고 원본을 겹친다. 첫 화면 머리의 원은 `priority`로 지연 로딩 없이 받는다.

### Attached Song Card
`AttachedSongCard`: 글쓰기 화면의 첨부한 곡. 회색 면 한 줄(18px 라운드, 커버 56px · 곡 17px/700 · '아티스트 · 곡' 14px 뮤트) + 오른쪽 끝 빼기(`X` 18px, 32px 원 · 올리면 한 단계 진한 채움, 눌림 영역 44px). 화면 읽기는 '첨부한 곡' 묶음. 새로 고른 곡만 `mb-attach-in`으로 내려앉는다.

### Post Hot Mark
게시글 제목 앞에는 배지를 두지 않는다(모든 제목이 같은 시작선). 공지로 올린 글의 상세는 작성자 이름 아래 줄이 '공지 · 3시간 전'으로 시작한다('공지' 14px/600 잉크). '인기'(좋아요+댓글 10 이상)는 커뮤니티 글의 작성자 줄 끝에 '· 인기'(14px/600 잉크, 화면 읽기는 '인기 글')로 붙는다. 상대 시간이 이미 있어 '새 글' 표시는 없다.

### Track Row / Info Grid / Action List
- **TrackRow:** 최소 높이 48px, 번호 · 제목(링크 전체 영역 확장) · 아티스트 · 평가가 있는 곡만 앰버 별과 평균(숫자만, 낭독은 '평균 평점 4.4') · 길이(md 이상) · 미리듣기 원형 버튼(36px, 가상 44px). 평점과 길이 표기는 `ArtistSongRow`와 같다. 평점 칸을 늘 비워 두지 않는다(좁은 화면에서 제목이 잘림). 현재 곡은 바탕 띠 없이 번호 자리에 `AudioLines` 아이콘, 700 제목, `aria-current`. 미리듣기 버튼은 경계선 없는 채움 원(`#f5f5f7`, hover 한 단계 진하게)에 검정 재생 아이콘이다. 플레이어에 올라 멈춘 곡은 한 단계 진한 채움, 재생 중이면 검정 원에 파형 막대로 바뀌며 그 위에 올리면 일시정지 아이콘이 된다. 접근 이름은 '{곡} 미리듣기' / '{곡} 미리듣기 일시정지' / '{곡} 미리듣기 없음'이다.

### Preview Player
- **구성:** `PlayerProvider`(앱 전체에 오디오 하나, 라우트 바깥이라 화면을 옮겨도 재생 유지)와 `PlayerBar`(화면 아래 고정 막대).
- **재생 목록:** 재생 목록은 앨범 수록곡 응답의 `previewUrl`로 만든다(iTunes 30초 미리듣기, 서버에 저장하지 않음). 곡 상세는 같은 앨범 목록을 그 곡부터 이어 듣고, 앨범 정보가 없으면 그 곡 하나만 재생한다.
- **재생 시작:** iOS Safari 제약 때문에 재생 시작은 모두 클릭 처리 안에서 바로 `play()`한다.
- **곡이 끝나면** 다음 곡으로 넘어가고, 반복이 켜져 있으면 처음으로 돌아간다. 이전 버튼은 3초 넘게 들었으면 처음부터, 아니면 앞 곡이다.
- **막대 (1024px 이상):** 높이 84px 흰 95% 유리 막대(`.mb-glass`), 위 헤어라인. 왼쪽 48px 커버 · 곡명 링크 · 아티스트 · '미리듣기 제공: iTunes'. 가운데 이전 · 검정 원형 재생/일시정지 · 다음과 그 아래 '0:05 — 탐색 막대 — 0:30'. 오른쪽 반복(`aria-pressed`, 켜지면 채움 면 + 잉크) · 음소거와 음량 막대(마우스 기기만) · 닫기.
- **막대 (모바일):** 1024px 미만은 높이 64px에 위 가장자리 2px 진행선, 40px 커버 · 곡명 · 재생 · 다음 · 닫기만 둔다. 오류는 '재생하지 못했습니다'로 짧게 보이고 온전한 문장은 펼친 시트와 낭독기가 전한다. 글자 없는 단추(이전·다음·재생 목록·반복·음소거·닫기)는 위로 뜨는 툴팁을 단다. 재생을 눌렀는데 0.3초 넘게 소리가 오지 않으면 재생 단추 아이콘 자리가 회전 원이 되고(크기·이름 그대로, 누르면 일시정지, 줄인 모션은 멈춘 원), 3초를 넘기면 아티스트 줄 자리에 '불러오는 중입니다'를 보이고 낭독기에 한 번 알린다. 목록 재생 단추도 같고, 재생 중 파형은 그동안 멈춘다(모든 폭 공통).
- **탐색·음량 막대(`.mb-range`):** 네이티브 range이고 눌리는 높이는 24px, 트랙은 4px다. 지나온 부분은 잉크(`--mb-accent`), 남은 부분은 `input-border`(3:1)다. 12px 손잡이는 올리거나 잡거나 포커스할 때만 보인다. 트랙 어디를 눌러도 그 지점으로 이동하고, 방향키는 5초씩 움직인다. `aria-valuetext`는 '0:07 / 0:30'.
- **모션:** 막대는 아래에서 300ms 넘침 없는 감속 곡선으로 올라온다. 스프링 넘침이 있으면 막대 아래 틈이 보이기 때문이다. 닫힐 때는 150ms exit 곡선이다. 재생/일시정지 아이콘은 바뀔 때 pop.
- **자리:** 막대가 열리면 `html[data-player]`로 `--mb-player-h`(1024px 미만은 하단 탭 위 알약 58px + 간격 8px = 66px, 하단 탭이 없는 화면은 붙은 막대 57px, 1024px 이상 85px, 터치 기기의 1024px 이상은 44px 단추·탐색 막대가 들어가도록 97px + 안전 영역)가 생긴다. 본문 아래 여백, 토스트 위치, 스크롤 여백(`scroll-padding-bottom`), 글쓰기 도구줄, 온보딩 하단 막대(1024px 이상은 온보딩 틀 전체의 높이)가 그만큼 올라간다. 새로 화면 아래에 붙는 요소도 `bottom-[var(--mb-player-h)]`를 쓴다. 화면 자체의 고정 막대(글쓰기 작성 바·도구줄, 리스트 편집 저장 막대, 온보딩 하단 막대)는 `data-scroll-inset` 표시로 그 높이만큼 `scroll-padding`을 더해 Tab 초점이 막대 밑에 가려지지 않는다. 세로 500px 이하에서는 글쓰기 도구줄의 고정을 풀고 표시도 뺀다(글이 보일 자리 확보). 상단 막대도 고정을 풀고(메뉴·알림이 열린 동안만 고정), 1024px 미만은 하단 탭 54px 오른쪽에 미리듣기 막대를 나란히 놓아 한 줄(62px)만 쓴다. 640px 미만은 플레이어가 커버·재생·닫기만, 480px 미만은 재생 중 탭이 아이콘만 남는다. 글쓰기·리스트 편집의 화면 막대는 화면 맨 위에 붙는다. 디깅의 판단 단추처럼 `data-toast-above`가 붙은 줄과 토스트가 겹치면 토스트를 그 줄 8px 위로 올린다.
- **미디어 세션:** 잠금 화면·이어폰 버튼으로 재생·일시정지·이전·다음·탐색을 조작할 수 있다.
- **수록곡 목록(`AlbumTracklist`):** 회색 타일이 아니라 흰 바탕 + 위아래·줄 사이 헤어라인이다. 줄(`TrackRow`, 아티스트 홈의 인기 곡도 같음)의 hover는 배치와 모서리를 바꾸지 않고 색만 헤어라인 줄과 같다(`ROW_HOVER`). 미리듣기가 있는 곡이 하나라도 있으면 제목 오른쪽에 Ghost '전체 듣기'(이 앨범을 재생 중이면 '일시정지'), 카드 아래 오른쪽에 출처 표기를 둔다. 앨범 상세와 곡 상세에서는 11곡 이상이면 8행까지 온전히 보이고 초점이 가지 않는 9번째 줄(48px)만 안개 마스크로 흐려 접은 뒤, 카드 맨 아래 전폭 단추 'N곡 모두 보기 ⌄'(펼치면 '접기', 화살표 180° 회전)를 둔다. 안개 영역을 눌러도 펼쳐지고, 숨은 행은 `inert`라 Tab이 들어가지 않는다. 높이는 `useHeightGlide`(펼침 `--mb-spring-settle`, 접힘 `--mb-ease-standard` `--mb-dur-5`)로 움직이며, 접을 때 카드 머리가 화면 위에 있으면 머리를 화면 안으로 스크롤한다. 펼침 상태는 저장하지 않고, 숨은 곡이 재생돼도 자동으로 펼치지 않는다. 다만 곡 상세에서 지금 곡이 9번째 줄부터면 처음부터 펼쳐 두고, 다른 곡으로 옮기면 다시 정한다. 디스크 사이에도 줄 사이와 같은 헤어라인을 긋는다. 한 곡짜리 앨범은 곡·앨범 상세 모두 수록곡 카드를 두지 않고 정보가 전체 폭을 쓰며, 미리듣기 출처는 정보 아래에 둔다. 앨범 상세는 이때 정보의 '수록곡' 값이 곡 수 대신 곡 제목이고 그 곡 화면으로 가는 밑줄 링크다(2026-12-18).
- **InfoGrid:** 라벨(뮤트) | 값(잉크, 오른쪽 정렬) 행, 헤어라인 구분선. 기본은 sm 이상 2쌍, `single`은 한 열(곡 상세 정보 칸·아티스트 정보). 값이 비면 행을 그리지 않는다.
- **ActionList:** 회색 채움 타일 묶음(줄 사이 구분선), 항목 높이 48px 가운데 정렬, 켜진 항목은 잉크 + 체크 아이콘 + `aria-pressed`, 위험 동작은 빨강.

### Avatar / Section Header / Empty State / Error Notice / Skeleton
- **Avatar:** 원형, 이름으로 고른 아바타 색 쌍(Data & Brand Colors) 바탕에 이름 첫 글자(600), 장식용이라 `aria-hidden`.
- **SectionHeader:** Headline-sm(24px/700, -0.02em) 제목(개수는 `count`로 넘겨 탭과 같은 뮤트 500 숫자), 아래 16px, 링크·버튼이면 오른쪽에 회색 '모두 보기 ›'가 붙고 `aria-label`은 '제목 모두 보기'. 다른 화면·탭으로 가는 링크는 '모두 보기', 그 자리에서 이어 불러오는 단추만 '더 보기'(2026-12-14). 한 섹션 안의 작은 묶음은 `sub`(h3, 20px/700). 곡·앨범 상세의 '평가 및 리뷰' 안 '인기 리뷰'가 이것이고 '모두 보기'도 이 줄에 둔다(2026-12-15). `small`은 크기만 20px로 낮춘 h2로, 24px 화면 제목(`PageHead`) 바로 아래 섹션에 쓴다(음악 찾기 · 새 앨범의 주별 묶음 · 회원. 2026-12-16). 곡 상세 본문의 모든 섹션 제목(평가 및 리뷰 · 수록곡 · 정보 · 연결된 영상 · 이 곡이 담긴 리스트 · 이 곡을 다룬 커뮤니티 글)이 이 한 단계를 쓴다. 좁은 옆 칸의 수록곡 제목만 18px/600. `suffix`는 제목이 길어 말줄임돼도 남겨야 하는 뒷말('리뷰 4')이다. 제목은 한 줄 말줄임이고, 한 줄에 함께 못 들어가면 뒷말만 다음 줄로 내려간다(곡·앨범 리뷰 화면).
- **EmptyState:** 회색 채움 타일, 세로 패딩 40px 가운데 정렬, 선택적 40px 원형 아이콘, 제목 600 + 설명 14px 뮤트 + 선택적 Primary 버튼. 제목은 마침표 없이, 설명은 마침표로 끝낸다.
- **ErrorNotice:** 14px 경고 레드 `<p role="alert">`, 내용이 없으면 렌더하지 않는다.
- **Skeleton:** `react-loading-skeleton`, 기본색 `--mb-border` / 하이라이트 `--mb-surface-2`(`App.jsx`의 `SkeletonTheme`). 카드 자리는 8px 라운드로 맞춘다. 반짝임 애니메이션은 끄고, 짧은 로딩에서 깜빡이지 않도록 200ms 뒤 불투명도로만 나타난다. 상세 화면 골격(`DetailSkeleton`)과 선반 골격은 실제 화면과 같은 틀·줄 높이를 써서, 불러온 뒤 커버·제목·단추가 움직이지 않는다.

## Screens

- **홈(로그인 전, 랜딩 `/`):** 전용 머리(로고 · 바로가기 셋 · 로그인 · 검정 '무료로 시작하기', 좁은 폭·큰 글자에서 단계별 축소) → 히어로(두 줄 제목 + 검정 가입 알약 + '기능 둘러보기', 직접 고른 알 만한 앨범 커버 아홉 장(싱글·OST 커버 제외, 2026-12-22 사용자 결정, `landingData.js`의 `LANDING_SONGS`)이 스크롤에 따라 더미에서 원근 아치로 펴지고 누르면 30초 미리듣기) → 스크롤에 따라 회색 → 검정으로 채워지는 소개 문단 → 기능 탭 넷(기록 · 리스트 · 커뮤니티 · 공연, 회색 면 한 겹의 실제 동작 부품, 고른 알약은 그림 맨 앞 곡 커버 색) → 카드 커버 색 바탕의 디깅 맛보기 덱 → 취향 표(같이 평가한 아티스트 5팀, 실제 계산식 일치율) → 커버 줄 + '지금 시작하기' 마무리. 방향 계약은 랜딩 화면 브리프(`.impeccable/surfaces/frontend-src-pages-brandlandingpage-jsx.md`), 결정 기록은 `docs/plan/32-landing.md`(로컬).
- **홈(로그인 후, 대시보드) — 개편 구조:** 색 머리 + 흰 본문. 시안 `home-mix.html`.
  - 머리(`HomeHead`, `CoverHead` 하나. 출처는 이번 주 디깅 다음 곡 → 추천 곡(또는 인기 곡) 첫 곡 → `#18181b`. 요약이 NONE이면 `useWeeklySummary`가 `POST /api/dig/weekly/prepare`로 이번 주 묶음을 한 번 준비하고, 그동안은 불러오는 중이라 인기 곡 색이 먼저 칠해지지 않음): 왼쪽은 보이는 h1(시간대 질문, 예: '오후엔 무엇을 듣고 있나요?', 32 → lg 44 → xl 56px/800) → 기록 시작 칸(56px, lg 60px 알약 하나가 통째로 평가 창을 여는 단추. 머리 색과 상관없이 흰 바탕 + 검정 8% 안쪽 선이고 왼쪽 문구는 상단 검색칸과 구분되는 '방금 들은 곡 평가하기', 안쪽 '바로 평가하기'는 늘 검정. 흰 칸 안이라 The Head Button Rule의 예외) → '새 리스트 만들기'(lg 이상만. 좁은 폭은 본문 맨 위 '리스트' 바로가기로). 오른쪽(lg 400px, xl 460px)은 이번 주 디깅(`HomeDig`): 커버 3장 부채꼴(맨 앞이 다음 곡, lg 160px · xl 200px) · 'N곡 중 M곡이 남았습니다.' · 4px 진행 막대 · 다음 곡 · 머리 선 '이어서 듣기'(한 곡도 안 들었으면 '디깅 시작'). 다 들었으면 이번 주 곡 커버 + 제목 '이번 주 디깅을 모두 들었습니다' → 결과('15곡 중 9곡을 담았습니다.', 담거나 평가한 곡이 없으면 생략) → '내 취향으로 고른 곡을 이어서 들어 보세요.' → '내 취향으로 디깅하기' 순, 묶음이 없거나 못 읽으면 커버 없이 '디깅' 안내. 이 두 상태에서 오늘 하다 만 디깅이 있으면 '하던 디깅이 8곡 남았습니다.' + '이어서 듣기'(2026-12-18). 디깅과 인기 곡을 받기 전에는 지난번 머리 커버(사용자별 `sessionStorage`)로 시작해 홈에 올 때마다 연회색이 번쩍이지 않는다.
  - lg 미만 머리: 디깅을 높이 104px 카드(카드 전체가 링크, 최대 520px. 72px 커버 부채꼴 | 다음 곡 · '이번 주 디깅 · N곡 남음' · 4px 진행 막대 | 44px 원형 재생)로 낮춰, 390×844 첫 화면 안에 추천 곡(또는 인기 곡) 커버가 통째로 들어온다. 재생 모양은 머리 선 단추라 주 단추는 '바로 평가하기' 하나다. 채운 면 위 보조 글자는 `--mb-on-cover-2-fill`로 4.5:1을 지킨다. 다 들었거나 묶음이 없어도, 불러오는 동안에도 높이가 같다. 이메일 인증 안내는 머리 바로 아래 본문 맨 위('이메일 등록'은 작은 Secondary, '다시 보내기'는 Ghost).
  - 본문: (lg 미만만) 맨 위 '인기 리뷰 · 커뮤니티 · 리스트' 바로가기 한 줄(`ShortcutNav`, '홈 바로가기'. 하단 탭에 없는 세 화면. 인기 리뷰는 `/reviews?order=popular`) → 'Wavespace 추천 곡' 선반(`PopularSongs`, 6곡. 두 명 이상 평가한 곡이 6곡 모이면 '인기 곡'으로 바뀌고 그때만 '모두 보기'. 받는 동안 제목 자리도 골격. 평가가 없는 곡은 별점 자리에 '연도 · 장르'. 커버 오른쪽 아래 `CoverPlay` 미리듣기는 보이는 순서로 이어 들음. 미리듣기 출처는 푸터와 재생 막대에 있어 선반 아래에 따로 두지 않음. '모두 보기'는 순위 '많이 평가된 곡'으로 가고, 보이는 곡이 모두 평가됐을 때만 둠) → 별점 타일(`HomeQuickRate`) → '새로 나온 앨범' 선반(`NewReleases`, 화제순 6장, `/new-releases`와 같은 `ReleaseCard`) → 1200px 안의 본문 유동 | 오른쪽 300px(xl 340px) 2열, 간격 40px(xl 64px). 왼쪽은 '타임라인' 제목과 세그먼트 '팔로잉'/'전체' → 평가 헤어라인 피드(`FeedItem`, 평가만 나옴)와 Secondary '더 보기'. 왼쪽 첫 선과 오른쪽 첫 선의 높이가 같다(제목 줄 40px + 12px). 오른쪽은 상자 없이 20px/700 제목 + 1px 헤어라인 줄 목록: 다가오는 내한 공연 3개(목록 바로 아래 KOPIS 출처, '모두 보기'는 `/concerts?foreign=1`) · 인기 리스트(48px 모자이크) · 추천 회원(36px 아바타 + 회색 채움 '팔로우' 76px 알약. 검정 알약은 타임라인보다 먼저 눈에 띄어 쓰지 않음) · 커뮤니티 최근 글(제목 | 댓글 수). 추천 회원의 이름 아래 근거는 취향 일치 → 겹치는 장르 → 소개글 → '최근 평가 · 곡명' → '최근 활동이 있는 회원' 가운데 처음 있는 것 하나이고 `/members`와 온보딩도 같다. 1024px 이상에서 오른쪽 칸은 타임라인을 따라 내려온다. 화면보다 길면 끝까지 보인 뒤 화면(재생 막대가 있으면 막대) 아래 24px에서, 짧으면 위 80px에서 멈춘다. 키보드 초점이 칸 안에 있는 동안은 고정을 풀어 가려진 링크까지 닿는다.
  - 별점 타일(`HomeQuickRate`, 2026-12-18): 제목은 '한 곡씩 별점 남기기'로 고정하고(장르 인기 곡은 모르는 곡일 수 있어 '아는 곡'이라 부르지 않음) 제목 아래에 '좋아하는 곡에 별점을 남기면 디깅에 반영합니다.'를 둔다. `.mb-tile` 하나에 한 곡만 보인다. 64px 커버 · 곡 · 아티스트 · 근거('디깅에서 담은 곡' 또는 'K-Pop 인기 곡') | 44px 미리듣기, 아래 줄에 28px 별 다섯과 글자 단추(md부터 한 줄). 홈을 열 때 최대 5곡을 정한다(`useRateQueue`): 평가하지 않은 담은 곡 최근 순 3곡 → 가입 때 고른 장르의 인기 곡 → 모자라면 남은 담은 곡. 바로 위 선반의 곡과 이미 평가한 곡은 빼고, 권할 곡이 없으면 칸을 숨긴다. 별을 누르면 바로 저장되고 단추가 '다른 곡' → '다음 곡'(잉크)으로, 마지막 곡에서는 '곡 찾기'(`/songs`)로 바뀐다. 평가해도 타일 높이는 그대로다. 넘기면 곡 정보만 왼쪽으로 빠지고 다음 곡이 오른쪽에서 이어 들어오며(`.mb-rate-in`·`.mb-rate-out`, 300ms `--mb-ease-expressive`, 타일 가장자리에서 잘림), 별과 단추는 제자리다. 누를 때만 움직이고 줄인 모션에서는 바로 바뀐다. 되돌리기와 리뷰 쓰기는 알림에 있다. '다른 곡'으로 넘긴 곡은 이 기기에서 2주 동안 다시 권하지 않는다(`rateSkips`). 별은 좌우로 밀어서도 고르므로 가로 선반에 넣지 않는다.
  - 평가 창의 첫 화면(`QuickReviewDialog`, 홈 '바로 평가하기'·머리 '평가'·하단 탭 '평가' 공용): 맨 위에 '지금 보는 곡'·'지금 보는 앨범'(곡·앨범 화면) 또는 '지금 듣는 곡'(플레이어에 곡이 있을 때) 한 줄을 두고, 아래 묶음에서 같은 대상은 뺀다. 검색하기 전에는 최근 들은 곡·앨범 → 나중에 듣기 → 지금 인기 곡 가운데 처음 채워지는 한 묶음을 5줄까지 보이고(함께 요청하고 이 순서대로 고름), 누르면 바로 별점 단계로 간다. 들은 기록과 인기 곡은 이미 평가한 것을 뺀다.
  - 그대로인 동작: '팔로잉'은 내가 팔로우한 사람의 활동, '전체'는 모든 사용자의 리뷰·글·리스트 활동이며 둘 다 시간 역순이다. 고른 탭은 기기에 기억하고, 고른 적이 없으면 팔로잉이 있을 때 '팔로잉', 없을 때 '전체'로 연다. 인기 리뷰 탐색은 홈이 아니라 리뷰 화면(`/reviews`)이 맡는다.
- **음악 찾기(`/songs`):** 흰 머리 + 1200px 본문.
  - 머리: h1 + 오른쪽 '회원 찾기 ›'. 1024px 미만은 제목 바로 아래에 '순위 · 새 앨범 · 리뷰 · 리스트 · 공연' 바로가기 알약 한 줄(`ShortcutNav`, '음악 바로가기', 회색 채움 36px, 선택 상태 없음, 검색 중에도 유지). 그 아래 한 줄에 검색 대상 세그먼트 탭(곡 · 앨범 · 아티스트 · 장르)과 남은 폭을 채우는 검색칸(44px). md 미만은 탭이 전폭으로 윗줄, 검색칸이 아랫줄. 장르 탭에는 검색칸이 없다(탭이 앞에 있어 자리가 흔들리지 않음). 검색어가 없으면 '최근 검색' 알약 줄이 온다(디깅은 하단 탭에 있어 이 화면에 두지 않음).
  - 검색 전: 곡·앨범 탭은 '인기 앨범' 선반(KR 차트 6장, 없으면 숨김) → '최근 평가된 곡'·'최근 평가된 앨범' 격자 12장. 아티스트 탭은 '최근 평가된 아티스트' 둥근 사진 격자. 같은 대상은 가장 최근 평가로 한 번만 나오고 별점만 남긴 평가도 센다.
  - 장르 탭: 순위·리뷰의 장르 조건과 같은 열한 가지 알약(발라드는 그렇게 분류된 곡이 없어 모든 장르 선택지에서 제외)(한국어 이름만, 곡 수 없음). iTunes 장르 이름을 그대로 늘어놓지 않는다(수십 개라 고르기 어려움). md 미만은 줄바꿈 없이 한 줄을 화면 끝까지 가로로 넘기고, 고른 알약이 줄 가운데로 온다. 들어오면 첫 장르가 골라져 있고, 아래에 장르 이름 제목 + '순위 보기 ›'(그 장르의 많이 평가된 곡) → 격자 24장.
  - 검색 결과: 곡·앨범은 '검색 결과 N곡'과 격자(24개씩 '더 보기'), 아티스트는 최대 760px 헤어라인 줄(44px 아바타 + 이름). 검색어는 URL에 남는다.
- **순위(`/rankings`):** 뮤직보드 Charts 구성을 Wavespace 세계로 옮긴 화면이다. 상단 '음악' 메뉴의 순위 항목 여섯 개가 이 화면으로 온다.
  - 머리: h1은 정렬마다 바뀐다('평점 높은 앨범' · '많이 평가된 곡' · '이번 주 인기 앨범'). 문서 제목도 h1과 같다. 설명은 없다.
  - 조건 줄: 대상 세그먼트(앨범 · 곡 · 아티스트, sm 미만은 전폭으로 윗줄) → 정렬 알약(평점 높은 순 · 평가 많은 순 · 이번 주 인기순) → 장르·발매 연도 알약(아티스트는 조건이 없어 숨김). 발매 연도는 모든 목록에서 연대(2020년대 · 2010년대 … 1960년대)로만 고른다. 정렬 기준 설명(도움말)은 두지 않는다.
  - 목록: 1200px 전체. md부터 제목과 평점 사이에 대상별 열(14px 뮤트)이 온다. 곡은 앨범명(앨범 화면 링크)·장르, 앨범은 장르·발매 연도, 아티스트는 장르(등록된 곡에서 가장 많은 장르). 값이 없으면 칸만 비워 세로선을 맞춘다. 장르는 조건 알약과 같은 한국어 이름이고, 그 묶음에 없는 장르만 iTunes 이름 그대로 쓴다.
  - 순위 줄: 헤어라인 줄이고 줄 전체가 상세 링크다. 32px 칸에 왼쪽 정렬한 순위(h1과 같은 왼쪽 선, 1~3위 24px/700 잉크, 나머지 600 뮤트) | 64px 칸의 커버(1~3위 64px, 나머지 52px. 칸 폭이 같아 제목은 모두 같은 세로선) | 제목(1~3위 17px, lg 미만은 두 줄까지)과 '아티스트 · 연도'(아티스트 이름만 말줄임하고 연도는 항상 보임. 앨범은 md부터 연도를 열로 옮김) | 앰버 별 + 평균과 '평가 n' | 44px 원형 미리듣기 단추. sm 미만은 평점이 제목 아래 셋째 줄로 내려가 '★ 4.4 평가 8' 한 줄이 된다.
  - 미리듣기: 곡은 누른 순위부터 목록 순서대로 이어 듣는다(50곡씩 묶어 조회, 뒤 50곡은 그 구간이 화면에 가까워지면). 앨범은 들을 수 있는 첫 수록곡, 아티스트는 대표곡 하나. 들을 수 없는 곡은 단추 자리만 비운다. 목록 아래 오른쪽에 '미리듣기 제공: iTunes'.
  - 상태 보존: 주소에 `?type=SONG&sort=popular|week&year=|decade=&genre=`로 남고, 기본값(앨범 · 평점)은 주소에서 빠진다.
  - 불러오기: 바꾸는 동안 이전 결과를 흐리게 남긴다(`aria-busy`). 처음에는 스켈레톤 행을 보인다.
  - 빈 결과: 정렬마다 문구가 다르다. 이번 주가 비면 '평가 많은 순으로 보기'를 준다. 결과가 있으면 목록 아래에 정렬 기준 한 줄(평점 높은 순은 '평가가 N개 이상인 대상만 오르고 평가가 적을수록 전체 평균 쪽으로 보정', 평가 많은 순·이번 주 인기순은 세는 기간)을 둔다. 새로 나온 앨범의 정렬 설명과 같은 자리.
- **새로 나온 앨범(`/new-releases`):** 1200px, 로그인 없이 열린다. 최근 4주(한국 날짜, Apple Music 발매일 기준) 안에 나온 앨범을 훑어보고 고르는 화면이다. 음악 메뉴의 '새로 나온 앨범'이 이 화면으로 온다. `/albums/new`는 숫자 앨범 경로와 겹쳐 쓰지 않는다.
  - 머리: h1 '새로 나온 앨범' + '최근 4주 · Apple Music 발매일 기준'. 조건 줄: 정렬 세그먼트(화제순 · 최신순) → 종류 알약(앨범·EP / 싱글 포함) → 장르 알약. 문서 제목도 h1과 같다.
  - 격자: `CoverGrid` + `CoverCard`. 순위 번호는 없다. 커버 아래 제목(' - EP'·' - Single'을 뗀 이름)·아티스트, 셋째 줄 14px 뮤트 '11월 27일 · EP · 차트 12위'. 형태는 EP·싱글일 때만, 차트 순위는 오늘 KR 앨범 차트에 있을 때만 붙는다. 셋째 줄은 항목 사이에서만 줄바꿈하고, 구분점은 항목 앞 칸에 두어 줄 머리에 오면 잘려 줄 끝에 '·'가 남지 않는다. 커버 위 날짜 알약은 커버를 가리고 장식 면이 되므로 쓰지 않는다.
  - 중복: 제목·가수·발매일이 같은 다른 판(무삭제판·클린판)은 정렬에서 앞선 하나만 나온다.
  - 최신순: 달력 주(월요일 시작, 서버가 준 오늘 기준)마다 24px/700 소제목('이번 주' · '지난주' · 'N주 전')으로 끊는다. 화제순은 끊지 않는다.
  - 정렬 설명·페이지: 격자 아래 40px에 `Pagination`(24개씩), 그 아래 14px 뮤트 정렬 설명 한 단락. 쪽 이동은 기록에 쌓이고 조건 변경은 1쪽으로 간다.
  - 상태 보존: 주소에 `?sort=latest&type=all&genre=&page=`로 남고 기본값(화제순 · 앨범·EP · 1쪽)은 빠진다.
  - 불러오기·빈 결과: 처음에는 커버 격자 스켈레톤 12칸, 바꾸는 동안 이전 격자를 흐리게 남긴다(`aria-busy`). 빈 결과는 장르가 있으면 '장르 조건 지우기', 앨범·EP만이면 '최근 4주 안에 나온 앨범이 없습니다'와 '싱글 포함으로 보기', 싱글까지 비면 '음악 찾기'. 오류는 `ErrorNotice` + '다시 시도'.
- **리뷰 탐색(`/reviews`):** 로그인 없이 열린다. 홈 타임라인이 '팔로우한 사람을 읽는 곳'이라면 여기는 잘 쓴 리뷰와 그 리뷰를 쓴 사람을 찾는 곳이다. 본문이 있는 리뷰만 나온다.
  - 크게 싣는 한 편(`FeaturedReview`, 2026-12-18): 리뷰 하나를 그 커버 색 머리에 크게 싣는다. 고르는 순서는 최근 7일 반응 1위(`order=trending`, 본인 반응 제외 2개 이상) → 본문 40자 이상인 최신 리뷰 → 없음이면 머리 없이 목록만. 회원이 적으면 반응 순위가 비는 날이 많아 두 목록을 함께 받아 고른다(`useFeaturedReview`).
    - md 이상: 왼쪽 커버(220px, lg 320px) | 곡명·아티스트·별점 → 글 → 작성자·좋아요·댓글 | 머리 주 버튼 '리뷰 읽기' + 선 버튼 '미리듣기'. 글 묶음은 커버 아래 끝에 맞춘다. md 미만: 커버 104px | 곡명·아티스트·별점 | 44px 원형 미리듣기 한 줄 아래로 글과 작성자.
    - 글 크기: 제목(없으면 본문)이 36자까지는 800, 28px → md 32px → lg 44px. 그보다 길면 24px → 28px → 32px. 제목 없이 60자를 넘긴 본문은 17px(md 22px)/600으로 다섯 줄까지. 제목이 있으면 본문은 세 줄까지.
    - 사진 없는 아티스트는 그림 없이 연회색 머리에 글만. 빈 곳을 누르면 리뷰 상세. 화면 제목 h1 '리뷰'는 바로 아래 '최신 리뷰'와 겹쳐 보이지 않게 보조기기용으로만 두고(2026-12-18 사용자 결정), 크게 실은 글이 h2. 머리 안쪽 여백은 위 20px·아래 28px, md부터 위 32px·아래 48px.
  - 목록 제목: 정렬마다 바뀐다('최신 리뷰' · '요즘 뜨는 리뷰' · '인기 리뷰' · '별점 높은 리뷰' · '별점 낮은 리뷰'). 크게 실은 리뷰가 있으면 h2, 없으면 h1. 문서 제목도 같다.
  - 조건 줄: 정렬 알약(기본 최신순. 펼친 목록에는 '인기순 (전체 기간)'처럼 기간까지) → 유형·장르·발매 연도 알약(유형이 아티스트면 뒤 둘은 숨김).
  - 목록: 낮은 헤어라인 줄(`FeedList` + `FeedItem as={ReviewLine}`). 짧은 글이 대부분이라 글을 가장 크게 두고 나머지는 한 줄씩. 커버 104px(md 미만 64px, 오른쪽 아래 미리듣기) | 곡명·아티스트와 오른쪽 끝 별 하나 + 숫자 → 글(22px/700, md 미만 17px. 제목이 없으면 본문이 이 자리) → 제목이 있을 때만 본문 15px 두 줄 → 22px 아바타·이름·시각 | 좋아요·댓글·링크 복사(sm 미만은 링크 복사를 숨기고, 380px 미만은 아바타도 생략). 60자를 넘긴 본문은 17px/500 세 줄. 긴 글은 펼치지 않고 상세에서 읽는다. 조건 없는 최신순은 한 사람의 하루를 세 편까지만 펼친다(한 사람의 하루 접기). 크게 실은 리뷰도 그 세 편에 든다.
  - 크게 실은 리뷰는 아래 목록에서 뺀다. 유형·장르·연도를 건 목록에서는 결과가 빠져 보이지 않도록 그대로 둔다.
  - 오른쪽 칸(lg 이상): 회색 타일 '방금 들은 곡, 한 줄이면 됩니다' + '리뷰 쓰기'(곡을 골라 바로 쓰는 창, 로그인 전에는 로그인 화면) → 추천 곡(또는 인기 곡) 다섯 줄. 세로 800px 이상이면 상단에 고정. 좁은 화면은 하단 메뉴의 '평가'가 같은 창을 열어 두지 않는다.
  - 리뷰 0개: 조건 줄과 오른쪽 칸 없이 '첫 리뷰를 기다리고 있습니다' 타일 + 추천 곡(또는 인기 곡) 선반.
  - 이 화면에서 리뷰를 쓰거나 고치면 목록과 크게 싣는 리뷰를 보던 자리에서 다시 받는다(`useRetainedData`의 `reload`). 로그인 전에 좋아요를 누르면 로그인으로 갔다가 이 화면으로 돌아온다.
  - 페이지: 20개씩, 아래 32px에 `Pagination`. 쪽 이동은 기록에 쌓여 뒤로 가기로 앞 쪽에 돌아오고, 조건 변경은 기록을 바꾸지 않고 1쪽으로 간다. 목록 머리가 화면 위로 지나가 있으면 목록 머리로 스크롤한다.
  - 상태 보존: 주소에 `?order=trending|popular|highest|lowest&type=ALBUM|SONG|ARTIST&genre=&year=|decade=&page=`로 남고 기본값(최신 · 전체 · 1쪽)은 빠진다.
  - 불러오기·빈 결과: 바꾸는 동안 이전 목록을 흐리게 남기고(`aria-busy`) 처음에는 카드 스켈레톤 3장. 빈 결과는 경우마다 다르다: 없는 쪽이면 '첫 페이지로', 필터가 있으면 '필터 초기화', 이번 주가 비면 '인기 리뷰 보기', 리뷰가 아예 없으면 '곡 찾기'.
- **곡 상세 — 개편 구조:** 색 머리(곡 커버) + 흰 본문, 오른쪽 액션 사이드바 없음. 시안 `mix-c2-a.html`.
  - 머리: '‹ {앨범} 앨범으로'(앨범이 없으면 '‹ 뒤로') → 커버 340px | 아래 정렬 제목 블록(Display XL 곡명 · 아티스트 링크 · '{앨범} 수록 · 연도 · 길이 · 장르' · 별 + 평균 + '평가 N개 · 좋아요 N'(별점만 남긴 평가도 세는 수라 '평가'. 0개면 '아직 평가가 없습니다')) → 머리 주 '리뷰 쓰기' · 머리 선 '미리듣기' · 디깅('이 곡에서 디깅') · 둥근 버튼 넷(좋아요 · 리스트에 담기 · 나중에 듣기 · 동작 더 보기, 각각 툴팁과 `aria-label`). 디깅 자리(곡·앨범·아티스트 공통, `HeadActionRow`가 그림): 1280px 이상은 '미리듣기' 다음의 머리 선 알약에 이름 전체, 그 미만은 '동작 더 보기' 바로 왼쪽의 둥근 단추(`Disc3`, 휴대폰은 원 아래 '디깅'). 셋 다 그 곡·앨범의 아티스트에서 시작하는 `/dig?seed=artist:{id}`이고, 아티스트 번호가 없으면 두지 않는다(확인 중에는 비활성). '동작 더 보기'(`ActionSheet`)에는 들은 날 기록과 링크 복사가 들어간다. 탭 '홈'/'리뷰 N'은 머리 밖 본문 맨 위 segment 탭.
  - 첫 화면(탭 줄 없음, 2026-12-16): 평가 및 리뷰(큰 평균 | 분포 | 내 별점 바로 별점, 그 아래 '인기 리뷰' 소제목 + 오른쪽 '모두 보기' → 글 있는 리뷰 중 좋아요 많은 순 타일 3개, 같으면 최신순. 글 있는 리뷰가 없으면 소제목도 없음). 큰 평균 아래(md 미만은 타일 바로 아래)는 평가자 줄(`AvatarStack`, 2026-12-23): 내가 팔로우한 사람이 평가했고 아래 인기 리뷰에 보이지 않으면 그중 가장 최근 한 명의 24px 아바타 + '**{이름}**님 외 **N**명이 평가했습니다'(혼자면 '{이름}님이 평가했습니다'). 그 밖에는 이름 없이 '**N**명이 평가했습니다'이고, 평균 밑에 '평가 N명'이 이미 있는 md 미만에서는 줄을 뺀다. 모르는 사람 이름은 싣지 않는다. md 미만은 한 줄에 긴 이름만 말줄임, 그 이상은 200px 칸이라 두 줄로 꺾인다. 분포에서 표가 없는 칸은 앰버가 아니라 회색(`--mb-border`) 바닥선이다. 내 별점은 제목 줄 오른쪽 끝에 '삭제'(고스트), 그 아래 별(첫 별 왼쪽 끝을 제목과 같은 세로선에), 맨 아래 한 줄 안내. 세로로 쌓이는 폭(lg 미만)에서는 분포와 내 별점 사이에 1px 헤어라인을 긋는다. md 미만은 회색 타일 하나로 묶는다(213px, 2026-12-18): 위는 평균 40px/800 + '평가 N명' | 낮은 분포, 헤어라인 아래는 '내 별점' + 상태('4.5점' · '눌러서 평가' · '로그인 후 평가')와 별. 안내 문장은 낭독기에만 남기고 키보드로 고르는 동안만 보인다. 막대 하나가 24px보다 좁아지므로 막대로 별점을 고르지 않고, 분포 전체가 리뷰 화면을 여는 단추('별점별 리뷰 보기')다. 평가가 하나도 없으면(리뷰도 없음) 빈 평균·빈 분포·빈 리뷰를 따로 두지 않고 회색 타일 하나(18px)에 왼쪽 '아직 평가와 리뷰가 없습니다.'(20px/700) + 한 줄 설명 + 검정 '리뷰 쓰기' | 오른쪽 내 별점(상태 줄 생략)을 두며, 둘 사이는 md 이상 세로·그 아래 가로 헤어라인이다. 머리글의 '모두 보기'도 숨긴다. 인기 리뷰는 글(제목·본문)이 있는 리뷰만 좋아요순 3개다. 별점은 있는데 글 리뷰가 없으면 평가 블록은 그대로 두고, 그 아래를 키 큰 빈 상태 대신 낮은 한 줄 타일(`ReviewPrompt`: 왼쪽 '아직 글로 남긴 리뷰가 없습니다.' + 안내, 오른쪽 '리뷰 쓰기')로 둔다. 앨범 상세도 평점 블록이 머리에 있는 동안 리뷰 빈 상태를 같은 한 줄 타일로 쓴다. 인기 리뷰 타일 3개는 1024px 미만에서 가로로 넘기는 줄(타일 폭 84%, md부터 46%, 다음 타일이 보이게, 스냅 여백 20px · md 40px)이고 그 이상은 3열 격자다. 저장 안 된 곡의 좋아요 둥근 단추는 `aria-disabled`로 초점을 받고 이름·툴팁이 '리뷰를 남기면 좋아요를 쓸 수 있습니다', 머리 점수 줄에도 같은 안내를 둔다 → 수록곡 + 정보 2열(`minmax(0,1fr) 340px`. 수록곡이 없거나 한 곡뿐이면 정보가 전체 폭에서 `md` 이상 두 열(`gap-x-12`), Apple Music 배지는 마지막 줄과 20px. 왼쪽은 같은 앨범 수록곡으로 현재 곡을 `aria-current`와 600 검정으로 표시, 오른쪽은 정보 줄 목록과 Apple Music 링크) → 이 곡이 담긴 리스트 선반. 연결된 영상과 '이 곡이 나온 글'은 이 사이의 한 열 섹션이고, 정확한 순서는 1단계 구현 때 정해 결정 기록에 남긴다. 연결된 영상(`SongVideo`, 폭 최대 768px)은 썸네일과 64px 검정 재생 단추만 먼저 보이고 누를 때 YouTube 플레이어를 불러온다. 막히거나 재생할 수 없으면 '영상을 불러오지 못했습니다.'와 'YouTube에서 보기'를 보인다(2026-12-15). 어떤 영상인지는 이 자리가 화면 아래 200px 안으로 왔을 때 묻고(하루 검색 횟수 제한), 영상이 없거나 못 찾으면 제목째 비운다(2026-12-23).
  - 리뷰 화면(`?tab=reviews`, 별점을 고르면 `&rating=4.5`. 새로고침·공유하면 복원되고 0.5 단위가 아닌 값은 무시): '모두 보기'나 분포의 막대(md 미만은 분포 전체)로 열고, 뒤로 가기나 제목 오른쪽 '‹ 곡 정보 보기'(앨범은 '‹ 앨범 정보 보기')로 돌아온다. 글 리뷰가 0개여도 평가가 있으면 막대를 누를 수 있다(별점만 남긴 사람이 나옴, 2026-12-23). 오갈 때 본문 시작이 상단 막대 뒤로 지나가 있으면 막대 바로 아래로 맞추고, 브라우저 뒤로 가기는 보던 위치로 돌아온다. 열면 h2 '리뷰 N'(N은 `SectionHeader`의 `count`로 뮤트 500 숫자. 이름은 바로 위 머리에 있어 화면에는 빼고 읽는 이름에만 남김)에, 닫거나 뒤로 가면 열었던 '모두 보기'나 막대·분포 단추에(없으면 '평가 및 리뷰' 제목) 초점을 둔다. 아티스트 홈의 '모두 보기'도 새 기록으로 열려 뒤로 가면 보던 위치로 돌아오고, 탭을 직접 고르면 기록을 늘리지 않는다. 제목 아래에 lg 미만은 낮은 분포 카드(`RatingDistributionCard`: 평균 · 평가 수 + 막대로 별점 고르기, 헤어라인 아래 내 별점. 평가가 없으면 내 별점만)를 먼저 두고, 760px 열에 정렬 세그먼트 + 헤어라인 리뷰 목록(`ReviewRows`. 글이 있는 내 리뷰가 맨 앞, '내 리뷰' 표시). 문서 제목은 '{이름} 리뷰'. 별점 필터 중에도 보이는 제목은 '리뷰'이고 고른 별점은 알약에만 둔다(읽는 이름은 '{이름} 4.5점 리뷰'. 2026-12-23). 개수는 목록을 끝까지 받은 뒤에만 걸러진 글 리뷰 수를 붙인다(분포는 별점만 남긴 평가까지 센 수라 쓰지 않음). 필터를 바꾸거나 풀 때는 기록을 늘리지 않는다. 정렬 줄 아래에 별점만 남긴 사람 한 줄을 둔다(`RatingOnlyLine`, 2026-12-23. 별점을 고르면 그 별점, 고르지 않으면 모든 별점의 사람): 24px 아바타 + '**{이름}**님 외 **N**명이 별점만 남겼습니다 ›'. 이름은 팔로우한 사람 우선, 없으면 가장 최근 사람. 긴 이름만 말줄임하고 인원은 끝까지 보인다. 두 명부터는 줄 전체가 단추이고 누르면 '별점만 남긴 사람 N' 창(PC 480px, md 미만 바닥 시트, 10명씩 '더 보기', 최근 순, 내 줄에 검정 '나' 알약, 탈퇴한 회원은 끝에 'N명'으로만)이 열린다. 줄은 44px 아바타 + 이름, 그 아래 별과 점수 · 날짜이고, 여백은 좌우 24px(md 미만 20px)·위아래 16px, 헤어라인은 여백 안쪽까지만 긋는다. 한 명이면 화살표 없이 이름이 프로필 링크이고 끝에 '★ 4.5'로 점수를 붙인다, 탈퇴한 회원뿐이면 인원만. 불러오는 동안은 24px 자리를 지키고 실패하면 줄만 뺀다. 글 리뷰가 없으면 줄 대신 목록 자리에 h3 '별점만 남긴 사람 N'과 같은 모양의 줄을 바로 둔다(별점을 고르지 않았으면 '아직 리뷰가 없습니다' 안내 아래). 좋아요·저장·삭제 뒤에도 '더 보기'로 펼친 범위를 유지하고, 이어 받기에 실패하면 '더 보기' 자리에 '리뷰를 더 불러오지 못했습니다.'와 '다시 시도'를 둔다(앨범·아티스트도 같음).
- **앨범 상세 — 개편 구조:** 곡 상세와 같은 문법. 사이드바 없음, 수록곡이 중심.
  - 머리: '‹ 뒤로'(바로 들어왔으면 '‹ 음악') → 커버 | 형태 표시를 뗀 앨범명(Display XL) · 아티스트 링크 · '{발매 형태} · 연도 · 12곡 · 52분 · 장르'(예: 'EP · 2026 · …'. 제목 위 줄에 따로 두지 않음) · 별 + 평균 + '평가 N개' → 머리 주 '평가하기'(로그인 전 '로그인하고 평가하기', 내 평가가 있으면 '내 평가 수정') · 머리 선 '미리듣기'(미리듣기 가능한 수록곡이 있을 때, 앨범 전체 대기열) · 디깅('이 앨범에서 디깅') · 둥근 버튼 셋(리스트에 담기 · 나중에 듣기 · 동작 더 보기). 앨범에는 좋아요가 없다. '동작 더 보기'(`ActionSheet`)에는 들은 날 기록과 링크 복사 → (머리 밖 본문 맨 위) segment 탭 '홈'/'리뷰 N'.
  - 첫 화면(탭 줄 없음): 평가 및 리뷰(곡 상세와 같은 `RatingSummary`, 평가자 줄, 0개 통합 타일 문구는 '이 앨범을 들었다면…', 글 리뷰가 없으면 `ReviewPrompt`) → 수록곡 + 정보 2열(왼쪽 수록곡 `AlbumTracklist`, 디스크가 둘 이상이면 '디스크 N' 소제목. 오른쪽 340px 정보: 발매일을 알면 '발매일 2026년 11월 27일', 모르면 '발매 연도', 발매 형태, 장르, 수록곡 수, 총 재생 시간, 출처, Apple Music 링크) → 이 앨범이 담긴 리스트 → '{아티스트}의 다른 앨범' 선반(`Shelf` 6개, 그 아티스트 이름으로 낸 발매만, 정규·EP를 싱글보다 앞에. 피처링으로 걸린 남의 싱글은 뺀다. 없으면 숨김).
  - 리뷰 화면: 곡 상세와 같다. (lg 미만) 낮은 분포와 내 별점 카드 → 정렬 세그먼트 + 별점 필터 알약(검정, `RatingFilterChip`) + 별점만 남긴 사람 줄 + 헤어라인 리뷰 목록(글이 있는 내 리뷰가 맨 앞) | lg 이상 320px 옆 칸(별점 분포 필터, 내 별점).
  - 앨범 커버는 Apple CDN 주소의 크기 치환(머리 100x100 → 600x600, 선반 300x300)만 하고 자르거나 효과를 주지 않는다.
- **리뷰 상세 — 개편 구조:** 시안 없음. 기획 "리뷰 글이 주인공, 댓글은 줄 목록"을 곡 상세 머리 문법에 맞춤.
  - 머리: 리뷰한 대상의 작은 색 머리(위 Cover Head의 작은 머리). 색은 대상 커버(아티스트는 사진). 교차 출처 사진이라 색을 뽑지 못하면 연회색.
  - 본문 왼쪽(최대 720px): 순서는 언제나 별점 → 제목 → 작성자 줄 → 본문이고 없는 것은 건너뛴다. ① 제목이 있으면 별점(20px 별 + 17px/700 숫자) → 제목(h1, 28→36px/800, 화면에서 가장 큰 글자) → 작성자 줄 + 헤어라인 → 본문. ② 본문만 있으면 별점 → 작성자 줄 → 본문. ③ 별점만이면 큰 별(32px) + '4.5점'(20px/700) → 작성자 줄 → '별점만 남긴 평가입니다.'(작성자에게는 '감상을 더하면 리뷰로 쌓입니다.' + 연회색 작은 '리뷰 쓰기' 단추로 그 자리에서 평가 수정 창). ②·③의 h1은 화면에 없이 보조기기용 '{작성자}님의 {대상} 리뷰/평가'. 작성자 줄은 40px 아바타 + 이름(15px/600) · 작성일(· 수정됨) | `FollowButton`(`quiet`, 작은 크기. 본인과 탈퇴 회원에게는 없음) + `···`이고, 삭제 확인과 오류는 이 줄 바로 아래. 본문은 17px, 줄간격 1.82, 64ch. 커뮤니티 평균은 머리에만 두고 본문에 평균 대비나 작성자의 들은 날은 적지 않는다(2026-12-18) → 반응 줄과 댓글. 커뮤니티 글 상세와 같은 부품(`DetailReactions`)이다: '좋아요 N · 댓글 N'(14px 뮤트) → 위아래 1px 선 사이 좋아요 · 댓글 · 링크 복사(아이콘 + 글자, 높이 36px, 채움 없음, 켠 좋아요는 진하게) → 댓글 입력 줄이 바로 이어진다.
  - 본문 오른쪽(lg 이상 340px, 그 아래는 본문 뒤): '이 {종류}의 다른 리뷰'(작성자 48px 얼굴, '모두 보기'로 대상의 리뷰 화면. 아티스트는 리뷰 탭)와 '{작성자}의 최근 리뷰'(대상 48px 커버). 글이 있는 리뷰만 세 개씩, 묶음마다 회색 타일 하나(사이 16px, 제목 20px/700). 타일 안 줄은 선 없이 간격으로 나누고 올리면 12px 라운드의 진한 채움. 줄은 이름 · 별 + 숫자 → 리뷰 제목(600, 두 줄) → 본문(두 줄) → 좋아요 수이고, 제목과 본문은 있는 것만 보인다.
  - 댓글(`CommentSection`, 커뮤니티 글·리뷰·리스트 상세 공용. The Community Thread Rule): 회색 상자 없이 1px 선으로만 나눈다. 제목 '댓글 N'은 본문 반응 줄에 바로 이어지는 글·리뷰 상세에서는 화면 읽기에만 두고, 항목 목록 뒤에 따로 놓이는 리스트 상세만 24px/700으로 보인다(`titled`). 입력 줄은 32px 아바타 · '{작성자}님에게 댓글 남기기'(내 글과 탈퇴 회원의 글은 '댓글을 입력해 주세요') · 늘 켜진 검정 '등록'(36px, 눌림 44px. 비어 있으면 보내지 않고 입력칸으로). 한 줄로 시작해 쓰는 만큼 늘어나고 최대 240px(화면 높이의 40%까지)부터는 안에서 스크롤, 등록하면 한 줄로 돌아온다. `field-sizing`을 모르는 iOS Safari를 위해 높이를 직접 맞춘다. 여러 줄이면 '등록'은 오른쪽 아래. 여백을 눌러도 입력칸으로. 초점 테두리는 키보드로 들어왔을 때만 그 칸 안쪽에. 로그인 전에는 같은 줄에 안내 + 검정 '로그인'. 댓글은 왼쪽 32px 아바타 열, 오른쪽에 이름 · 상대 시간(일주일이 지나면 날짜) | `···`(내 댓글은 수정·삭제, 남의 댓글은 신고, 로그인 전에는 없음) → 본문 15px → 좋아요(지원하는 화면만). 삭제 확인은 본문 아래 오른쪽에 나오고, 수정은 그 자리에서 1px 선 상자('취소' · '저장', 크기 조절 손잡이 없음, 지원 브라우저에서는 글 길이만큼 화면 절반까지 늘어남)로 바뀌며 끝나면 초점이 `···`로 돌아온다. 아래에 다른 내용이 이어지는 리스트 상세만 5개까지 먼저 보이고 '댓글 더 보기'로 펼친다(`foldAt`. 댓글을 남기거나 특정 댓글 주소로 들어오면 접지 않음). 댓글이 없으면 타일 대신 가운데 한 줄 '아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.'.
  - 로딩 골격은 작은 머리 높이의 연회색 띠 + 720px 본문 골격이라 불러온 뒤 화면이 밀리지 않는다.
- **아티스트 — 개편 구조(머리만):** 머리는 곡·앨범 상세와 같은 형식(그림 | 이름 · 메타 · 별점 · 버튼 줄)이다. 배경 사진이 있으면 사진을 상단 막대 밑부터 깔고, 없으면 `CoverHead`(아티스트 사진 → 대표 앨범 커버 → 연회색에서 색)다. 이전의 사진 위 흰 '뒤로' 줄과 '밝은 바탕 머리'는 없다. 그 아래 머리 밖 segment 탭 홈 / 앨범 / 공연 / 리뷰 N(주소 `?tab=albums|concerts|reviews`, 다른 화면에 다녀와도 탭 유지). 섹션 제목은 24/700. 홈은 인기 곡(iTunes 대표곡 순 상위 5곡, 흰 바탕 헤어라인 `TrackRow` 줄 목록. 더 있으면 제목 오른쪽 '전체 보기 ›'가 인기 곡 전체 화면으로. 곡이 없고 앨범이 있으면 낮은 한 줄 `ReviewPrompt` '앨범 보기') → 공연 중·예정 공연이 있으면 '다가오는 공연' ConcertRow 최대 3개(헤어라인 줄 목록, 제목 화살표는 공연 탭) → '앨범'·'싱글 및 EP' 선반(`Shelf` md 4열 · lg 3열(넷째는 숨김) · xl 4열, 4장씩, `CoverCard` 제목과 '앨범 · 2024'(이름 끝 ' - Single'·' - EP'는 떼고 '싱글'·'EP'로 표시), 제목 화살표는 앨범 탭) → 인기 리뷰(글 있는 리뷰 좋아요순 5개, lg 미만은 3개. 하나도 없으면 낮은 한 줄 `ReviewPrompt` '리뷰 쓰기') → '이 아티스트가 담긴 리스트'(그 아티스트나 아티스트의 곡·앨범이 담긴 공개 리스트 최대 3개, `ListRow`, 없으면 숨김) 순서다(2026-12-18). 앨범 탭은 카드 상자 없는 격자(2 → sm 3 → md 4 → lg 3 → xl 4열)에 전부. 공연 탭은 '다가오는 공연' 포스터 격자(2 → sm 3 → xl 4열, 카드의 아티스트 줄 없음) + KOPIS 출처 → '지난 세트리스트'('총 N개', SetlistRow 20개씩, Secondary '더 보기', '{아티스트} setlists on setlist.fm'). 서버에 setlist.fm 키가 없거나 아티스트의 MusicBrainz ID를 모르면 세트리스트 구역을 숨긴다. 오른쪽 320px 사이드('내 별점' 타일 `MyRating` · '정보' 카드 · 비슷한 아티스트)는 탭과 상관없이 그대로이고, 동작은 모두 머리 버튼 줄에 있다. lg 미만 홈은 내 별점 → 인기 곡 → 공연·선반·인기 리뷰·담긴 리스트 → 정보 → 비슷한 아티스트 순서다. 이때 내 별점은 60px 한 줄 타일(왼쪽 이름 | 오른쪽 별)이고, 평가한 뒤에는 이름 밑에 작은 '삭제'만 더해 높이가 그대로다(2026-12-18). 리뷰 탭은 곡·앨범 리뷰 화면과 같은 별점 필터(`&rating=4.5`)와, lg 미만은 같은 분포·내 별점 카드를 쓴다. 홈의 정보 카드 막대를 누르면 새 기록으로 리뷰 탭이 열리고, 앨범·공연 탭에서는 탭을 고를 때처럼 기록을 바꿔 연다. 다른 탭으로 옮기면 주소의 별점을 지운다(2026-12-18).
- **아티스트 인기 곡 전체(`/artists/{iTunes 아티스트 ID}/songs`):** 애플 뮤직 Top Songs처럼 커버로 시작하는 1200px 한 열. 옆 칸은 없다.
  - 머리: 흰 머리(`PageHead`). 뒤로 줄 없이 h1 '{아티스트}의 인기 곡'(24px)의 이름이 아티스트 화면 링크(hover 밑줄, 세트리스트 상세와 같은 방식) → 정렬. 여백은 `PageHead` 기본값이다.
  - 정렬: `SegmentedControl` '인기순 · 평점 높은 순'(평가 없는 곡은 맨 뒤) 하나만. 주소(`?sort=rating`)에 남고 인기순은 빠진다. 평가된 곡이 없으면 그리지 않는다. 검색·앨범·평가 필터는 두지 않는다.
  - 줄(`ArtistSongRow`, 최소 60px): 44px 커버 | 곡명(600) | 앨범(링크) · 연도(14px 뮤트) | 별 + 평균(평가 있는 곡만) | 길이 | ⋯. md 미만은 곡명 아래에 앨범(줄 링크에 덮여 눌리지 않으므로 글자) · 연도, 길이는 뺀다. 번호는 없다. 줄 전체가 곡 링크다.
  - hover: 줄 전체 `#f5f5f7` 채움(10px 라운드, 좌우 8px 바깥까지)이고 그 줄의 위아래 선은 감춘다. 커버 위에는 반투명 검정 막 + 흰 ▶(`PlayButton variant="cover"`). 터치 기기는 막 없이 24px 원 ▶만 늘 보인다. 누르면 지금 보이는 순서대로 이어 듣는다.
  - ⋯(`RoundButton tone="plain"`)은 `ActionSheet`: 평가하기 · 리스트에 담기 · 나중에 듣기. 평가하기는 화면을 옮기지 않고 평가 창(`MusicReviewDialog`)을 연다.
- **세트리스트 상세:** 840px 틀(안쪽 760px) 한 열. 뒤로 줄 없이 `PageHead`(h1 '{아티스트} 세트리스트', 24px/700). 아티스트 이름은 그 아티스트의 공연 탭 링크(올리면 밑줄, 인기 곡 전체 화면과 같은 규칙). 제목 아래 달력(날짜 600) · 핀('공연장, 도시, 국가') · 경로 아이콘('투어 {이름}') 줄 → '곡 N개 · 녹음 재생 M개'(14px, 곡이 없으면 숨김) → setlist.fm 메모(상자 없는 뮤트 글) → 세트마다 20px/700 소제목('세트 1 · {원문 이름}', '본 공연', '앙코르 N')과 곡 행 → '{아티스트} setlist on setlist.fm', 미리듣기가 있으면 오른쪽에 '미리듣기 제공: iTunes'. 형식이 틀리거나 없는 ID는 404 화면, 호출 제한·일시 오류는 인라인 오류와 '다시 시도'.
- **커뮤니티(`/community`):** 회색 상자 없이 흰 바탕과 1px 선으로 짠 스레드형 피드(The Community Thread Rule). 974px 틀 안에 610px 피드 열 | 260px 오른쪽 칸(lg 이상, 상단 80px 고정). lg 미만은 가운데 610px 한 열이고 오른쪽 칸은 없다. 예전 목록 주소 `/board`는 `/community`로 보내고, 글 상세·글쓰기는 `/board/:id`·`/board/write` 그대로.
  - 머리: 1px 선 하나 위에 h1 '커뮤니티'(24px/800)와 밑줄 탭(`Tabs tight`: 최신 | 인기, 밑줄은 글자 폭)이 나란히 앉는다. 768px 미만은 h1을 화면 읽기에만 두고, 탭 줄 오른쪽 끝에 검정 '글쓰기'(36px). 정렬을 바꾸면 맨 위에서 다시 시작하고 세션 동안 유지.
  - 글쓰기(`InlineComposer`): 아래 선만 있는 줄. 접힌 줄(768px 이상)은 36px 아바타 · '지금 무엇을 듣고 계신가요?' · '곡 첨부' 아이콘 · 검정 '글쓰기'이고 줄 어디를 눌러도 펼쳐진다. 768px 미만은 접힌 줄을 두지 않고 탭 줄의 '글쓰기'가 펼치며, 접히면 그 단추로 초점이 돌아온다. 펼치면 300ms로 제목(16px/700) · 1px 선 · 본문 · 도구줄('곡 첨부' | '취소' · '올리기')이 나오고 처음에는 제목으로 초점. 접힌 줄의 '곡 첨부'는 펼치면서 곡 찾기 창까지 열고, 닫히면 비어 있는 첫 칸으로 초점을 옮긴다. 첨부한 곡은 피드와 같은 카드(`MusicEmbed`). 입력칸(`CANVAS_FIELD_CLASS`)은 누르면 커서만, 키보드로 옮기면 그 칸에만 안쪽 2px 외곽선. '올리기'는 늘 켜 두고, 빈 칸이 있으면 보내지 않고 그 칸으로 초점을 옮겨 빨간 자리 문구로 안내한다. 제목이 비었으면 제목 줄을 `shake()`. 본문이 비었을 때 제목의 Enter는 본문으로 이동한다. 로그인 전에는 모두 로그인으로. 곡 찾기 창(`PickDialog`)의 검색칸은 회색 면(12px 라운드)에 아이콘 + 입력칸, 포커스는 면의 2px 잉크 고리.
  - 글(`FeedPost`): 왼쪽 36px 아바타 열(댓글이 있으면 아바타 아래로 1.5px 선) | 오른쪽에 이름(14px/700) · 상대 시간(14px)(· 인기), 끝에 `···`('게시글 메뉴') → 제목 15px/700 → 본문 15px/1.55 세 줄(접힌 동안만 문단 사이 빈 줄 생략, '더 보기') → 본문에 적힌 첫 YouTube 영상(`SongVideo`, 최대 390px, 12px 라운드. 누르기 전에는 미리 보기 그림만) → 첨부 곡 카드(`MusicEmbed`: 최대 390px, 1px 선 흰 카드 12px 라운드, 그림자 없는 44px 커버 · 곡 15px/600 · '아티스트 · 곡' 14px · 36px 검정 미리듣기(`PlayButton solid`)) → 좋아요 · 댓글 · 링크 복사(`ReactionRow`, 리뷰 목록과 공용). 글 사이는 헤어라인(768px 미만은 화면 끝까지), 올려도 바탕은 그대로. 빈 곳은 글 상세로, 수정은 그 자리에서(글쓰기와 같은 칸과 도구줄. 첨부 곡도 바꾸거나 뺌). 끝에서 800px 앞에 다음 쪽을 이어 받음.
  - 글 속 주소(`LinkedText`): 커뮤니티 글, 댓글, 리뷰 본문에서 `http(s)://`·`www.`로 시작하는 주소만 새 창 링크로 바꾼다. 글자색은 본문 그대로, 1px 뮤트 밑줄(올리면 2px). 붙여 쓴 조사와 문장 부호는 주소에서 뺀다. 영상으로 보이는 주소도 본문에 그대로 둔다. 영상과 미리듣기는 나중에 튼 쪽만 소리가 난다.
  - 오른쪽 칸(`CommunitySidebar`): 상자 없이 14px/700 제목과 줄만, 묶음 사이에 1px 선. '요즘 많이 언급된 곡'(옆에 '최근 30일', 줄 오른쪽에 '글 N'. `GET /api/board/popular-songs`: 두 명 이상이 첨부한 곡)이 비거나 실패하면 추천 곡(또는 인기 곡)으로 채운다. 아래는 '인기 리스트' 3개. 커버 36px, 올리면 ▶ 미리듣기.
- **글 상세:** 상자 없는 가운데 620px 한 열(The Community Thread Rule). '← 커뮤니티'(누르면 이전 화면) → 작성자 줄(40px 아바타 · 이름 15px/700 · 상대 시간 | `FollowButton emphasis="line"`(팔로우 검정, 팔로잉 흰 바탕 + 1px 선. 본인과 탈퇴 회원에게는 없음) · `···`) → 제목 20px/800 → 본문 16px/1.7 → 본문에 적힌 첫 YouTube 영상(열 전체 폭, 14px 라운드) → 첨부 곡(`MusicEmbed` `lg`: 최대 440px, 14px 라운드, 56px 커버. 재생 중에는 카드 아래 선을 따라 재생 위치) → 날짜 · 좋아요 N · 댓글 N(14px 뮤트) → 위아래 1px 선 사이 좋아요 · 댓글 · 링크 복사(아이콘 + 글자, 숫자는 바로 위 줄에만. `DetailReactions`) → 댓글 입력과 댓글(`CommentSection`, 위 리뷰 상세의 '댓글' 항목). 일주일이 지난 글은 작성자 줄의 시간을 빼 아래 날짜와 겹치지 않게 한다. 수정은 그 자리에서 글쓰기와 같은 칸으로 바뀐다.
  - 반응 줄의 '댓글'을 누르면 입력칸으로 초점, 로그인 전이라 칸이 없으면 댓글 자리로 이동(리뷰 상세도 같음).
- **글쓰기(`/board/write`):** 내비 아래 56px 작성 바('커뮤니티' · '새 글' · 작은 Primary '게시' 36px 14px/600, 게시 단추는 이것 하나) → 종이·테두리 없이 흰 바탕의 760px 열에 바로 씀(첨부 곡 줄 → 제목 28 / md 36px/800, 여러 줄로 늘어나고 Enter는 본문으로 → 본문 17px/1.82). 커뮤니티 화면들과 달리 긴 글을 쓰는 종이라 글자가 크다. 입력칸은 테두리·고리 없이 커서만, 빈 곳을 눌러도 본문으로. 화면 아래에 붙는 전체 폭 도구줄('곡 첨부' | 데스크톱은 단축키 안내). 곡 분류 탭은 없고 곡 첨부는 선택이다. 세로 500px 이하에서는 도구줄을 본문 끝에 두고 빈 본문은 네 줄 높이로 시작해 곡 첨부까지 한 화면에 보인다.
- **리스트 탐색:** 흰 머리 아래 한 열이다.
  - 머리: h1('인기 리스트'/'최근 리스트') + 오른쪽 Primary '+ 리스트 만들기', 제목 아래 정렬 세그먼트(인기순 · 최신순, URL `?sort=recent`).
  - 목록: 1200px 전체의 헤어라인 줄(`ListRow`) → '더 보기'. md부터 바짝 겹친 커버 최대 4장(칸 폭 132px 고정, 커버 수와 상관없이 제목이 같은 세로선에서 시작) | 제목(20px/700, 줄 높이 1.35, 두 줄) · 6px 아래 설명(15px 뮤트, 줄 높이 1.65, 최대 38em, 두 줄 말줄임, 펼침 없음. 적은 줄바꿈은 살리고 빈 줄은 줄바꿈 하나로 합침) · 10px 아래 24px 아바타 + 작성자(500) · '항목 N개'와 '순위 리스트' | 좋아요·댓글 수. 휴대폰은 커버 5장이 줄 폭을 다섯 칸으로 채우고(끝 장이 잘리지 않음) → 제목·설명 → 작성자와 반응 한 줄. 반응 줄의 댓글 아이콘은 모든 화면에서 둥근 말풍선(`MessageCircle`)이다.
- **회원(`/members`):** 흰 머리(검색칸 + 정렬 알약) 아래 1200px.
  - 로그인하면 검색·정렬을 고르지 않은 첫 쪽 맨 위에만 '팔로우할 만한 회원' 헤어라인 줄 셋(`FollowSuggestions`: 48px 아바타 · 이름과 추천 이유 · 최근 평가한 곡 커버 44px 최대 3장 · 팔로우. sm 미만은 커버 없음), 그 아래 정렬 이름을 제목으로 회원 줄이 온다. 홈의 빈 타임라인도 같은 추천 줄을 쓴다. 온보딩은 같은 추천 이유를 2열 카드로 보인다.
  - 회원 줄(`MemberRow`): md부터 48px 아바타 | 이름 + 소개글 한 줄 | 취향 일치 %(있을 때, 잉크) + 장르 | 활동 두 줄(정렬 기준이 된 숫자를 잉크 600으로 위에. 활발한 순은 '최근 30일 리뷰 N' 아래 '누적 M · 팔로워 K') | 팔로우(내 줄은 같은 크기의 회색 '나' 배지). 휴대폰은 이름 · 활동 한 줄 · 취향 한 줄. 줄 전체가 프로필 링크이고 이름과 팔로우만 위층.
  - 정렬 설명은 '취향이 비슷한 순'에만 둔다(나오는 조건이 있어서). 나머지는 앞세운 숫자가 기준을 알린다.
- **프로필 평가 수·리뷰 탭(2026-12-15):** 머리 통계의 '평가'는 별점만 남긴 평가까지 센 수이고 누르면 그 회원의 평가 기록(`/users/:id/history`)으로 가는 링크다. 아래 '리뷰' 탭은 글 있는 리뷰만 세고 보여 준다. 별점만 남긴 평가뿐이면 빈 상태가 '평가 기록 보기'로 이어진다. 평가 기록으로 가는 섹션 링크는 최근 활동의 '평가 기록 모두 보기 ›' 하나다(최근 평가 미리보기 → 전체 펼치기). '평점'은 평균·분포 요약 차트라 머리에 링크를 두지 않아 그래프에 시선이 모인다(2026-12-15, 잠깐 두었다가 뺌).
- **평가 기록(`/users/:id/history`, 별점만 남긴 평가까지 전부):** 흰 머리 + 1200px. 제목 위 뒤로 줄('‹ {회원 이름}', 내 기록이면 '‹ 내 프로필')은 들어온 경로와 관계없이 그 회원 프로필로 간다. 프로필의 하위 화면이라 이전 기록이 아니라 상위 화면으로 가는 계층 뒤로가기(SEED Top Navigation의 History/Hierarchy Back 구분). `PageHead`·`BrowseLayout`의 `top` 자리를 쓰고, 이때 머리 위 여백은 20/24px에서 12/16px로 줄어든다. 제목은 링크가 아닌 글자로 '{회원 이름}님의 평가 기록', 내 기록이면 '내 평가 기록'(문서 제목도 같음). 줄의 접근 이름은 종류·제목·아티스트·날짜·별점이고 리뷰 글 앞 200자는 설명(`aria-describedby`)으로 읽는다.
  - 조건 줄: 종류 세그먼트(전체 · 곡 · 앨범 · 아티스트, sm 미만 전폭) → 정렬 알약.
  - 최근 평가순은 달마다 14px/600 뮤트 제목('2026년 12월')으로 묶고, 날짜 칸은 일 + 요일이며 같은 날의 둘째 줄부터 비우고 그 사이에는 선도 긋지 않는다. 별점순은 묶지 않고 줄마다 일 + 월(올해가 아니면 '24.11').
  - 줄: 날짜(테두리 없이 일 17px/600 + 14px 뮤트) | 커버 52px | 제목 + '아티스트 · 곡/앨범' | 리뷰 글(제목이 있으면 제목·본문 한 줄씩, 없으면 본문 두 줄) | 작은 별. 휴대폰은 별점이 셋째 줄로 내려가고 리뷰 글은 아이콘으로만 알린다. 줄 전체가 리뷰 상세 링크.
- **리스트 상세 — 개편 구조(머리만):** 머리 아래 본문은 1200px 한 열이다(항목 → 댓글 → 작성자의 다른 리스트). 다른 리스트가 있든 없든 커버 크기가 같다. 'I'm feeling lucky'와 리액션 스티커는 두지 않는다.
  - 머리 우선순위: R2 커스텀 배너가 있으면 '← 리스트' 줄 아래 1200px 안 16:5 배너(18px 라운드, 최대 280px)를 그대로 보여 주고, 그 아래 글은 흰 머리다(색 머리 없음). 배너가 없을 때만 작은 색 머리(`DetailCoverHead compact`, 첫 항목 커버 색 → 연회색)이고, 왼쪽 대표 커버(96px, md 160px, lg 200px. 항목 4개 이상은 2×2 모자이크, 1~3개는 첫 커버, 0개는 옅은 음표 자리)를 머리 안에 둔다. 설명이 있어 글 묶음이 길어지므로 커버는 위 정렬이다. 이전의 흰 판과 첫 커버 8% 색 번짐은 없어진다. 머리 글은 22→40px/700 h1(md부터 글자 윗부분이 커버 위 끝과 맞게 4px 위로) → 32px 아바타 + '작성자 · 날짜 업데이트 · 항목 N개' 한 줄(md 미만은 작성자 / 날짜·개수 두 줄) → '순위 리스트 · 비공개' 표시 → 설명(16→17px/500, 줄 높이 1.7→1.75, 최대 36em, 줄바꿈 유지, 3줄 말줄임 + 더 보기) → 동작 줄. 배너가 있는 흰 머리도 순서와 글자가 같다. 모바일은 커버 옆에 제목·작성자, 설명과 동작은 그 아래 전체 폭이다(`extra`). 통계 상자는 두지 않고, 좋아요 수는 동작 단추에, 댓글 수는 댓글 제목에만 한 번씩 보인다.
  - 머리 아래(32/40px): 상자 없는 항목 막대 → 격자 또는 목록(30개씩, 한 페이지면 페이지 이동 숨김) → 댓글 → 다른 리스트. 처음에는 늘 격자로 열린다. 순위 리스트를 리스트 순서로 볼 때만 커버 왼쪽 위에 반투명 검정 번호 배지(밝은 커버에서도 읽힘)를 두고, 커버 오른쪽 아래 미리듣기 단추는 마우스를 올렸을 때·초점·재생 중에만 보인다(터치 기기는 늘 보임. 밝은 커버에서도 경계가 보이도록 검정 10% 1px 테두리와 옅은 그림자). 막대는 모든 폭에서 `ListToolbar` 한 줄이고 필터 시트는 없다.
  - 관리 동작: 모든 폭에서 '← 리스트' 줄 오른쪽 끝 `···` 메뉴 하나다. 작성자는 수정·삭제, 다른 회원은 신고, 로그인 전에는 없다. 삭제 확인 중에는 그 자리에 확인 줄이 뜬다.
  - 동작 줄(머리 안, 모든 폭): 좋아요 알약('♡ 좋아요 N', 눌렀으면 머리 주, 아니면 머리 선, `aria-pressed`) · 링크 복사 둥근 단추(lg 이상, 공유 API가 없으면 모든 폭) · 공유 둥근 단추(공유 API가 있는 lg 미만). 오른쪽 `ActionList`는 없다.
  - 맨 아래: '{작성자}의 다른 리스트 >'(`ListRow` 최대 3개, 화살표는 작성자 프로필의 리스트 탭. 없으면 섹션째 숨김). 목록 보기(`ItemRows`)도 흰 바탕 + 위아래·줄 사이 헤어라인이다. **리스트 편집기:** 1200px · 거터 20/40px. '← 리스트' 고스트 단추 바로 아래 28px h1(위 16px), 24px 아래에 lg 이상 `minmax(0,1fr) | 360px` 2열(열 간격 24px).
- **리스트 만들기·편집(`/lists/new`, `/lists/:id/edit`):** 상자 없이 흰 바탕의 두 열(lg 이상 `minmax(0,1fr) 340px`, 사이 56px). 입력칸은 모두 공용 입력 모양(테두리 없는 회색 면 12px 라운드, 포커스는 2px 잉크 고리, 오류는 빨간 고리).
  - 왼쪽: '음악 N/100' + 음악 담기 칸(회색 면, 누르면 다중 선택 검색) + 흰 바탕 헤어라인 줄 목록(위아래·줄 사이 선, 좌우 여백 없음). 줄은 왼쪽 레일(끌기 손잡이(마우스 기기) · 순위)과 그 오른쪽 한 축(48px 그림 · 제목/'아티스트 · 종류' · 위로·아래로·빼기, 그 아래 메모)으로 나뉘어 메모가 그림 왼쪽 끝에서 시작. 그림에는 흰 커버 윤곽용 안쪽 고리(`ring-black/[0.08]`)를 한 겹 더 얹음. 메모가 없는 줄은 '한 줄 메모 추가'(+ 아이콘) 글자 단추만, 누르거나 메모가 있으면 한 줄짜리 회색 입력칸(글 길이만큼 늘어남). 휴대폰(<sm)은 메모(또는 메모 추가)와 위로·아래로·빼기가 둘째 줄을 나눠 씀. 비어 있으면 위아래 선 사이 한 문장 안내.
  - 오른쪽: '정보' 제목 아래 12px에서 왼쪽 음악 담기 칸과 같은 높이로 시작, 상자 없이 배너 → 제목·설명(설명 칸은 글 길이만큼, 크기 조절 손잡이 없음) → 설정 세 줄 → 전폭 저장. 설정은 위아래·줄 사이 헤어라인 1열(48px 줄, 왼쪽 이름 + '?' 말풍선, 오른쪽 46×28 스위치(공용 `Switch`, 단축키 창도 사용): 꺼짐 `--mb-fill-deep`, 켜짐 검정, 흰 손잡이 lead 스프링). 말풍선은 그 줄 바로 위에 줄 폭으로.
  - 1024px 이상은 정보 칸을 `sticky`로 고정(top `min(5rem, 100dvh - 플레이어 높이 - 칸 높이 - 1rem)`). 칸이 화면보다 길면 위로 당겨 저장이 화면 안에 남음.
  - 1024px 미만은 제목 아래 세그먼트 탭('음악 N' | '정보')으로 두 칸 중 하나만 보임. 저장은 위 고정 막대가 어느 탭에서나 맡고, 제목 없이 저장하면 정보 탭으로 옮겨 제목에 초점. 저장 실패와 '음악을 담아 주세요.' 안내는 이 막대 안, 단추 줄 아래에 나와 어느 탭에서나 보인다(1024px 이상은 저장 단추 위). 저장 단추는 빈 양식에서도 켜 두고, 음악이 비면 음악 탭의 담기 칸으로 초점. 둘 다 비면 음악부터.
  - 배너(`ListBannerPicker`): 16:9 점선 칸(이미지 아이콘 · '배너 이미지 선택' · '끌어다 놓거나 눌러서 고르기 · 5MB 이하'). 끌어 오는 동안 강조색(검정) 테두리와 `accent-soft` 바탕. 고르면 칸을 꽉 채운 `object-cover` 미리보기와, 포인터를 올리거나 초점이 오면(터치 기기는 늘) 40% 검정 덮개 위 '변경'·'삭제' 흰 단추. 이미지가 아니거나 5MB를 넘으면 칸 아래 오류 문구. 저장 시 Cloudflare R2 업로드/삭제 API(`/api/lists/{id}/banner`)와 연동되어 리스트 상세 상단에 배너를 표시한다.
  - 설정 설명은 이름 옆 18px `CircleHelp` 단추의 말풍선(잉크 바탕 14px 흰 글자, 설정 묶음 위에 칸 폭으로 뜸)으로만 보이고 스위치의 `aria-describedby`로 읽힌다. 말풍선은 마우스를 올리거나 초점이 오면 열리고, 말풍선 위로 포인터를 옮겨도 유지되며(단추에서 벗어난 뒤 300ms 여유), 어느 상태든 Esc로 닫힌다(WCAG 1.4.13). 한 번에 하나만 열린다. 터치는 초점으로만 여닫는다.
  - 제목·설명칸: 회색 면 입력칸(`SOFT_FIELD_CLASS`: 12px 라운드, `surface-2` 바탕, 초점은 2px 잉크 고리). 제목이 비었는데 저장하면 위험색 고리. 저장하지 않고 나가면 확인 대화상자.
- **디깅(`/dig`, `/dig/weekly`, `/dig/saved`):** 1장씩 카드 스와이프·키보드(`←` 넘기기, `↑` 평가, `→` 담기, `Z` 되돌리기)로 취향 기반 추천 곡을 탐색하는 화면. 카드마다 추천 근거(비슷한 아티스트, 친구·취향 이웃, 리스트 링크 등)와 30초 미리듣기 재생 바를 제공하며, 모바일 하단 액션 바를 통해 한 손 조작을 지원한다. 주간 디깅(`/dig/weekly`)은 이번 주 추천 묶음을 요약·재청취할 수 있고, 담은 곡(`/dig/saved`)은 저장한 곡을 모아 평가·관리한다. 화면과 재생은 저장을 기다리지 않고 바로 넘어가며, 저장은 누른 순서대로 하나씩 보낸다(`feedbackQueue`).
  - 바탕(`.mb-dig-backdrop`): 카드를 넘기는 동안 화면 전체와 상단 막대를 지금 카드 커버 색(The Muted Cover Rule과 무채색 폴백 그대로)으로 칠하고, 카드를 넘길 때 450ms(`--mb-ease-enter`, 넘침 없음. 막대도 같은 속도)로 전환한다. 줄인 모션에서는 즉시 바뀐다. 바탕 위 탭·글자·버튼은 The Contrast Flip Rule을 따르고, 카드와 그 안에서 열리는 창은 원래 색(흰 면 + 검정 글자 + 노란 별)이다. 겹친 흰 카드끼리 구분되도록 카드에만 검정 8% 1px 고리를 둔다(18px 라운드, 그림자 없음). 다음 카드 색은 미리 계산하고, 아직 모르면 앞 카드 색을 유지한다. 시작 전에도 첫 곡 커버 색을 깔고(2026-12-15), 결과·담은 곡·빈 상태·오류 화면만 흰 바탕이다.
  - 넘기기(2026-12-17): 앞 카드는 끄는 만큼 옆으로 가며 최대 12° 기울고, 뒤 두 장은 끈 만큼 한 칸 앞자리로 다가온다. 끄는 쪽 반대편 위에 랜딩과 같은 알약(담기는 채운 검정, 넘기기는 흰 바탕 + 검정 15% 테두리)이 진행률 15%부터 나타나고, 넘기기로 정해지면 100%가 된다. 카드 둘레 테두리는 쓰지 않는다. 손을 놓으면 그 속도를 이어받아 160~260ms에 거의 일정한 속도로 나간다(단추·키는 200ms `--mb-ease-exit`). 떠나는 카드는 새로 그리지 않고 커버·재생 줄·시간을 놓는 순간 그대로 두며, 연달아 넘기면 여러 장이 겹쳐 나간다. 세 번째 카드의 커버만 그림자를 뺀다. 줄인 모션에서는 퇴장 없이 바로 바뀐다.
  - 저장 실패: 연결 오류와 5xx는 0.5초 뒤 한 번 더 보내고, 그래도 안 되면 카드로 돌아가지 않고 이번 판의 담은 곡·요약에서 빼며 곡 이름으로 알린다('봄날을 담지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.', 40자를 넘는 제목은 '… 곡을'). 이 알림은 다음 판단으로 걷히지 않고 여러 곡이면 하나씩 이어서 보이며, 평가 창이 열려 있으면 닫은 뒤에 보인다. 되돌리기는 누를 때마다 한 장씩 이번에 넘긴 첫 곡까지 돌아가되 별점을 준 곡 앞에서 멈추고, 실패하면 '봄날을 되돌리지 못했습니다. 다시 담거나 넘겨 주세요.'로 알린다. 다음 판·이번 주 묶음·담은 곡 목록은 남은 저장이 끝난 뒤에 조회한다.
  - 위 줄 왼쪽 한 자리(높이 32px 고정): 담은 곡이 있으면 '담은 곡 2'와 24px 커버 최대 세 장(네 번째부터는 가장 오래된 칸에 바꿔 넣어 밀리지 않음, 새 커버만 200ms `--mb-ease-enter`로 0.6배에서 커짐, 줄인 모션은 즉시), 터치 기기나 휴대폰 폭(768px 미만)에서 첫 카드면 '← 밀어서 넘기기 · 담기 →'(lucide 화살표), 그 밖에는 조건 이름. 데스크톱은 단축키 줄이 있어 방향 안내를 두지 않는다. 담김은 화면의 낭독 안내가 읽으므로 이 자리에는 라이브 영역이 없다.
  - 다음 곡 미리 받기: 지금 곡이 재생되고 끝까지 받은 뒤 다음 한 곡만 브라우저 캐시에 받아 둔다(`usePreviewPrefetch`, 약 1MB). 데이터 절약 모드에서는 받지 않고, 화면을 떠나면 중단한다.
  - 시작 전(2026-12-15, R10-F2·F17): 회색 패널이나 카드 미리 보기 대신 400px 한 열 위쪽에 고른 곡 커버 다섯 장을 부채꼴(`.mb-dig-fan`)로 펼친다. 첫 곡이 가운데 맨 앞이고 다음 곡부터 왼쪽·오른쪽으로 번갈아 바깥 칸, 바깥 칸일수록 처지며 7°씩 기운다(커버 108px, 폭 374px 이하이거나 높이 760px 이하 휴대폰은 96px, 768px 이상 132px. 그림자는 `CoverArt` 기본). 맨 바깥 커버의 아래 모서리가 부채꼴 상자 바닥에 닿게 띄워 아래 제목과 겹치지 않는다. 그 아래 준비 문장 h2(24px/700, 예: '오늘 디깅 6곡을 준비했습니다.') → '내 취향 / 직접 고르기'와 직접 고르기의 장르·친숙도 → 검정 '디깅 시작'(48px, 이번 주를 듣다 말았으면 '이어서 듣기') → '한 곡씩 30초 들으며 넘기거나, 평가하거나, 담을 수 있습니다.'(터치 기기와 휴대폰 폭은 '한 곡씩 30초 듣습니다. 카드를 왼쪽으로 밀면 넘기고, 오른쪽으로 밀면 담습니다.')·'좋아하는 곡에 별점을 남길수록 디깅이 내 취향에 가까워집니다.'(아티스트에서 시작했거나 직접 고르기면 생략)·주간·대체 근거 안내·데스크톱 단축키 줄 순이고 글은 왼쪽 정렬. 설명을 단추 아래에 두어 직접 고르기를 펼쳐도 390×844·360×740에서 시작 단추가 한 화면에 든다. 시작하면 부채꼴 자리에 카드 더미가 흐려졌다 나타나고(`mb-fade-in`), 다 들으면 흰 바탕 요약으로 끝난다(부채꼴 → 한 장씩 → 요약). 세로 500px 이하에서는 커버 60px 부채꼴을 준비 문장 왼쪽에 두어 시작 단추까지 첫 화면에 든다.
  - 밀기 안내(2026-12-18 사용자 결정, `useSwipeHint`): 터치 기기나 휴대폰 폭에서 디깅 카드를 처음 볼 때, 카드가 나타나고 0.6초 뒤 앞 카드가 오른쪽 40px(2.8°) → 왼쪽 40px → 제자리로 한 번 움직인다(1.8초, `cubic-bezier(0.45, 0, 0.55, 1)`. 양 끝에서 멈춰 세우지 않고 시계추처럼 느려졌다 돌아옴). 직접 밀 때와 같은 '담기'·'넘기기' 알약이 나타나고 뒤 카드도 그만큼 다가온다. 카드를 가리는 막이나 글자는 얹지 않는다. 화면을 누르거나 키를 치면 바로 멈추고 평소 스프링으로 제자리에 돌아온다. 본 기록은 이 기기(브라우저)에만 남기고, 움직임 줄이기 설정이면 보여 주지 않는다.
  - 이어 듣기(2026-12-18): 오늘 탭에서 마지막에 하던 한 판(카드·순번·판단)을 이 브라우저 탭에서 그날만 기억한다(`digResume`, 주간은 서버가 기억). 하단 메뉴·탭처럼 조건 없는 `/dig`로 들어오면 하던 판의 주소로 바꾸고, 시작 전 화면에 듣던 카드부터 부채꼴로 펼쳐 'Red Hot Chili Peppers와 비슷한 아티스트 · 5 / 12'와 검정 '이어서 듣기', Secondary '내 취향으로 새로 디깅'(아티스트에서 시작하지 않은 판은 '새로 디깅하기')을 둔다. 소리는 누른 뒤에만 난다. 다 넘기거나, 새로 받거나, 조건을 바꾸거나, 로그아웃하면 잊는다.
  - 판단 줄(2026-12-18): 휴대폰은 둘째 줄이 떠 있는 하단 메뉴에 가리므로 되돌리기를 넘기기 왼쪽의 44px 아이콘으로 올려 네 단추를 한 줄에 둔다(초점 순서는 판단 단추 뒤). 카드 커버는 화면 높이에 맞춰 96px까지 줄어 높이 640px에서도 이 줄이 메뉴에 가리지 않는다. 768px 이상은 지금처럼 둘째 줄의 글자 단추다.
  - 조건 고르기(R10-F17): '내 취향 / 직접 고르기'와 장르·친숙도 도구는 접지 않고 시작 전 화면에 바로 둔다. 조건을 바꾸면 세션 화면을 새로 만들지 않고 같은 자리에서 새 묶음을 받는다. 받는 동안 이전 부채꼴·문장을 50%로 흐리고(`aria-busy`) 시작 단추 자리에 '곡을 불러오고 있습니다.'를 두며, 새 묶음이 오면 부채꼴이 10px 아래에서 올라오며 나타난다(360ms `--mb-ease-enter`, 줄인 모션은 즉시). 불러오는 중·빈 상태·오류도 같은 틀이라 고른 칩의 초점이 남는다. 재생 중 위 줄 '조건 바꾸기'는 멈추고 이 화면으로, 결과 화면 아래 '조건 바꾸기'(고스트)는 미리 받은 다음 판으로 이 화면에 돌아온다. 탭은 '오늘 · 이번 주 · 담은 곡'(페이지 이름 '디깅'과 첫 탭 이름이 겹치지 않게). 새 묶음은 첫 곡 커버 색까지 계산한 뒤(상한 120ms) 보여 부채꼴과 바탕색이 같이 바뀌고, 이때 바탕·상단 막대 전환은 200ms다(`data-quick`). 디깅 방식·친숙도의 고른 칸은 장르 칩의 선택 상태와 같은 색이다.
  - 로그인 전 소개: 같은 틀에 지금 인기 곡 다섯 장을 부채꼴로 펼치고 '모르는 곡을 30초씩 들어 보세요', 추천 방식 설명, '로그인하고 시작하기' 순. 커버는 장식(`aria-hidden`)이라 따로 설명하지 않는다. 인기 곡을 못 받으면 부채꼴 없이 문장과 로그인 단추만.
  - 배치: 탭(3등분)·카드·결과·담은 곡이 가운데 400px 한 열로 좌우 끝선이 같다. 다 들은 뒤의 결과와 담은 곡은 회색 타일 없이 제목 글 + 1px 헤어라인 줄 목록이다.
- **오류 경계·대화상자·모바일 하단 내비:** 전역 `ErrorBoundary`가 렌더링 예외를 한국어 복구 화면으로 감싼다. 모든 모달·바텀 시트·전체 화면 대화상자는 공용 `DialogShell`(`body:has(dialog[open])` 스크롤 잠금 포함)로 통일한다. 1024px 미만은 떠 있는 하단 5탭 알약(`MobileBottomNav`: 홈·음악·평가·디깅·나. 커뮤니티는 햄버거 메뉴로 옮김(2026-12-18 사용자 결정). 탭의 목적지가 아닌 화면에서도 속한 탭을 켠다. 리뷰·리스트·공연은 음악, 담은 곡은 디깅. 커뮤니티·회원·남의 프로필은 속한 탭이 없어 아무 탭도 켜지 않는다. 목적지 화면만 `aria-current="page"`, 나머지는 `true`. 가장자리 12px 간격(홈 표시줄이 있으면 안전 영역 - 8px), 높이 64px, 최대 480px 가운데, 유리(`.mb-dock-glass`, Elevation & Depth 참고). 다섯 탭 모두 22px 채움형 아이콘(`NavIcons.jsx`)이고 고른 탭은 색과 둥근 바탕으로만 구분한다. 둥근 바탕 `.mb-nav-thumb` 하나가 fade 스프링(넘침 2%, 양 끝 탭에서 유리 밖으로 나가지 않게)으로 탭 사이를 옮겨 다니고 '평가'에는 놓이지 않는다)와 그 8px 위의 `PlayerBar` 알약(58px, 진행 선은 아래쪽 곧은 구간)이 `--mb-dock-gap` + `--mb-bottom-nav-h` + `--mb-player-h` 변수로 간격을 맞춘다(2026-12-15 사용자 요청: 애플 뮤직처럼. 2026-12-18 유리로 바꿈). 하단 탭이 없는 화면에서는 플레이어가 화면 아래에 붙은 막대다. 화면 높이에 맞추는 디깅 커버도 `--mb-bottom-nav-h`를 뺀다. 하단 탭이 있는 1024px 미만에서는 푸터 아래 여백을 56px(1024px 이상 24px)로 늘려 마지막 줄이 탭 바에 붙지 않게 한다. 푸터(`SiteFooter`)는 애플 뮤직처럼 작은 글자다. 768px 이상은 12px 세 줄: '© 2026 Wavespace'(이름만 600 잉크) → 출처·권리 침해 신고 문장(뮤트, 문장 덩어리째 줄바꿈, 모든 폭에서 문장 끝 마침표 없이 ' · '로 구분) → '개인정보처리방침 | 이용약관 | 단축키'(잉크, 12px 높이 세로 헤어라인). 768px 미만은 11px 두 덩어리: 첫 줄에 저작권과 약관 링크를 모으고('© 2026 Wavespace | 개인정보처리방침 | 이용약관'), 그 아래 고지 네 문장을 이은 한 문단(2026-12-15 사용자 요청, 390px에서 높이 231 → 143px). 링크의 눌림 영역은 글자 위아래로 10px씩 넓힌다. 로고와 음악·공연·커뮤니티·회원·로그인 바로가기는 머리·하단 탭과 겹쳐 두지 않는다(2026-12-15 사용자 결정). 로그인한 적이 있는 기기가 서버에 닿지 못하면 로그아웃 화면 대신 머리의 회원 자리에 '연결 확인 중', 홈에 연결 안내와 '다시 시도'를 보이고 하단 탭 '나'는 그대로 둔다. 연결되면 저절로 이어진다. 단축키 창 맨 위에는 `/`·N·?·Z를 끄는 '한 글자 단축키 사용' 스위치가 있고 이 기기에만 저장한다(2026-12-15).
- **공연 탐색:** `BrowseLayout`(1200px, h1 '공연', 설명 없음) → 조건 줄(`ConcertFilters`) → '공연 N개'(14px) → 포스터 격자(2 / sm 3 / md 4 / lg 5열, 행 간격 32px, 20개씩) → 페이지 이동 → KOPIS 출처. 조건은 주소에 남고(`status`·`foreign=1`·`period`·`area`·`q`·`page`) 기본값은 빠진다. 빈 상태는 상태별 문구, 조건이 걸렸으면 '조건에 맞는 공연이 없습니다' + '필터 초기화'.
- **공연 상세:** 1200px 흰 바탕. KOPIS 포스터는 색을 뽑을 수 없어 커버 색 머리를 쓰지 않는다. 56px 뒤로 줄 '‹ 공연' → 머리(포스터 112 / sm 200 / lg 280px. sm부터 글이 포스터 아래 끝에 맞음: 상태 배지 · h1 800 20→28→40px · '아티스트 ›' · 달력 기간 600 · 핀 '지역 · 공연장'. 휴대폰은 기간·공연장이 포스터 아래 전체 폭) → lg에서 본문 유동 | 340px. 오른쪽은 '예매처'(지난 공연은 숨김)와 '공연장'(이름·주소·'네이버 지도 ↗'), 왼쪽은 '공연 정보'(ConcertMeta)와 공연 중·지난 공연의 '이 공연의 세트리스트'(SetlistRow, 따로 불러오고 실패해도 나머지는 그대로, 서버에 키가 없으면 숨김). 휴대폰 순서는 예매할 수 있으면 예매처·공연장이 먼저, 지난 공연은 세트리스트 → 공연 정보 → 공연장이고 DOM 순서도 같다. 상세를 아직 못 받은 공연은 안내 없이 있는 값(장르 등)만, 하나도 없으면 '공연 정보' 구역을 뺀다. 주소 형식이 틀리거나 없는 공연은 404 화면.
- **프로필(`/profile`, `/users/:id`):** 1200px, 거터 20 / md 40px. 색 머리 → lg에서 본문 유동 | 320px 두 칸. 회색 상자는 없다.
  - 머리(`ProfileHeader`): `CoverHead`. 색은 첫 최애의 커버이고 순서를 바꾸면 바로 따라 바뀐다. 최애가 없으면 연회색. 인스타그램 프로필처럼 작고 단정하게, 아바타(96px, 휴대폰 72px)와 글 묶음을 수직 가운데로 맞춘다(사이 20 / sm 28px, 위아래 여백 32 / md 48px). 글 묶음은 이름(700, 22 → md 28px, -0.02em) → 4px → 소개(15px `on-cover-2`, 없으면 비움) → 12px(소개가 없으면 8px) → 숫자 한 줄. 이름은 곡 제목 같은 초대형 글자를 쓰지 않는다.
  - 머리의 동작: 본인 프로필은 이름 옆 톱니바퀴(`RoundButton tone="coverPlain"`, 보이는 원 32 / md 36px, 눌림 44px) 하나이고, 누르면(이름 '설정 메뉴') '소개 수정'(소개 칸으로)·'선호 장르 바꾸기'·'계정 설정' 메뉴(`OverflowMenu align="left"`, 192px. 화면 오른쪽을 넘는 만큼만 왼쪽으로). 남의 프로필은 톱니바퀴 없이 '팔로우'(머리 주, 팔로잉이면 머리 선)만 md 이상 오른쪽 가운데, 휴대폰은 아래 전폭.
  - 숫자: '라벨 숫자'를 한 줄로(라벨 14px `on-cover-2`, 숫자 600 14 / md 15px, 사이 6px, 항목 사이 16 / md 20px). 평가·팔로워·팔로잉 세 개. 평가는 별점만 남긴 것까지 센 수이고 평가 기록으로 가는 링크, 팔로워·팔로잉은 목록 창을 여는 단추다(2026-12-15).
  - 내 아바타: 사진을 가리지 않고 오른쪽 아래 카메라 배지(머리 버튼 색, 머리 색 4px 고리로 도려낸 모양). 아바타 어디를 눌러도 사진 고르기.
  - 왼쪽 칸: 최애(md 미만 2×2, md 이상 4열. 내 프로필에서 네 칸이 모두 비면 '추가' 칸 대신 회색 타일 하나('인생 곡과 앨범을 네 개까지 골라 주세요. 첫 번째 커버 색으로 프로필이 물듭니다.' + '최애 추가')를 두고, 1~3칸이면 같은 문장을 제목 아래 14px 회색 한 줄로, 네 칸이면 뺀다. 편집하면 커버 아래 '‹ › 바꾸기 빼기'. 이 단추 줄은 칸 맨 아래에 붙어 제목이 두 줄인 칸이 섞여도 같은 줄 칸끼리 높이가 맞는다. 단추는 칸 왼쪽에 모으고(화살표 16px, 글자 14px, 단추 좌우 4px, 두 묶음 사이 8px) 양 끝 정렬은 하지 않는다. 양 끝으로 벌리면 '빼기'가 옆 칸 '‹'와 더 가까워 한 묶음처럼 보인다. 가장 좁은 1024px(칸 130px)에서도 한 줄에 들어가고, 1440px에서는 단추 줄 오른쪽이 약 47px 비어 옆 칸과 떨어진다. 휴대폰은 커버를 눌러 시트) → 최근 활동(휴대폰 132px 가로 넘김, sm 4 · md 5 · lg 4 · xl 6열 한 줄. 최애보다 작게) → 탭(underline).
  - 오른쪽 칸: 취향 일치(남의 프로필, 40px 퍼센트 + '같이 평가한 아티스트 N팀' + 8px 검정 막대(트랙 `--mb-viz-track`). 화면에 들어오면 숫자와 막대가 0에서 0.9s 동안 한 번 오르고, 낭독기는 끝값만 읽고, 움직임 줄이기면 바로 끝값. 그 아래 둘 다 높게 평가한 아티스트. 한 줄에 한 팀씩 32px 원형 사진 + 이름 14px/600, 사진이 없으면 첫 글자) → 평점(40px 평균 + 분포). 24px 제목만 두고 상자는 없다. 긴 탭을 내려도 화면에 남는다(상단 고정). 보일 것이 없으면 왼쪽이 전체 폭. lg 미만은 최근 활동과 탭 사이.
  - 표기 순서: 어디서나 '아티스트 · 곡' / '아티스트 · 앨범'. 좁은 최근 활동은 곡·앨범 모두 아티스트만.
  - 탭: 라벨 옆에 개수(뮤트 500, `Tabs`의 `count`). 0이면 숫자를 빼고, 남의 프로필의 리스트 수는 공개된 것만. 리뷰 `FeedList` / 들은 기록 / 나중에 듣기·좋아요한 곡 커버 격자(2 · 3 · 4 · xl 5열) / 게시글 / 리스트 `ListRow`. 탭 밑선과 겹치지 않게 리뷰·게시글 목록의 첫 선은 뺀다.
  - 들은 기록: 평가 기록과 같은 달 묶음 + 날짜 칸 줄(날짜 | 52px 커버 | 제목·아티스트 | 별점·리뷰 | `···`). 같은 날 둘째 줄은 날짜와 선을 비운다. 날짜 바꾸기·삭제는 `···` 메뉴 안.
  - 리스트: 내 프로필에서는 '+ 새 리스트'(최애의 '편집'과 같은 글자 단추)를 md 이상 탭 줄 오른쪽 끝(리스트 탭일 때만), 휴대폰은 목록 맨 아래에 둔다. 0개면 빈 상태 안의 '리스트 만들기'.
  - 게시글: 제목 · 날짜 · 붙인 곡, 오른쪽에 좋아요·댓글 수.
  - 커버 모서리 단추(`CoverAction`): 좋아요 취소(하트)·나중에 듣기 해제(✕). 36px 검정 60% 원(눌림 44px)으로 커버 오른쪽 위에 겹치고, 마우스는 카드에 올리거나 초점을 받을 때만, 터치 기기는 늘 보인다.
- **로그인·회원가입:** 로그인·가입·소셜 가입·콜백·계정 찾기·재설정·메일 인증·인증 대기(`isAuthPath`)는 전역 메뉴 대신 로고만 둔 인증 머리(인증 대기만 오른쪽 '로그아웃')를 쓰고 휴대폰 하단 탭을 숨긴다. `AuthCard`는 카드 없이 흰 바탕 가운데 400px 한 열, 768px 이상은 머리 아래 화면 높이 안에서 가운데보다 조금 위(아래 여백 14vh). 선택 아이콘(40px `surface-2` 원) → 제목 28px/700 → 소셜 버튼 → '또는' 구분선 → 회색 면 입력칸 → 전폭 Primary → 아래 안내 링크('아직 계정이 없으신가요?'처럼 '~신가요?' 말투, 24px 위 여백). 인증 대기는 메일 아이콘, 안내 두 문장, 발송 한도('주소마다 한 시간에 세 번')는 다시 보낸 뒤 기다리는 동안만, 맨 아래 '다른 기기에서 인증했다면 | 확인하기' 한 줄(다른 계정은 머리의 로그아웃). 소셜 버튼은 `GET /api/auth/providers`에 있는 제공자만 보이고, 응답을 받기 전에는 지난 방문의 제공자 수(처음이면 셋)만큼 48px 골격과 구분선을 먼저 그려 자리를 잡고, 실패하거나 켜진 제공자가 없으면 버튼과 구분선 모두 없다. 로그인으로 돌아온 `oauthError`는 `ErrorNotice`로 한 번 보이고 주소에서 지운다. 평가하려다 온 경우 제목 아래에 48px 커버와 '로그인하면 4.5점 평가를 이어서 할 수 있습니다.'를 보이고, 로그인하면 고른 별점으로 평가 창이 열린다(자동 저장은 하지 않음). 좋아요·리스트 담기·나중에 듣기·들은 날·팔로우를 누르다 온 경우에도 같은 자리에 대상 그림과 '로그인하면 이 곡에 좋아요를 남길 수 있습니다.' 같은 한 줄을 보인다(문구는 `utils/loginPrompt.js`). 로그인 뒤 동작을 대신 실행하지는 않는다. 입력 도움말은 설명 한 줄, 규칙 한 줄로 나눈다. 로그인은 제출할 때만 빈 칸 오류를 칸 아래에 보인다. 필수 약관 오류는 제출하거나 약관 묶음을 떠난 뒤에 보이고 모두 동의할 때까지 남는다(소셜 가입도 같음). 가입 화면만 소셜 버튼 위에 '처음이어도 소셜 계정으로 바로 가입할 수 있습니다.' 한 줄(14px 뮤트)을 둔다(버튼 문구는 카카오 가이드대로 '… 로그인' 유지). 닉네임 칸에 '@'를 붙이지 않는다.
- **소셜 로그인 버튼:** 높이 48px 전폭 앵커(브라우저 이동이라 `<a>`), 구글 → 네이버 → 카카오 순서로 쌓고 간격 8px. 모서리는 셋 다 12px(카카오 가이드 값, 회색 면 입력칸과 같음). 구글은 공식 Neutral 테마(#F2F2F2 바탕·테두리 없음·#1f1f1f 글자)와 공식 로고(`google-g.svg`, 공식 버튼 파일에서 바탕과 테두리만 뺀 것이라 흰 네모 없이 바탕 위에 바로 올림), 문구는 나머지 둘과 같은 꼴로 현지화한 '구글 로그인'. 네이버는 공식 한국어 버튼 이미지(문구 '네이버 로그인')를 비율 그대로 쓰고, 보이는 문구와 접근 이름이 어긋나지 않도록 `alt`는 이미지 속 문구 그대로 '네이버 로그인'으로 둔다. 카카오는 카카오 로그인 디자인 가이드 수치(바탕 #FEE500, 검정 말풍선 심볼, 85% 검정 15px/500 문구 '카카오 로그인')로 직접 그린다. 색은 `index.css`의 `--social-google-*`·`--social-kakao-*` 토큰으로만 둔다. **제공자 가이드가 정한 색이라 검정 단일 강조색 규칙의 예외**이며, 새 제공자를 더할 때도 공식 가이드를 그대로 따르고 소셜 버튼과 제공자 표시(가입 화면·계정 연결의 작은 마크) 밖으로 번지게 하지 않는다.
- **소셜 콜백·가입:** `/auth/callback`은 `AuthCard` 안의 짧은 로딩 문구(`role="status"`)뿐이고 앱 시작의 세션 복구 결과를 기다려 이동한다. `/signup/social`은 `AuthCard`에 '{제공자} 계정으로 가입' 제목, 받은 이메일 읽기 전용 표시, 빈칸으로 시작하는 닉네임 입력(제공자 이름이나 메일 앞부분을 미리 채우지 않음. 2026-12-23 사용자 결정), 동의 3개, 전폭 '가입하기'. 10분이 지나면 '가입 시간이 지났습니다' 안내와 '로그인 화면으로 이동'.
- **계정 설정(`/profile/edit`):** 920px · 거터 20/40px. 제목과 들어오는 메뉴 이름은 모두 '계정 설정'이고, 제목 머리 아래 헤어라인은 머리가 가진다(불러오기 오류 화면에서도 같은 자리). 상자 없이 흰 바탕에 `SettingsSection` 칸 여섯 개(프로필 · 비밀번호 · 로그인 연결 · 이메일 · 로그인 유지 · 회원 탈퇴)를 위 헤어라인으로 나누고 첫 칸만 위 선이 없다. 768px 이상은 왼쪽 220px에 제목(17px/600, 탈퇴만 빨강)과 설명(14px 뮤트, 프로필 칸 포함 모든 칸에 한 줄 이상), 오른쪽에 입력(사이 48px), 미만은 한 열. 프로필 칸 맨 위는 64px 사진 · 이름 · '아이디 {아이디}' 줄이고 오른쪽 끝에 Secondary sm '닉네임 변경'·'사진 변경'. 둘 다 있으면 640px 미만에서 세로로 쌓는다. 닉네임 변경 간격이 남았으면 단추 대신 아이디 아래 '…부터 닉네임 변경 가능'. 그 아래 소개. 칸 안 단추는 모두 sm(36px). 저장('소개 저장'·'비밀번호 변경')은 오른쪽 끝 Primary이고, 소개는 저장된 값과 다를 때, 비밀번호는 보이는 세 칸(현재 비밀번호 또는 아이디 · 새 비밀번호 · 확인)이 다 찼을 때만 켜진다. 나머지는 Secondary·Danger. 본인 확인 안내(`ReauthBlock`)만 회색 면 상자로 남김.
- **설정의 로그인 연결:** 계정 설정의 한 칸. 제공자 행(24px 로고 · 이름과 '연결됨/연결 안 됨' · Secondary sm '연결'/'연결 해제')을 헤어라인으로 나눔. 비밀번호가 없는 계정은 설명 문구가 달라지고, 계정 설정의 비밀번호 칸이 '비밀번호 설정'(현재 비밀번호 칸 없음)으로, 회원 탈퇴가 비밀번호 입력 없이 확인만으로 바뀐다. 해제가 409면 행 아래 `ErrorNotice`로 안내한다.
- **온보딩(`/welcome/1~4`):** 왼쪽 라이브 스테이지 + 오른쪽 작업 영역(2026-12-17 사용자 결정. 2026-12-13의 흐린 광원·장르 파스텔·카드 그림자는 걷어 냄). 단계는 넷이다: 장르 → 첫 평가 → 팔로우 → 마무리(환영·한 줄 소개 단계 없음. 소개는 프로필의 '소개 수정'에서). 전역 머리·푸터·하단 탭은 숨긴다.
  - **틀:** 1024px 이상은 두 칸이고 왼쪽 폭은 `clamp(400px, 22vw + 172px, 600px)`이라 넓을수록 비율이 준다(1024px 39%, 1440px 34%, 1920px 31%). 두 칸 사이와 작업 영역 양옆 여백이 같은 값(32~56px, `--mb-onboarding-gutter`)이라 내용이 스테이지에 붙어 보이고, 1920px보다 넓으면 틀째 가운데에 놓인다. 높이는 `calc(100dvh - var(--mb-player-h))`라 재생 막대가 열려도 겹치지 않는다. 문서는 스크롤하지 않고 작업 영역 안에서만 스크롤한다. 1·3·4단계 내용은 남는 폭과 높이에 맞춰 커져 왼쪽 패널과 크기가 맞는다. 작업 영역은 위에 오른쪽 정렬 '나중에 하기'(14px/600 뮤트), 가운데 본문(1·3·4단계는 세로 가운데, 2단계는 위부터), 아래 동작 막대(위 헤어라인, 72px)다. 1024px 미만은 로고 줄(64px) → 스테이지 → 본문 순서이고 동작 막대는 화면 아래 고정이다. 불러오는 중·오류 화면도 같은 틀이며 동작 막대가 없고, 오류일 때 1024px 미만은 스테이지도 감춘다.
  - **동작 막대:** Secondary '이전' · 진행 점 · 오른쪽 단추. 고르거나 평가하거나 팔로우한 것이 0이면 Secondary '건너뛰기', 하나라도 있으면 Primary '다음', 마지막은 Primary '시작하기'. 최소 폭은 늘 96px이라 진행 점이 움직이지 않는다. 저장 오류는 막대 안 단추 바로 위. '나중에 하기'는 완료로 남기지 않아 다음 로그인 때 다시 나오고, 로그인 전에 보던 화면이 있으면 그곳으로 나간다. '시작하기'와 하는 일이 겹치는 4단계에는 두지 않는다. 선호 장르만 바꾸는 `/welcome/genres`는 같은 자리가 '취소'이고 막대에는 '저장'만 있다. 진행 점은 12px이고 양옆 단추가 남긴 폭에 맞춰 잇는 선, 점 순으로 줄어든다. 'N / 4'(14px, 보조 글자색)는 640px 미만은 점 위, 이상은 점 오른쪽이고 낭독기에는 '4단계 중 N단계'만 읽힌다.
  - **스테이지 색:** 둥근 색 면(24px 라운드, 바깥 여백 16px, 1024px 미만은 22px 라운드에 화면 좌우 여백). `coverTone` 변수를 등록 변수(`--mb-stage-*`)로 옮겨 바탕·글자·채움·선·로고가 함께 450ms로 바뀌고 줄인 모션에서는 즉시 바뀐다. 면은 단계 전환 묶음 밖에 있어 단계를 넘겨도 그대로 남는다. 색은 그 단계에서 가장 최근에 고른 것부터 찾는다: 1단계 최근 장르, 2단계 최근 평가 곡 → 장르, 3단계 최근 팔로우한 사람의 커버 → 평가 곡 → 장르, 4단계 최근 평가 곡 → 장르. 무채색 커버(`#18181b`, `#f3f4f6`)는 건너뛰고(장르마다 인기 곡 10곡까지 봄), 후보가 모두 무채색이면 이전 색을 둔다. 고른 것이 없거나 흑백 커버만 남겨 이전 색도 없으면 인기 곡 20곡의 커버 가운데 가장 선명한(OKLCH 채도가 높은) 색을 쓰고 그 커버를 부채 가운데에 둔다. 검정 스테이지는 쓰지 않는다(2026-12-17 사용자 결정). 화면의 40%를 덮어 같은 색도 어둡게 보이므로 밝기 0.45보다 어두운 색은 색조를 지킨 채 0.45로 올린다(`#521d20` → `#7b4243`). 색을 알기 전에는 연회색 `#f3f4f6`. 재생만으로는 바뀌지 않는다.
  - **스테이지 내용:** 맨 위 로고(링크 아님, 1024px 미만은 위 로고 줄이 대신함), 그 바로 아래(24~44px)에 제목(28px, 1536px 이상 32px, 1800px 이상 36px, 1024px 미만 22/24px)·짧은 설명·개수 글이 이어지고, 남은 높이는 모두 커버가 쓴다. 제목 자리가 단계마다 같다(4단계만 아바타 아래, 패널 안쪽 높이가 600px보다 낮으면 아바타 없음). 커버 부채(`.mb-cover-arc`)는 다섯 장이고 가운데가 패널 안쪽 폭의 60%(남은 높이의 88%까지), 한 칸마다 14%씩 작아지고 4°씩 더 기울며 낮아진다. 바깥 커버는 패널 가장자리에서 잘려 나간다. 1920px에서 가운데 커버 약 300px. 색을 낸 커버가 가운데다. 1024px 미만은 44px 커버를 겹친 한 줄로 줄여 390px 폭에서 스테이지 전체가 약 200px이다(긴 이름은 220px대). 단계 전환은 들어오는 쪽만 20px 미끄러지며 380ms `spring-fade`.
  - **1 장르:** 제목이 환영 인사를 겸해 두 줄("{이름}님, 환영합니다. / 좋아하는 장르부터 골라 주세요", 다시 볼 때와 장르만 바꿀 때는 '좋아하는 장르를 골라 주세요'). 타일은 `--mb-surface-2` 평면(18px 라운드, 테두리·그림자 없음), 고르면 검정 면 + 흰 글자·아이콘 + 흰 체크 원. 오른쪽 아래에 그 장르 인기 곡 커버 두 장을 ±6° 기울여 얹고 올리거나 고르면 살짝 벌어진다. 2열 · 640px 이상 3열 · 1280px 이상 4열(높이 104 · 112 · 1024px 108px, 1280px부터는 세 줄이 화면 높이를 채우게 116~200px. 커버는 타일 높이의 53%·44%), 장르 수가 줄의 배수가 아니면 같은 폭으로 마지막 줄을 가운데에 모은다. 하나라도 고르면 오른쪽 위에 '모두 해제'. 스테이지는 커버 부채(최근 장르부터 한 장씩 돌아가며, 모자라면 인기 곡), 'N개 선택됨', 장르 칩 최대 5개 + '+N'.
  - **2 첫 평가:** 커버 격자는 2열 · 640px 3열 · 768px 4열 · 1024px 3열 · 1280px 4열 · 1536px 5열. 평가한 커버는 금빛 2px 고리(흰 2px 간격) + 오른쪽 위 `★ 4` 금빛 알약(`mb-pop`), 오른쪽 아래에 미리듣기 단추(올렸을 때·초점·재생 중, 터치 기기는 늘 보임. 들을 수 없는 곡은 없음), 카드 아래는 평가한 곡만 '지우기', 키보드로 고르는 동안은 그 자리에 '3.5점 · Enter로 저장'. 별은 28px, 367px 이하만 23px이고 `compact` 입력이다. 저장하는 동안에도 고른 별이 남는다. 터치 기기는 격자 위에 '별을 옆으로 밀면 0.5점 단위로 고를 수 있습니다.' 한 줄. 스테이지는 커버 칸 셋(방금 평가한 곡이 두 줄짜리 큰 칸, 앞의 두 곡이 오른쪽 작은 칸에 최근 순, 1024px 미만은 44px 한 줄. 빈 칸은 채움과 얇은 선, 찬 칸은 커버 · 별점 알약이고 곡 제목은 낭독만)과 '0 / 3곡 평가됨' → 세 곡부터 'N곡 평가됨'. 그 아래 안내는 3~4곡 '디깅을 시작할 수 있습니다. / 더 평가하면 추천이 넓어집니다.', 5곡부터 '충분합니다. / 다음으로 넘어가도 좋습니다.' 두 줄이고, 1024px 미만은 '디깅할 수 있습니다.'·'넘어가도 좋습니다.' 한 줄, 360px 미만은 개수만. 글씨는 개수 20px·안내 17px(1024px 미만 17·16px). 줄 수와 칸 크기를 늘 같게 두어 평가하는 동안 곡 목록이 밀리지 않음.
  - **3 팔로우:** 추천 6명을 2열 회색 타일(640px 미만 1열, 1536px 이상 3열)로. 위에 아바타 44px · 이름 · '팔로우', 다음 줄에 추천 이유, 아래에 최근 평가한 곡 커버 최대 3장(64px, 1024px부터 화면 높이에 맞춰 56~116px). 취향 일치는 하루 한 번 계산해 막 가입한 사람에게는 없으므로 제목에 '취향이 비슷한'을 쓰지 않는다('관심 가는 사람을 팔로우해 보세요'). 스테이지는 팔로우 전에 홈 '팔로잉' 탭 안내 한 줄과 지금까지 고른 커버 부채, 팔로우하면 겹친 아바타 최대 4명 + '+N' · 'N명 팔로우함' · 그 사람들의 최근 커버. 추천할 사람이 없으면 제목이 '팔로우는 나중에 해도 됩니다'로 바뀌고 본문에 사람을 만나는 길 세 줄과 '곡 평가하기'를 둔다. 회원이 있는 것처럼 꾸미지 않는다.
  - **4 마무리:** 제목 '{이름}님의 음악 공간이 준비됐습니다'. 스테이지는 아바타, 장르·평가·평균 별점·팔로우 수(0인 항목은 뺌), 장르 칩, 평가한 곡과 고른 장르의 커버 부채. 기록이 없으면 인기 곡 부채와 '인기 곡 기준으로 시작합니다.' 본문은 같은 크기 카드 넷(디깅 · 곡 리뷰와 별점 · 커뮤니티 · 나중에 듣기와 리스트)을 2×2(640px 미만 1열)로, `--mb-surface-2` 평면(20px 라운드, 그라데이션·그림자·테두리 없음)이고 그림 속 카드는 흰 평면이다. 그림 칸은 두 줄이 화면을 채우도록 164~250px로 커지고 그 안의 그림도 함께 커진다. 1280×720과 재생 막대가 열린 1440×900까지 스크롤 없이 들어가고 더 낮은 화면은 작업 영역 안에서 스크롤한다. 그림은 장식(`aria-hidden`)이고 글·점수는 정해진 예시, 커버만 공개 인기 곡에서 빌린다. 실제 게시판 글을 긁어오지 않는다. 단추는 '디깅 시작 · 음악 찾기 · 커뮤니티 · 리스트'.
- **랜딩(비로그인 첫 화면 `/`):** 설득 화면이라 아래 Don't 일부에서 빠진다(2026-12-14 사용자 결정, 같은 날 구성 확정). 쓸 수 있는 것: 히어로 커버 무대 뒤 고른 곡 커버 색 광원 하나, 고른 기능 탭 알약의 커버 색(그 탭 그림 맨 앞 곡 커버에서), 스크롤 진행도에 맞춘 히어로 커버 아치와 소개 문단 채움, 화면에 들어올 때 한 번 떠오르는 등장(28px 아래·투명 → 제자리, 큰 그림·카드는 0.97배에서, 글 0.7s·그림 0.85s(1024px 미만은 0.5s), `cubic-bezier(0.22, 1, 0.36, 1)`, 15% 진입, 한 번 보이면 유지)과 같은 묶음 안 제목 → 본문 → 단추·커버 줄의 80ms 간격 순차 등장(2026-12-14 사용자 결정). 세로로 쌓이는 1024px 미만은 묶음이 화면보다 길어 요소마다 화면에 들어올 때 등장하고, 함께 들어온 것끼리만 80ms 간격을 둔다(`useStackedReveal`). 히어로 첫 묶음은 스크롤을 기다리지 않고 시작 화면이 걷힐 때 같은 방식으로 등장(제목은 LCP 요소라 투명 없이 위치만 올라옴). 히어로 커버 아치는 768px 미만에서 기기와 상관없이 0.2만큼 펴진 채 시작해, 무대 윗변이 화면 위 20%에 닿을 때 다 펴진다. 기준 높이는 폭이 바뀔 때만 다시 재서 주소창이 접혀도 값이 흔들리지 않는다(`useScrollProgress`의 `phoneFrom`). 광원 색은 화면 머리용 색과 따로 계산한다(`useGlowColor`): 커버에서 가장 무게가 큰 색조를 OKLCH 밝기 0.45~0.6, 채도 0.075~0.12로 맞추고, 색이 있는 픽셀이 6% 미만이면 중간 밝기 회색. 진하기는 36%, 768px 미만은 무대가 낮고 커버가 가운데를 덮으므로 범위를 넓히고 52%. 기능 탭 그림과 취향 표는 앱과 같은 회색 면(`.mb-tile`) 한 겹이고 카드를 겹치지 않는다. 글자는 앱과 같은 rem 글자 토큰, 색은 `--mb-*` 토큰만 쓴다. 지키는 것: 저절로 움직이는 장식(흐름 띠·떠다니는 광원)은 없다. 움직임 줄이기 설정이면 모든 움직임이 멈춘 완성 상태로 내용이 하나도 빠지지 않는다. 주 버튼은 검정, 메타 글자 14px 이상과 대비 기준, 이모지·글리프 아이콘 금지는 그대로. 실제 사용자 수·후기·일치율을 지어내지 않고, 예시 문구·수치는 예시라고 적는다(취향 표의 이름·별점 예시 안내 줄은 2026-12-14 사용자 결정으로 두지 않음. 일치율은 실제 계산식). 로그인 화면과 다른 화면으로 번지지 않는다. 구역의 좌우 여백(20/40px)은 최대 폭 1200px 상자 안에 두어 로고·기능·디깅의 글 왼쪽 선이 같다.
- **관리 콘솔(`/admin/*`, 관리자 전용):** 1200px(모든 탭이 탭 줄과 같은 폭). 색과 면은 The Admin Console Rule을 따른다. 사이트 내비는 그대로 두고 h1 위 흰 띠에 밑줄 링크 탭 한 줄: 대시보드 넷('개요 · 디깅 · 콘텐츠 · 카탈로그')이 앞, 표·목록 다섯('신고 · 회원 · 아티스트 · 작업 · 기록')이 뒤이고 사이에 16px 세로선을 둔다. 모양은 `Tabs` 밑줄과 같은 2px 밑줄을 파랑으로, 넘치면 가로로 넘기고 오른쪽 끝 24px 흐림, 신고 탭에 대기 수 `CountBadge`(빨강 면). 관리자 템플릿의 사이드바·색 카드 격자를 쓰지 않고 목록은 '흰 카드 하나 + 줄 구분 + 펼침'(`.mb-reveal`), 차트는 흰 카드(`ChartCard`: 제목·보조 값 → 그림 → 한 줄 해석과 '표로 보기', 펼친 표는 높이 320px 안에서 넘기고 머리 줄·첫 열 고정)로 통일한다. 강조는 파랑 하나이고, 범주를 나누는 차트는 The Admin Data Color Rule, 상태를 나누는 차트는 의미색을 쓴다. 글 속 링크는 파랑 + 늘 보이는 밑줄(`ADMIN_LINK`). 숫자 칸(`KpiGrid`)은 흰 카드 하나를 1px 선으로 나누고 열 수는 rem 최소 폭으로 정해 글자를 키우면 줄어든다. 아래 큰 추이를 펼치는 지표 카드는 오른쪽 위 꺾쇠, 펼친 카드는 꺾쇠가 위로 돌고 이름과 함께 파랑, 면은 옅은 파랑에 1.5px 파랑 안쪽 테두리다. 스파크라인은 마지막 칸만 파랑이고 지난 칸은 회색이다. 증감은 화살표와 숫자로 읽고, 좋고 나쁨을 정한 지표(`goodWhen`)만 좋아지면 초록, 나빠지면 빨강 굵은 글자다(개요 지표는 늘면 초록, 신고 '접수'는 늘면 빨강). 대시보드 탭 머리는 제목 · 'N월 N일 HH:mm 기준'(보이는 데이터의 시각) · 오른쪽 기간 세그먼트(7·30·90일). 카탈로그는 기간이 '새로 들어온 앨범'에만 걸려 세그먼트를 그 카드 머리에 둔다. 차트는 모두 탭 한 칸으로 초점을 받아 화살표로 칸을 옮기고 Esc로 닫으며, 말풍선과 같은 문구를 낭독기 알림(`ChartLive`)으로 읽는다. 권한이 없거나 대상이 없으면 404 화면.
  - 개요: 기간 → '확인할 일'(연한 빨강 테두리 카드. 처리 대기 신고는 호박, 연속 실패 작업은 빨강의 세로 막대 + 아이콘 → `/admin/jobs#작업`) → 지표 6칸(누르면 아래 큰 추이) → 회원(회원 수 변화 워터폴(기준 시점 회색, 늘어난 몫 초록, 줄어든 몫 빨강) · 가입 경로 도넛 · 선호 장르 · 가입 퍼널(가장 많이 빠진 단계만 호박)) → 활동(콘텐츠 누적 막대 · 평가 대상 구성 막대와 별점 분포 · 요일×시간 히트맵) → 재방문 코호트 표(칸 색은 농도 5단계로 0 · 15% 미만 · 30% 미만 · 50% 미만 · 그 이상, 가장 진한 칸만 흰 글자, 고정 열은 카드와 같은 흰색, 휴대폰은 표만 가로로 넘기고 `contain: paint`로 문서 폭에 새지 않게) → 사람. 적은 표본은 퍼센트 대신 "2/4", 비교 기록이 없으면 비교 문구를 숨긴다. API마다 따로 불러 실패한 카드 자리에만 다시 시도를 두고, 같은 API 실패 경고는 한 번만 읽힌다.
  - 디깅 · 콘텐츠 · 카탈로그: 같은 머리 아래 지표 칸과 차트 카드. 카탈로그의 상태·수집·공연 카드는 지금 시점이라 기간을 바꿔도 흐려지지 않는다.
  - 신고: 위 요약(처리 시간·대기열 워터폴 등)과 대상 하나가 처리 단위인 펼침 행 대기열, 펼친 행 안에서 기각(Secondary)·숨기기(Danger)와 작성자 정지. 쪽 넘김은 다른 목록과 같은 `Pagination`.
  - 회원: 검색(아이디·#번호·이메일 전체) · 상태 세그먼트 · 정렬, 데스크톱 열 표 → 상세는 머리(아바타·배지·정지·로그아웃 동작) → 26주 방문 달력과 계정(1280px 이상 나란히, 계정은 1열) → 활동 → 받은 신고 → 관리 기록. 방문 달력은 키보드로 날짜를 옮겨 보고, 방문한 날은 파랑, 안 온 날은 흰 칸 + 회색 테두리, 기록 전은 트랙 회색이다. 상태 배지(`AdminBadge`, 14px/600)는 옅은 면 + 같은 계열 테두리·글자로 나눈다(정지 중 빨강 + 점, 관리자 파랑, 탈퇴 회색). 정지 중이면 상세 머리에 빨강 안내 상자, 받은 신고가 있으면 목록의 그 수를 빨강 굵게.
  - 아티스트: 메타 보유율 · 보이는 사진 출처 요약과 목록 → 상세(프로필·배경 사진 지정과 해제, 배경 세로 초점 `.mb-range`).
  - 작업: '외부 데이터' · '생성' · '정리' 세 카드와 '외부 API'(setlist.fm 오늘 사용량) 카드. 행은 이름 600 + 14px '매일 05:30 · 다음 실행 내일 05:30' / 오른쪽 '오늘 05:30 · 성공 · 12분'과 최근 20회 실행 막대(성공 초록, 부분 성공 호박, 실패 빨강, 건너뜀 회색 반 높이, 빈 자리 트랙 회색). 상태는 점 + 글자 배지로: 성공 초록, 부분 성공 호박, 실패 빨강('실패 · 2회 연속', 마지막이 건너뜀이어도 남은 연속 실패를 배지 하나로 더 붙임), 실행 중 파랑('실행 중 · 3분째'), 건너뜀 회색. 꺼진 작업은 배지 없이 예약 줄에 '이 서버에서 꺼짐'. 걸린 시간은 1분 아래 초 단위. 펼치면 InfoGrid 지표 → 최근 10회(10회보다 적으면 '…부터 기록한 N회 전부입니다') → Secondary '지금 실행'(막혔으면 비활성 + 이유 문장, 확인 대화상자에 호출량·시간 경고). 실행 중이 있을 때만, 화면이 보이는 동안 5초마다 그 실행을 다시 읽고 끝나면 토스트. 경과 숫자 외에는 움직이지 않는다.
  - 기록: 조치×날짜 히트맵 요약 아래 날짜 소제목('12월 3일 수요일')별 문장 타임라인, 조치·관리자 필터와 회원 칩, '더 보기' 커서. 문장 속 대상(회원·아티스트·작업)은 그 관리 화면으로 이어진다.

## Do's and Don'ts

관리 콘솔(`/admin/*`)은 강조색·카드·테두리·보조 글자 항목에서 The Admin Console Rule을 따른다. 나머지 항목은 그대로 지킨다.

### Do:
- **Do** 커버가 있는 화면은 커버 색 머리 + 흰 무채색 본문으로 짜고, 커버가 없는 화면은 흰 머리 + 같은 본문으로 짠다.
- **Do** 머리 색은 `useCoverTone`으로 정하고 원색은 The Muted Cover Rule로 눌러 쓴다. 무채색 커버는 `#f3f4f6` / `#18181b`.
- **Do** 머리 글자·아이콘·버튼은 면 명도로 검정/흰색을 골라 4.5:1 이상을 지킨다.
- **Do** 주 버튼·활성 탭·선택 칩·재생 단추는 검정. 어두운 머리 위 주 버튼만 흰 바탕 + 검정 글자.
- **Do** 카드는 회색 채움 타일(18px), 목록은 1px 헤어라인 줄로 나눈다.
- **Do** 글자 없는 둥근 단추에는 `aria-label`과 같은 문구의 툴팁을 단다. 예외는 세로 500px 이하·폭 480px 미만에서 재생 중인 하단 탭.
- **Do** 보조 글자는 `--mb-text-2`(`#6e6e73`)만 쓰고, 메타는 14px 이상으로 둔다(푸터 12px·모바일 11px, 하단 탭 이름 12px만 예외).
- **Do** 작성자·날짜·아티스트처럼 작은 글자 링크는 보이는 크기를 바꾸지 않고 가상 요소로 눌림 영역만 넓힌다(The Tap Area Rule). 위아래가 빈 줄은 `.mb-hit`(위아래 10px, 약 40px), 제목 바로 아래 줄은 제목을 가로채지 않게 `.mb-hit-under`(위 3px·아래 11px, 약 31px)이다. 말줄임 상자(`truncate`)는 안쪽 링크의 넓힌 영역도 자르므로 상자에 `.mb-hit-box`나 `.mb-hit-line`을 함께 붙인다. 어느 경우에도 24px 아래로 두지 않는다.
- **Do** 아이콘은 lucide-react 선 아이콘 하나의 굵기로 쓴다.
- **Do** 빈 상태·로딩·오류를 모든 화면이 같은 부품(`EmptyState`, `Skeleton`, `ErrorNotice`)으로 갖춘다.
- **Do** 모든 전환은 줄인 모션에서 즉시 바뀌게 한다.

### Don't:
- **Don't** 커버 원색을 그대로 머리에 칠하거나 커버 추출 색을 버튼·링크·글자에 쓰지 않는다.
- **Don't** 그라데이션, 글로우, 두 번째 강조색을 쓰지 않는다. 색 면은 커버 머리, 디깅 바탕, 온보딩 스테이지, 리뷰 작성 창의 커버 패널뿐이다. 예외는 랜딩(아래 Don't 목록 앞의 랜딩 항목), 관리 콘솔의 강조색과 의미색이다.
- **Don't** 코발트를 로고 파형 밖에서 쓰지 않는다. 예외는 관리 콘솔, 떠 있는 하단 탭의 고른 탭뿐이다.
- **Don't** 카드·타일·버튼·칩에 그림자나 테두리를 두지 않는다. 타일 안에 타일을 넣지 않는다. 온보딩 마무리 카드의 그림 속 흰 평면 카드만 예외.
  예외는 넷이다. 커버 위에 얹힌 미리듣기 단추는 밝은 커버에서 경계가 사라지지 않도록 검정 10% 1px 테두리와 옅은 그림자를 둔다. 색 머리 안의 머리 선 버튼(Head Line)과 둥근 아이콘 버튼은 `--mb-on-cover-line` 1.5px 안쪽 테두리로 모양을 드러낸다(채움을 쓰면 머리 색과 겹쳐 버튼이 사라짐). 일반 입력칸은 `--mb-input-border` 1px 테두리다(The Field Border Rule). 세그먼트 활성 면은 아주 얕은 그림자다.
- **Don't** 흐림(`backdrop-filter`)을 상단 막대·플레이어·모바일 하단 막대 밖에서 쓰지 않는다. `.mb-glass` 막대는 흰 95% 아래로 내리지 않는다.
- **Don't** `#6e6e73`보다 옅은 회색 글자를 쓰지 않는다(`#86868b`은 흰 바탕 3.6:1).
- **Don't** 화면이 저절로 움직이게 하거나 목록을 순차로 등장시키지 않는다. 랜딩만 예외(스크롤에 맞춘 커버 아치·문단 채움, 화면에 들어올 때 한 번 떠오르는 등장과 같은 묶음 안 80ms 순차, 히어로 첫 묶음의 첫 화면 등장). 디깅의 밀기 안내는 조작법을 알리는 것이라 기기마다 한 번만 움직인다(2026-12-18 사용자 결정).
- **Don't** 이모지나 글리프 문자를 아이콘 대신 쓰지 않는다. 대문자 eyebrow·넓은 자간·제목 위 장식 라벨을 쓰지 않는다.
- **Don't** `alert()`를 쓰지 않는다. 좋아요의 눌림 상태를 추측해 표시하지 않는다. 처음 상태는 서버가 준 값이고, 방금 누른 것만 바로 바꿔 보인 뒤 실패하면 되돌린다.
- **Don't** 따뜻한 종이색 바탕 + 흰 카드 + 코발트 버튼의 이전 체계, `--mmo-*` 토큰, Manrope, `.song-page` 범위 토큰을 쓰지 않는다.

## Known Limits

- 장르 탭은 Wavespace에 저장된 곡만 대상으로 한다. 곡은 리뷰·추천글이 생길 때 저장되므로 iTunes 전체 장르를 둘러볼 수는 없다.
- 토큰 밖 예외 값: 구글 로그인 버튼 색(`index.css`의 `--social-google-*`, 구글 브랜드 가이드), 네이버 버튼 이미지의 초록(공식 PNG 그대로), 카카오 버튼 노랑(`--social-kakao-*`, 카카오 디자인 가이드). 로고 블루(`--mb-logo`, #1d4ed8)는 UI 강조색이 아니라 로고 파형 전용이다(The Ink Rule). 관리 콘솔의 파랑·의미색은 `admin.css`에만 있다(The Admin Console Rule).
- 공연·리스트 편집 등 일부 Components·Screens 문단은 2026-12-14 갱신에서 코드와 하나하나 대조하지 못한 개편 전 표현이 남아 있다. 맨 위 안내의 바꿔 읽기를 따른다.
