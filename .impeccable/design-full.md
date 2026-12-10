---
name: Wavespace
description: 곡을 찾고 평점과 리뷰로 의견을 나누는 한국어 음악 리뷰 커뮤니티의 Musicboard 라이트 테마
colors:
  page-gray: "#f5f4f0"
  surface: "#ffffff"
  surface-sunken: "#efede7"
  hairline: "#e2dfd7"
  field-border: "#8c887f"
  ink: "#171614"
  ink-muted: "#625f58"
  cobalt: "#1d4ed8"
  cobalt-deep: "#1e40af"
  cobalt-link: "#1d4ed8"
  cobalt-wash: "#eaf0fe"
  star-amber: "#e59a00"
  star-edge: "#b57600"
  alert-red: "#c62828"
  logo-blue: "#1d4ed8"
typography:
  display:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.25
  section:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  stat:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "tnum"
  body:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "tnum"
  title:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
  lead:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.375
  meta:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, Segoe UI, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
rounded:
  cover: "4px"
  segment: "6px"
  control: "8px"
  card: "8px"
  round: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-deep}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-sunken}"
  button-ghost:
    textColor: "{colors.ink-muted}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.alert-red}"
    rounded: "{rounded.control}"
    height: "44px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  input-search:
    backgroundColor: "{colors.page-gray}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  tab-active:
    textColor: "{colors.cobalt-link}"
    typography: "{typography.title}"
    padding: "12px 16px"
  tab-inactive:
    textColor: "{colors.ink-muted}"
    typography: "{typography.title}"
    padding: "12px 16px"
  segment-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.segment}"
    padding: "6px 16px"
  track-row-current:
    backgroundColor: "{colors.cobalt-wash}"
    height: "48px"
    padding: "8px 16px"
  cover-placeholder:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.cover}"
---

# Design System: Wavespace

> 이 문서는 출하된 프론트엔드 코드(`frontend/src/index.css`, `frontend/tailwind.config.js`, `frontend/src/components/ui/*`, `frontend/src/pages/*`)에서 도출했다. 설계 문서(`docs/design/musicboard-redesign.md`)와 다르면 코드가 우선한다. 이전의 크림·Manrope·`--mmo-*`·초록 강조색 체계와 곡 상세 전용 `.song-page` 토큰은 모두 폐기되었다.

## Overview

**Creative North Star: "밝은 음반 진열대"**

연한 회색 바탕(page-gray) 위에 흰 카드가 놓이고, 그 위에 커버 아트와 평점이 올라간다. 화면의 색은 거의 커버 아트와 별점(amber)이 가져오고, UI 자체는 코발트 블루 하나로만 말한다. 사용자가 남긴 평점과 리뷰, 곡 커버가 주인공이며 나머지 요소는 그것을 찾고 읽기 쉽게 정렬하는 역할만 한다. 카테고리 표준(Musicboard, Letterboxd)의 완성도를 따르되 외형을 복제하지 않는다.

밀도는 중간이고 면 구분은 테두리가 아니라 바탕색 차이(회색 바탕 / 흰 카드)로 한다. 그림자와 장식 라벨은 없다. 리뷰·게시글이 0~3개뿐인 상태가 흔하므로 빈 상태, 로딩 스켈레톤, 인라인 오류를 모든 화면이 같은 부품으로 갖춘다.

본문은 Pretendard Variable 한 가지, 15px이다. 라틴과 한글의 높이·굵기를 맞추려고 쓰며 서체로 개성을 만들지 않는다. 이름·탭·내비·메타 숫자는 600이다. 위계는 크기와 굵기(400/600/700)만으로 만든다.

**Key Characteristics:**
- 회색 바탕 #f2f3f5 위의 흰 카드(8px 라운드, 테두리·그림자 없음)
- 강조색은 코발트 블루 하나, 별점은 앰버, 오류만 빨강
- 단일 Pretendard Variable, 본문 15px / 1.6, 모든 숫자 tabular-nums
- 표준 높이 44px, 8px 라운드의 버튼과 입력
- 콘텐츠 폭은 화면별로 1200 / 960 / 760px 세 단계
- 아이콘은 lucide-react만 사용, 진입 모션은 히스토그램 막대 하나(로딩 중 로고 파형 제외)이고 나머지 움직임은 사용자 행동에 대한 스프링 피드백뿐
- 곡·앨범 상세 머리만 커버 색이 번진 `DetailHero`(16px 라운드, 커버 그림자)이고 그 안의 보조 글자는 반투명 잉크
- 아티스트 머리만 배경 사진이 있을 때 화면 폭 사진 띠(`ArtistHero`)이고, 그 위 흰 글자는 아래쪽 검정 알파 막이 대비를 받친다

## Colors

차가운 회색 중성색과 흰 면, 코발트 블루 하나, 앰버 별점으로 이루어진 절제된 라이트 팔레트다. 토큰은 `frontend/src/index.css`의 `--mb-*` 변수이며 Tailwind에서는 `mb.*`(예: `bg-mb-surface`, `text-mb-text-2`)로 노출된다.

### Primary
- **코발트** (cobalt, `--mb-accent`): 주 버튼 배경('리뷰 쓰기'·'등록'·'저장'·'무료로 시작하기'), 포커스 링, 활성 탭 밑줄.
- **딥 코발트** (cobalt-deep, `--mb-accent-hover`): 주 버튼 hover 배경.
- **코발트 링크** (cobalt-link, `--mb-accent-text`): 텍스트로 쓰는 강조. 활성 탭 글자, 켜진 액션·좋아요 글자, 링크, '더 보기'. 흰 면 위 텍스트 대비를 충족하도록 코발트보다 어두운 값을 따로 둔다.
- **코발트 워시** (cobalt-wash, `--mb-accent-soft`): 현재 재생·현재 선택 행 배경(TrackRow current)과 텍스트 선택 영역.

### Secondary
- **별 앰버** (star-amber, `--mb-star`): 별점 채움, 평점 분포 막대, 커버 카드의 작은 별. 별과 분포 외에는 쓰지 않는다.
- **별 외곽선** (star-edge, `--mb-star-edge`): 채운 별의 외곽선(`fill-mb-star text-mb-star-edge`). 앰버 면만으로는 흰 바탕과 대비가 2.0:1이라 별 모양이 3:1(WCAG 1.4.11)을 넘도록 진한 앰버 선을 두른다. 강조색이 아니며 별 외곽선 외에는 쓰지 않는다.

### Neutral
- **페이지 회색** (page-gray, `--mb-bg`): 페이지 바탕, 상단 검색 입력 바탕, 스크롤바 트랙.
- **서피스** (surface, `--mb-surface`): 카드, 상단 내비, 대화상자, 입력칸 바탕.
- **서피스 2** (surface-sunken, `--mb-surface-2`): 행·버튼 hover, 커버 이미지 자리, 세그먼트 탭 트랙.
- **헤어라인** (hairline, `--mb-border`): 내비 하단선, 탭 행 하단선, 목록·정보 행 구분선, 빈 별의 면, 아바타 바탕.
- **필드 보더** (field-border, `--mb-input-border`): 입력칸·텍스트 영역 테두리와 빈 별 외곽선 전용. 흰 면과 3:1 이상(흰 바탕 3.5:1, 페이지 회색 3.2:1)의 대비를 내기 위해 헤어라인보다 어둡게 둔다. 빈 별을 헤어라인만으로 그리면 흰 바탕 대비 1.3:1이라 반 별과 빈 별을 가리기 어렵다.
- **잉크** (ink, `--mb-text`): 제목과 본문. 순검정 대신 푸른 기가 도는 짙은 회색.
- **잉크 뮤트** (ink-muted, `--mb-text-2`): 메타, 날짜, 통계 라벨, 비활성 탭, 자리표시자, 아이콘.

### Semantic
- **경고 레드** (alert-red, `--mb-danger`): 오류 문구, 삭제·탈퇴 액션. 오류와 파괴적 행동 외에는 쓰지 않는다.

### Data & Brand Colors
UI 강조색이 아니라 데이터나 브랜드 자산이 가져오는 색이다. 아래 세 곳 밖으로 번지게 하지 않는다.
- **커버 번짐** (`DetailHero`, `AttachedSongCard`): 커버 아트 자체를 흐리게 깐 색. 토큰이 아니라 그 곡의 커버가 정한다.
- **아바타 색** (`--mb-avatar-{색}` 바탕 / `--mb-avatar-{색}-ink` 글자, `index.css`): `Avatar.jsx`가 이름 해시로 고르는 10쌍(연한 바탕 100 / 진한 글자 800 계열, 모든 쌍 7:1 이상). 작성자를 구별하는 데이터 색이며 버튼·배지에 쓰지 않는다. 배열 순서가 해시의 인덱스라 순서를 바꾸면 기존 사용자의 색이 바뀐다.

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

- **로고 블루** (`--mb-logo`, #0001fb): `BrandLogo`의 파형과 시작 화면 로고에만 쓰는 브랜드 자산 색. UI 코발트(#0077cc)를 대신하지 않는다. 시작 화면(`index.html`)과 파비콘은 CSS가 읽히기 전에 그려져 같은 값을 직접 쓴다.

### Tinted Surface Text
커버 색이 번진 면(`.mb-tint`: `DetailHero`, `AttachedSongCard`) 안에서는 `--mb-text-2`를 반투명 잉크 `rgb(22 24 27 / 0.72)`로 바꾼다. 회색 대신 바탕 색을 머금은 보조 글자가 된다. 번짐 불투명도 상한은 그 위에 놓이는 가장 약한 글자를 검은 커버 기준으로 계산해 정한다. 히어로는 30%(흰 면 위 반투명 잉크), 첨부 곡 카드는 25%(서피스 2 위 14px 반투명 잉크 '첨부한 곡')이고 카드는 15%를 쓴다. 번짐 면 위 글자에는 링크 코발트처럼 고정된 색을 쓰지 않는다. 고정색은 바탕이 어두워지면 대비가 함께 떨어진다. 반대로 번짐을 10% 아래로 내리면 보이지 않는 이미지를 받는 셈이라 그때는 번짐을 없앤다. 번짐을 더 진하게 올리거나 블러를 다른 방식으로 바꾸면 이 대비부터 다시 잰다. 블러는 가장자리가 투명하게 풀려 같은 불투명도라도 늘린 썸네일보다 옅다.

### Named Rules
**The One Blue Rule.** UI의 강조색은 코발트 하나다. 두 번째 강조색이나 색 배경 면을 추가하지 않는다. 별점의 앰버, 커버 번짐, 아바타 색, 로고 블루는 데이터·브랜드 색이지 UI 강조색이 아니다.

**The Link-Text Rule.** 흰 면 위의 글자 강조는 `accent-text`를, 면(버튼 배경·밑줄)에는 `accent`를 쓴다. 두 값을 바꿔 쓰지 않는다.

**The Field Border Rule.** 입력칸 테두리만 `input-border`다. 카드·목록의 구분은 `border`가 맡는다. 예외는 빈 별 외곽선 하나로, 별 모양도 입력칸처럼 3:1(WCAG 1.4.11)을 넘어야 하는 그래픽이라 같은 색을 쓴다.

## Typography

**Display / Body Font:** Pretendard Variable 하나 (`'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`). 가변 woff2를 92개 dynamic subset(`unicode-range`)으로 나눠 `frontend/public/fonts/pretendard-43768097`에서 직접 서비스하고 `font-display: swap`으로 그린다(`frontend/src/pretendard.css`). 화면에 쓰인 글자의 조각만 받으므로 특정 파일을 preload하지 않는다. 라이선스(OFL)는 `frontend/public/fonts/Pretendard-LICENSE.txt`.

**Character:** 중립적인 운영체제 기본 고딕. 서체 대비가 아니라 굵기(400/600/700)와 크기로 위계를 만든다. 전역에 `word-break: keep-all`, `font-variant-numeric: tabular-nums`, `antialiased`가 걸려 있다.

### Hierarchy
- **Display** (700, 28px → 40px(sm), 1.25): 곡명·'음악 찾기'·'커뮤니티'·아티스트명 같은 화면의 h1. 랜딩 히어로는 28 → 32(360px 이상) → 44px(sm). 게시글 상세·프로필·글쓰기는 28px 고정.
- **Section** (600, 20px): 섹션 제목 h2('인기 리뷰', '정보', '댓글'). `SectionHeader`가 쓴다.
- **Stat** (700, 22px, 고정폭 숫자): `StatTriplet`의 값. 라벨은 14px 뮤트.
- **Body** (400, 15px, 1.6): 기본 본문과 폼 입력. 리뷰·게시글 본문은 최대 68ch, 줄바꿈 보존(`whitespace-pre-wrap`), 줄 간격 relaxed.
- **Title** (600, 15px): 카드 제목, 폼 라벨, 탭·버튼 글자(버튼 600), 곡명·작성자명.
- **Lead** (600, 17px): 리뷰·빠른 평가 대화상자와 알림 패널 제목, 피드·리스트 카드 제목, 홈 사이드 제목, 글쓰기 머리 제목, 공연·세트리스트의 날짜·장소 줄(sm 이상). 글쓰기 본문 입력칸도 17px(400, 1.75)이다.
- **Meta** (400, 14px): 날짜, 아티스트, 통계 줄, 카운터, 보조 안내, 툴팁. 메타 글자는 14px 아래로 내리지 않는다.
- **Badge** (600, 12px): 게시글 '인기'·'새 글' 배지, 알림 수, 관리 화면 배지에만 쓰는 예외 크기. 알림 수(`CountBadge`)는 20px 종 아이콘 모서리에 걸친 18px 원에 '9+'까지 두 글자를 담는 크기라 14px로 올리면 원을 넘거나 원을 키워 아이콘을 가린다. 개수는 감싼 단추·링크의 `aria-label`('알림, 안 읽음 3개')로도 읽혀 배지 글자는 보조 표시다. 첨부 카드의 '첨부한 곡'과 출처 표기(미리듣기 제공·사진 크레딧·추천 데이터)는 메타라 14px다.
- **키보드 표시** (`.mb-kbd`, 14px, 굵기는 주변 글자를 따름): 상단 바 'Ctrl K', 푸터 '단축키 ?', 검색 팔레트 '↑ ↓ Enter Esc', 글쓰기 'Ctrl Enter', 디깅 단축키 안내, 단축키 대화상자. 키 이름은 읽어야 쓸 수 있는 정보라 Badge 예외가 아니라 메타 하한을 따른다. 22px 줄 높이의 서피스 2 키캡(헤어라인 테두리, 4px 라운드)이라 옆 글자와 같은 크기여도 키로 구별된다.

### Size Tokens
글자 크기는 `frontend/tailwind.config.js`의 rem 토큰(`text-*`)으로 쓴다. 브라우저의 기본 글자 크기 설정을 따르도록 px 임의 값(`text-[15px]`)은 쓰지 않는다. 토큰은 글자 크기만 정하고 줄 높이는 각 요소의 `leading-*`나 상속값이 맡는다. 전역 본문(`body`)과 `index.css`의 글자 크기도 rem이다. 기본 16px에서 값은 아래 px와 같다.

| 토큰 | rem | 16px 기준 | 쓰는 곳 |
|---|---|---|---|
| `text-body` | 0.9375 | 15px | Body: 본문, md 이상 입력칸 |
| `text-title` | 0.9375 | 15px | Title: 카드 제목, 라벨, 탭·버튼 글자 |
| `text-lead` | 1.0625 | 17px | Lead |
| `text-section` | 1.25 | 20px | Section, 평점 패널 값(모바일) |
| `text-stat` | 1.375 | 22px | Stat |
| `text-headline-sm` | 1.5 | 24px | 공연 상세 h1·글쓰기 제목 입력(모바일), 평점 패널 값(sm 이상) |
| `text-headline` | 1.75 | 28px | 화면 h1(모바일)과 28px 고정 h1 |
| `text-display-sm` | 2 | 32px | 랜딩 h1(360px 이상), 곡·앨범 h1(모바일), 리스트·회원 상세 h1(sm 이상), 공연 상세 h1(sm) |
| `text-display-md` | 2.25 | 36px | 프로필 이름(sm 이상) |
| `text-display` | 2.5 | 40px | 화면 h1(sm 이상) |
| `text-display-lg` | 2.75 | 44px | 랜딩·곡·앨범 h1(sm 이상) |

Meta(14px)와 Badge(12px)는 Tailwind 기본 `text-sm`·`text-xs`(기본 줄 높이 포함)를 쓴다. 아바타 첫 글자는 px로 정한 원 크기에 비례하는 인라인 크기라 예외다.

### Named Rules
**The Plain Label Rule.** 라벨·탭·상태 글자는 보통의 한국어 문장 표기로 쓴다. 대문자 eyebrow, 넓은 자간, 장식 라벨을 쓰지 않는다. (자간 조정은 로고 'Wavespace'의 `tracking-tight` 한 곳뿐이다.)

**The Tabular Numbers Rule.** 개수·평점·날짜·시간 등 모든 숫자는 전역 설정의 tabular-nums로 정렬한다. 숫자 열을 만들 때 다른 서체를 쓰지 않는다.

## Layout

바탕은 페이지 회색, 콘텐츠는 가운데 정렬 컨테이너(`mx-auto`)에 좌우 거터 16px(md 이상 24px), 하단 여백 64px(`pb-16`), 상단 여백 24~40px이다. 폭은 화면 성격에 따라 세 단계다.

- **1200px:** 곡 상세, 곡 찾기, 아티스트, 홈(대시보드·랜딩), 리스트 탐색·상세, 프로필(내 프로필·사용자 프로필), 상단 내비. 커버 그리드를 쓰는 탐색형 화면. 리스트 상세는 본문 유동 | 340px 사이드의 2열이다.
- **탐색 화면 공용 틀(`BrowseLayout`):** 음악 순위 · 리뷰 · 리스트 · 커뮤니티 목록이 같은 틀을 쓴다. 1200px · 거터 16/24px · 위 32px 아래 64px. lg 이상은 `minmax(0,1fr) | 300px` 2열에 열 간격 24px다(1280px 화면에서 본문 828px, 사이드 300px). 첫 줄은 왼쪽 h1과 오른쪽 '필터' h2(둘 다 20px/700, 행간 28px), 그 아래 16px에서 본문 첫 카드와 사이드 첫 카드가 같은 선으로 시작한다. 사이드는 접힌 `FilterDisclosure` 카드를 12px 간격으로 쌓고, 만들기·글쓰기가 있으면 그 아래 전폭 Primary 단추 하나만 둔다. lg 미만은 '필터' 제목을 숨기고 사이드가 제목과 본문 사이에 한 줄 필터로 온다.
- **760px:** 커뮤니티 목록·글 상세·글쓰기, 곡 상세의 리뷰 탭. 글을 읽는 단일 열.
- **432px:** 로그인·회원가입 `AuthCard`(안쪽 폭 약 384px, 패딩 24px).

커버 그리드는 `grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6`(프로필의 좋아요한 곡·나중에 듣기는 2 → sm 3 → md 4 → lg 6열, 최애 네 칸은 최근 활동과 같은 2 → sm 4 → md 6열 격자). 인기 리뷰·랜딩 기능 소개는 `md:grid-cols-3`. 곡 상세 '홈' 탭은 `lg`에서 본문 유동 | 320px 사이드(액션 목록)의 2열이며 모바일에서는 사이드가 먼저 온다(`lg:order`). 곡 상세 헤더는 커버 120px(sm 200px) + 제목 블록, `lg`에서 오른쪽에 320px 통계·'리뷰 쓰기' 블록이 붙는다.

그리드는 기본 열을 `grid-cols-1`로 두고, 넓은 화면의 유동 열도 `minmax(0,1fr)`처럼 최소 폭 0으로 쓴다(`grid-cols-2` 같은 Tailwind 기본 열은 이미 `minmax(0,1fr)`). 열을 비워 두면 암시적 `auto` 열이 되어, 안쪽 말줄임(`truncate`) 제목의 전체 길이만큼 열이 넓어지고 휴대폰에서 화면 밖으로 밀린다. 곡명이 긴 라이브·리마스터 음원이 흔해서 데이터가 쌓일수록 드러나는 문제다.

간격 리듬은 8 / 12 / 16 / 24 / 48px이다. 카드 안쪽 16px, 카드 사이 12~16px, 섹션 제목과 내용 사이 12px, 섹션 사이 48px(`space-y-12`), 탭과 본문 사이 24px. 내비는 높이 64px로 상단 고정(sticky)이고, 768px 미만에서는 검색 아이콘과 메뉴 시트로 접힌다.

## Elevation & Depth

평면 체계다. 깊이는 바탕색 차이(페이지 회색 → 흰 카드 → 서피스 2 hover)로만 만든다. 테두리는 내비 하단선, 탭 행 하단선, 목록 구분선, 팝오버(사용자 메뉴·알림·들은 날 달력), 입력칸, 첨부 곡 카드에만 쓰고 카드에는 쓰지 않는다. 팝오버도 그림자 없이 헤어라인 테두리와 8px 라운드다. 대화상자는 `backdrop:bg-black/40` 어둡힘으로 분리한다.

그림자는 상세 히어로의 커버 하나뿐이다(곡 `shadow-lg`, 앨범 `shadow-xl`). 커버가 자기 색으로 번진 바탕 위에 놓여 바탕색 차이로는 경계가 생기지 않기 때문이다. 흰 면 위의 커버(리뷰 대화상자, 목록, 카드)에는 그림자를 주지 않는다.

### Named Rules
**The Tone-Not-Shadow Rule.** 면의 구분은 바탕색 차이가 맡는다. 카드·버튼·팝오버·흰 면 위의 커버에 `box-shadow`를 쓰지 않는다. 예외는 상세 히어로의 커버 하나다.

## Shapes

작고 일정한 라운드다. 카드·대화상자·팝오버·목록 묶음과 버튼·입력·검색칸은 모두 8px(`rounded-lg`), 화면에서 가장 큰 면인 상세 히어로만 16px(`rounded-2xl`), 세그먼트 탭 버튼은 6px, 커버 이미지와 막대 윗모서리는 4px(`rounded`), 아바타와 미리듣기 버튼만 완전한 원이다. 곡 상세의 '뒤로' 버튼과 공연 화면의 칩(기간 필터·아티스트)이 알약형이다. 공연 포스터는 정사각형이 아니라 3:4 틀(4px 라운드)이다. 활성 탭 밑줄은 3px 코발트이고 나머지 선은 1px 헤어라인이다. 커버 아트는 항상 정사각형(`aspect-square`)이며 이미지가 없거나 실패하면 서피스 2 면 가운데 음표 아이콘을 둔다.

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
- `SubmitButton`: idle → loading → done. 문구가 내려가며 스피너가 앞자리를 열고, 완료되면 체크가 그려지며 '등록됨'이 올라온다. 버튼은 44px 높이, 8px 라운드 코발트 그대로이고 원으로 줄어들지 않는다. 완료 표시를 500ms 보여 준 뒤 닫거나 이동한다.
- `ExpandableComment`: 여섯 줄 클램프를 더 보기로 풀 때 높이가 settle로 펼쳐진다. 접을 때는 글이 그대로인 채 높이만 줄고 끝나면 말줄임이 돌아온다. 도중에 다시 눌러도 현재 높이에서 이어진다.
- `kick()`(`frontend/src/utils/kick.js`): 한계를 넘었을 때 요소를 8px 옆으로 한 번 튕기고 settle로 돌아온다. 필수값 누락(평점 묶음·본문 입력창·제목)과 글자 수 한도에서 더 입력하려 할 때(카운터)에 쓴다. 좌우로 흔들지 않는다.
- `Select`: 팝오버가 enter 150ms 불투명도 + fade(scale 0.95 → 1, 위로 4px)로 트리거 쪽 모서리에서 열리고, exit 100ms로 닫힌다(`.mb-select-pop`의 `data-state` 키프레임. 닫힘 키프레임이 끝날 때까지 Radix가 목록을 남겨 둔다). 위로 뒤집혀 열리면 아래에서 올라온다. 꺾쇠는 180° 돈다(`.mb-chevron-flip`). 가리킨 항목 뒤의 서피스 2 면 하나가 settle로 다음 항목까지 미끄러진다(`.mb-select-active`, 검색 팔레트 활성 행과 같은 방식).
- `SegmentedControl`: 흰 면 하나가 고른 칸으로 settle로 미끄러진다(`.mb-seg-indicator`, segment 탭과 같은 표시자).
- 글자 수 카운터: 남은 글자가 50자 이하일 때만 '남은 글자 N자'가 나타나고 숫자는 드럼으로 바뀐다.

**규칙**
- 사용자가 누르거나 올리거나 값을 바꿀 때만 움직인다. 자동 재생은 히스토그램 막대 하나다. 예외는 둘이다. 불러오는 동안만 도는 로딩 표시(시작 화면과 메뉴바 로고 파형)와, 사용자가 튼 미리듣기가 나오는 동안만 오르내리는 재생 중 막대(`NowPlayingBars`, 로고와 같은 파형)다. 모두 동작 줄이기 설정에서 멈춘다.
- 넘침은 위치·크기에만 준다. 색과 불투명도는 넘치지 않는다.
- 한 컨트롤 안에서 짧게 이어지는 것(별 다섯 개 채움, 자리별 숫자) 외에는 순차 등장을 쓰지 않는다.
- `prefers-reduced-motion: reduce`이면 이동·확대·회전·킥을 끄고 스피너는 불투명도 맥동으로 바꾸며 색·불투명도 교체와 상태 문구만 남긴다. 체크는 그려지지 않고 바로 보인다.

## Components

모두 `frontend/src/components/ui/`에 있고 `index.js`로 묶여 나온다.

### Buttons
차분하고 표준적이다. 높이 44px(`h-11`), 좌우 16px, 8px 라운드, 15px/600, 아이콘·텍스트 간격 8px.
- **Primary:** 코발트 배경, 흰 글자. 영역마다 하나. hover는 딥 코발트.
- **Secondary:** 서피스 배경 + 헤어라인 테두리, 잉크 글자. hover 서피스 2. '취소', '로그인', '곡 둘러보기'.
- **Danger:** Secondary와 같되 글자가 경고 레드.
- **Ghost:** 배경·테두리 없는 뮤트 글자. hover 서피스 2 + 잉크. '수정', '삭제', '다시 시도', 보관 해제. 보통 `h-9 px-3`로 줄여 쓴다.
- **Loading / Disabled:** `loading`이면 회전 `LoaderCircle`과 함께 비활성, 비활성은 불투명도 50%와 `not-allowed` 커서. 진행 문구는 '저장 중'·'로그인 중' 형태.
- `to`를 주면 `Link`로 렌더한다.

### Cards / Containers
`Card`: 서피스 배경, 8px 라운드, 기본 패딩 16px, 테두리·그림자 없음. `padded={false}`로 목록을 `divide-y divide-mb-border overflow-hidden`과 함께 담는다. `ReviewCard`, `EmptyState`, 랜딩 기능 항목, 게시글 행이 같은 껍데기를 쓴다.

### Inputs / Fields
- **Style:** 서피스 배경, 1px `input-border` 테두리, 8px 라운드, 좌우 12px, 높이 44px(텍스트 영역은 상하 8px), 15px, 자리표시자는 뮤트. 라벨은 위에 15px/600, 입력과 8px 간격. 모양은 `frontend/src/components/ui/fieldClass.js`의 `FIELD_CLASS` 하나에서 가져오고 높이·여백만 쓰는 곳에서 덧붙인다.
- **Mobile size:** 768px 미만에서 입력 글자는 16px다(`FIELD_CLASS`의 `text-base md:text-body`, `.mb-textarea`의 미디어 쿼리). iOS Safari가 16px 미만 입력칸에 포커스하면 화면을 확대하고 되돌리지 않기 때문이다. 새 입력칸도 16px 아래로 내리지 않는다.
- **Search:** 곡 찾기 입력은 높이 48px 서피스 바탕·테두리 없음, 상단 내비 검색은 높이 44px 페이지 회색 바탕. 둘 다 왼쪽 돋보기 아이콘, `role="search"`. 두 입력은 3:1 테두리 규칙의 예외다. 돋보기 아이콘과 자리표시자로 식별하며, 새 입력칸은 이 예외를 따르지 않는다.
- **Focus:** 전역 `:focus-visible` 코발트 2px 외곽선, 2px 간격. 탭·내비 항목처럼 가장자리에 붙은 요소는 오프셋 -2px.
- **Error:** 필드 아래 14px 경고 레드 문구(`ErrorNotice`, `role="alert"`). `alert()`는 쓰지 않는다.

### Navigation
상단 고정 64px 흰 바, 하단 헤어라인. 왼쪽 'Wavespace' 로고(20px 800), 검색칸(280px, 1024px 미만은 44px 검색 아이콘 단추), '음악 ⌄'·'리뷰'·'리스트'·'공연'·'커뮤니티'(15px/600, 높이 44px, 간격 20px · 1024px 이상 24px, 현재 페이지는 잉크, 나머지는 뮤트이고 hover에서 잉크), 오른쪽에 로그인 상태면 알림과 사용자 메뉴(1024px 이상 아바타+이름, 미만은 44px 아바타만 · 이름은 `aria-label`. 내 프로필·프로필 수정·로그아웃(모바일 시트와 같은 이름·경로), Esc·바깥 클릭으로 닫힘), 아니면 '로그인'(Secondary)·'회원가입'(Primary). 768px 미만은 검색 아이콘과 햄버거 시트로 바뀐다.
- **음악 메뉴(`MusicMenu`):** '음악'은 링크가 아니라 '음악 ⌄' 한 덩어리의 44px 높이 단추(`aria-expanded`·`aria-controls`)다. 글자와 꺾쇠 어디를 눌러도 패널을 여닫고 화면은 바뀌지 않는다. W3C APG 내비게이션 공개 패턴이라 `menu` 역할이 아니라 링크 목록이다.
  - 항목: 맨 위에 '음악 찾기'(`/songs`)와 그 바로 아래 '새로 나온 앨범'(`/new-releases`) 두 줄, 헤어라인, 그 아래 순위 묶음 셋('이번 주 인기' · '평점 순위' · '많이 평가된', 14px 뮤트 묶음 제목)마다 앨범 · 곡 · 아티스트 세 줄. 데스크톱 패널은 묶음 셋을 나란히, 모바일 시트는 위아래로 쌓는다. 순위 항목은 `/rankings`의 대상·정렬 조합이다.
  - 아이콘: 18px 선 아이콘. 음악 찾기는 나침반, 새로 나온 앨범은 달력(`CalendarDays`), 순위는 대상(앨범 디스크 · 곡 음표 · 아티스트 마이크)을 나타내 묶음마다 같은 모양을 쓴다. 뮤트 회색이고 hover에서 잉크, 현재 항목에서는 글자와 함께 코발트다. 뮤직보드처럼 아이콘마다 색을 주지 않는다(One Blue Rule).
  - 패널: 240px, 서피스 + 헤어라인 테두리 + 8px 라운드, 안쪽 6px, 그림자 없음, 단추 아래 8px(이 여백도 패널 영역이라 마우스가 내려가는 동안 닫히지 않음). 아이콘 왼쪽 끝이 '음악' 글자 왼쪽 끝과 맞도록 패널을 18px 왼쪽으로 뺀다. 항목 44px·15px·좌우 12px·6px 라운드, hover 서피스 2. 지금 보는 순위(대상·정렬 일치)는 600 링크 코발트 + `aria-current="page"`.
  - 열기·닫기: 마우스는 120ms 머물면 열리고 벗어난 뒤 200ms에 닫힌다. 단추를 누르면 열리고, 올려서 열린 상태에서 누르면 닫지 않고 붙잡아 둔다. Esc(단추로 포커스 복귀)·바깥 누름·포커스 이탈·화면 이동으로 닫힌다. 열린 단추에서 ↓는 첫 링크로 간다.
  - 모션: `Select` 팝오버와 같은 `.mb-menu-pop`(열림 fade 스프링 + scale 0.95, 닫힘 100ms exit), 꺾쇠 180°(`.mb-chevron-flip`).
  - 현재 메뉴 표시: `/songs`·`/rankings`·`/new-releases`에서, 그리고 패널이 열린 동안 '음악'이 잉크로 표시된다.
  - 모바일 시트: 누를 수 없는 '음악' 제목(`role="group"`의 이름) 아래에 일곱 항목을 12px 들여 늘 펼쳐 둔다. 앨범·곡 사이 선은 들여쓴 위치에서 시작해 시트의 구역 구분선과 구별된다. 시트는 화면 높이를 넘으면 안에서 스크롤한다.
### Tabs
`Tabs`는 `role="tablist"`와 방향키·Home·End 이동을 지원한다.
- **underline:** 탭 행 하단 헤어라인에 겹치는 3px 밑줄. 활성은 코발트 밑줄 + 링크 코발트 글자, 비활성은 뮤트, hover 잉크. 상세·목록·프로필·검색 대상 탭.
  - **fill:** 탭 5개 이하일 때 줄 너비를 똑같이 나눠 가진다(SEED Tabs 기준). 칸 좌우 패딩 4px(sm 이상 8px), 글자는 줄바꿈하지 않는다. 칸은 글자 폭 아래로 줄지 않아, 좁은 화면·200% 확대처럼 줄이 모자라면 글자를 자르지 않고 줄을 가로로 넘긴다(스크롤바 숨김, 오른쪽 끝 흐림 힌트, 고른 탭이 보이도록 이동). 검색 팔레트의 범위 탭 '전체 · 음악 · 회원 · 리스트'가 쓰고, 아티스트 탭은 768px 미만에서만 같은 방식이다.
  - **개수:** 탭 이름 뒤 한 칸 띄고 뮤트 400 숫자(14px). 활성 탭에서도 숫자는 뮤트로 두어 코발트는 이름과 밑줄에만 쓴다. 상한을 넘으면 '10+'. 검색 중에는 숫자를 숨기되 자리를 남겨 탭 이름이 흔들리지 않게 한다.
- **segment:** 서피스 2 트랙(8px 라운드, 패딩 4px) 안의 6px 라운드 버튼. 활성은 서피스 배경 + 잉크. 정렬·글 분류처럼 값을 고르는 묶음.

`SegmentedControl`은 segment와 모양이 같은 별도 부품이다. 화면을 바꾸지 않고 같은 목록을 다르게 볼 때 쓴다(순위 정렬).
- 의미: `role="radiogroup"` 안의 `role="radio"` 버튼으로 읽힌다.
- 키보드: 방향키로 옮기면 바로 선택되고, Tab 순서에는 고른 칸만 들어간다.
- 높이: 칸은 36px이고, 가상 요소로 눌림 영역을 44px까지 넓힌다.
- 모션: 활성 흰 면이 칸 사이를 미끄러진다(`.mb-seg-indicator`).

### Stat Triplet (Signature)
`StatTriplet`: 세로 구분선(헤어라인)으로 나뉜 N칸 `dl`. 값 22px/700을 위에, 라벨 14px 뮤트를 아래에 두고(DOM은 `flex-col-reverse`) 접미사(예: '점')는 뮤트 400. 곡 상세 헤더와 프로필 머리 오른쪽에 쓴다. 값이 null·undefined면 컴포넌트가 '—'(em dash)를 그린다. 앱 셸(`App.jsx`)에는 본문으로 건너뛰기 링크가 있어 첫 포커스에 나타난다.

### Rating
- **RatingStars:** 16px(sm)·20px(md) 별 다섯 개. 값은 0.5 단위로 반올림해 꽉 찬 별·반 별·빈 별로 그린다. 채움은 앰버, 빈 별은 헤어라인 면 + 필드 보더 외곽선(흰 바탕 3.5:1)이고, 반 별은 채운 별(외곽선 `star-edge` 유지)을 왼쪽 50%만 잘라 빈 별 위에 겹친다(`StarIcon`). `role="img"`, `aria-label="5점 만점에 3.5점"`. 점수 표기는 정수면 "4", 반이면 "4.5"(`frontend/src/utils/rating.js`), 평균은 소수 첫째 자리.
- **RatingInput:** 32px 별 다섯 개의 `radiogroup`. 별마다 왼쪽·오른쪽 반쪽이 각각 숨겨진 라디오(0.5~5.0, 10개, `aria-label="3.5점"`)이고, 화살표 한 번에 0.5씩 움직인다. 반쪽 하나의 눌리는 영역은 최소 24×44px(별 칸 너비 최소 48px). 마우스는 반쪽 hover 미리보기, 터치는 반쪽 탭. 포커스는 별 칸 외곽선. 빈 별은 투명 채움 + 뮤트 선. 폭이 좁은 온보딩 카드는 `half={false}`로 별 하나가 라디오 하나인 정수 입력을 쓰고, 표시는 반 별도 그대로 보인다. 정수 입력도 별 칸 하나가 최소 24×44px이라 별 줄은 120px 이상이고, 온보딩 평가 그리드는 카드가 그보다 좁아지지 않도록 420px 미만에서 2열이다.
- **RatingHistogram:** 높이 96px에 10개 세로 막대(0.5점~5.0점, API `distribution` 10칸 배열). 앰버, 평가가 없으면 12% 높이의 헤어라인 회색. 값이 있으면 최대값 대비 비율(최소 6%, 0이면 2%). 아래에 '0.5★ … 5★' 축, 막대 툴팁은 "3.5점 · n명", 전체를 하나의 요약 문구(10칸)로 읽어 준다. 막대 등장은 `.mb-bar`(아래에서 자라는 scaleY, 300ms)이고 `prefers-reduced-motion`이면 끈다. 사이트에서 저절로 재생되는 유일한 모션이다.

### Cover Art / Cover Card
`CoverArt`는 정사각형, 4px 라운드, `loading="lazy"`, 로드 실패 시 플레이스홀더로 대체. 첫 화면의 가장 큰 이미지인 곡·앨범 `DetailHero` 커버만 `priority`(`loading="eager"` + `fetchpriority="high"`)로 먼저 받는다. `CoverCard`는 커버 + 제목(600, 2줄 말줄임) + 아티스트(14px 뮤트) + 통계 줄(앰버 별 · 평균 · '리뷰 N' 또는 '리뷰 없음')을 세로로 쌓은 링크 카드로, 카드 면 없이 바탕 위에 놓인다.

### List Card / List Row
- **ListCard:** 서피스 카드(12px 패딩, 8px 라운드, 호버에서만 `surface-2`). 위에 커버 네 칸을 4px 간격 한 줄로 놓고(겹치지 않음, 비는 칸은 `mb-bg` 빈 정사각형), 아래에 제목(600, 2줄 말줄임)과 14px 뮤트 메타 한 줄('작성자 · 순위 · 12개 · 좋아요 3')을 둔다. 항목이 없으면 메타는 '항목 없음 · 나만 볼 수 있음'. 카드 전체가 링크이고 커버는 `aria-hidden`이다. 프로필·"담긴 리스트"는 2~3열 그리드, 피드는 활동 카드 안에 같은 카드를 그대로 쓴다.
- **ListFeedCard (리스트 탐색·상세 사이드):** 리스트 탐색에서는 리스트마다 따로 선 서피스 카드(8px 라운드, 16px 간격), 상세 사이드에서는 서피스 목록 묶음 안의 한 행이다(16→20px 패딩, 사이드는 16px). 순서는 아래와 같다.
  - 겹친 커버 줄(`CoverFan`)
  - 제목(17px/600, 사이드 15px, 링크가 카드 전체를 덮음)
  - '순위 리스트'·'비공개' 표시
  - 설명: 15px 뮤트, 4줄(사이드 3줄) 말줄임에 '더 보기'로 스프링 펼침
  - 아바타 32px + 작성자
  - 아래 줄 왼쪽에 좋아요·댓글 수(댓글은 `#comments` 링크), 오른쪽에 '곡·앨범 N개'

  더 보기·작성자·댓글 링크만 카드 링크 위층(z-10)에서 따로 눌린다. 응답의 `previewImages`는 앞 10장, `description`이 함께 온다(홈 피드·링크 미리보기는 4장 그대로).
- **CoverFan:** 리스트 앞 커버를 겹쳐 펼친 줄. 첫 장이 맨 위에 쌓인다.
  - 크기: 72px·간격 39px·7장(모바일), 88px·간격 52px·10장(sm 이상), 사이드는 64px·간격 36px·7장.
  - 겹친 경계는 그림자 대신 2px 서피스색 외곽선(Tone-Not-Shadow)이고, 라운드는 4px.
  - 카드에 올리면 장마다 4px씩 settle 스프링으로 벌어진다. 마우스 기기만, 동작 줄이기면 정지. Kibo UI 아바타 스택의 hover 펼침을 커버에 옮긴 것이다.
- **리스트 항목 막대(`ListToolbar`):** 서피스 막대 한 줄에 `InlineSelect` 넷(정렬 · 종류 · 장르 · 발매 연도)과 오른쪽 격자/목록 전환(44px 아이콘, `aria-pressed`, 켜지면 링크 코발트)이 놓인다. 좁으면 줄바꿈된다.
  - 정렬: 리스트 순서·역순·평점 높은/낮은 순·제목순·발매 최신/오래된 순·최근/먼저 담은 순. 값이 없는 항목은 어느 방향이든 맨 뒤다.
  - 장르·연도: 이 리스트에 있는 값만 고를 수 있다. 연도는 연대 묶음 안에 연도가 들어 있다.
  - 상태 보존: 고른 값과 보기·페이지는 주소(`?sort=&type=&genre=&year=&view=&page=`)에 남고, 기본값은 주소에서 빠진다. 필터가 걸리면 '전체 N개 중 M개'와 '필터 초기화'를 보인다.
- **InlineSelect:** '정렬 **리스트 순서** ▾'처럼 라벨(14px 뮤트) + 고른 값(600 잉크) + 꺾쇠가 한 줄인 44px 선택 상자다.
  - 폭은 고른 값 글자만큼이고, 그 위에 투명한 네이티브 select를 겹친다. 모바일에서는 기기 기본 목록이 열리고, select는 768px 미만에서 16px다.
  - 접근 이름은 라벨이고, 포커스 고리는 label에 그린다.
- **Select:** `InlineSelect`와 같은 '지역 **전체** ▾' 트리거지만, 목록을 직접 그리는 선택 상자다(공연 지역).
  - 기능: Radix Select가 맡는다. 키보드 이동, 글자 입력으로 항목 찾기, Esc·바깥 클릭으로 닫기, 닫힌 뒤 트리거로 포커스 복귀를 처리한다. Radix는 빈 문자열 값을 받지 않아 '전체'는 `__all__`로 주고받는다.
  - 팝오버: 트리거 아래 8px, 왼쪽 정렬, 화면 가장자리에서 8px 띄운다. 서피스 + 헤어라인 테두리 + 8px 라운드이고 그림자는 없다. 폭은 트리거 폭과 176px 중 큰 값이다. 높이는 최대 480px(화면에 남은 높이가 더 작으면 그만큼)이고, 넘치면 목록 안에서 스크롤한다.
  - 항목: 44px, 15px이다. 고른 항목은 600 링크 코발트 + 오른쪽 체크로 표시한다. 가리킨 항목 뒤에 서피스 2 면이 깔린다.
  - 모바일에서도 기기 기본 목록 대신 같은 팝오버를 쓴다.
- **Pagination:** SEED Design 기준을 따른다.
  - `<nav>`에 화살표를 포함한 9칸(480px 미만 7칸)을 고정한다. 처음·끝 페이지에서는 화살표 자리를 빈칸으로 남겨 버튼이 흔들리지 않는다.
  - 넘치는 번호는 … 로 줄인다(예: '1 2 3 4 5 … 14').
  - 44px 칸에 현재 페이지는 코발트 면 + 흰 글자 + `aria-current="page"`, 목록 아래 가운데에 둔다.
- **리스트 항목 격자(`ItemGrid`):** 3/4/5열이다.
  - 커버(300px 이미지) 아래 제목(14px/600, 1줄 말줄임)과 아티스트(14px 뮤트)를 가운데 정렬한다.
  - 순위 리스트는 커버 아래 가장자리에 걸친 24px 원형 번호 배지(흰 면, 페이지 회색 외곽선, 12px)를 단다. 정렬을 바꿔도 번호는 리스트 순위다.
  - 메모는 목록 보기에서만 보인다.
- **리스트 항목 목록(`ItemRows`):** 서피스 카드 하나 안의 `ol`이다.
  - 행 구성: (번호 18px/700 뮤트, 32px 칸) · 64px 커버 · 제목(링크가 행 전체로 확장) · '종류 · 아티스트 · 연도' · 메모(15px 본문색), 오른쪽에 평가가 있으면 앰버 별 + 평균. 호버는 `surface-2`다.
  - 메모는 링크 위에 얹어 글자를 선택할 수 있다.
  - 기본 보기: 순위 리스트나 메모가 있는 리스트는 목록, 그 밖에는 격자다.
- **편집기 행:** 번호 · 48px 커버 · 제목 · 위·아래·빼기 44px 아이콘 버튼 · 메모 텍스트 영역(300자, 2행). 좁은 화면에서는 버튼이 둘째 줄 오른쪽으로 내려간다. 순서는 버튼으로만 바꾸고(드래그 없음) 이동 뒤에도 초점이 같은 항목의 같은 버튼에 남으며, 상태 문구가 새 위치를 읽어 준다. 저장 막대는 화면 아래에 붙는다(`sticky`, 위쪽 헤어라인).

### Concert (공연)
`frontend/src/components/concert/`에 있다. 데이터는 KOPIS(일정·포스터)와 setlist.fm(세트리스트)이고, 둘 다 출처 표기가 이용 조건이다.
- **ConcertPoster:** 3:4 서피스 2 틀, 4px 라운드, 그림자 없음. 포스터는 기획사 저작물이라 KOPIS 주소 그대로 `object-contain`(자르기·필터 없음). 다 받은 뒤에만 200ms 불투명도로 드러나고(`.mb-poster-img`), 캐시에서 바로 뜬 이미지는 처음부터 보인다. 없거나 실패하면 가운데 `Ticket` 아이콘.
- **ConcertCard:** 카드 면 없이 바탕 위에 놓인다. 포스터 → 제목(600, 2줄, 앞에 '내한'·'페스티벌' 배지 인라인) → 기간 '12.3 (목) ~ 12.18 (금)'(14px 뮤트, 올해면 연도 생략, 요일 앞은 줄바꿈 없는 공백) → '지역 · 공연장'(1줄) → 연결된 아티스트 링크(링크 코발트 600, 24px 줄 높이). 제목 링크가 카드 전체를 덮고 아티스트 링크만 위층에서 따로 눌린다.
- **ConcertBadge:** 게시글 배지와 같은 12px/600, 4px 라운드. 기본은 코발트 워시, '공연 중'만 코발트 면 + 흰 글자. 상태를 다른 색으로 칠하지 않는다.
- **기간 칩(`ConcertFilters`):** 36px 알약, 14px/600, 눌림 영역은 가상 요소로 44px(가상 요소는 1px 테두리 안쪽 34px 기준이라 위아래 5px씩 넓힌다. 디깅 장르 칩도 같다). 꺼짐은 서피스 + 뮤트 글자, 켜짐은 코발트 워시 + 링크 코발트, `aria-pressed`. 색만 150ms 표준 곡선으로 바뀐다(`.mb-chip`, SEED 필터 칩 값). 지역은 `Select`(Radix), 검색칸은 44px 서피스 바탕·테두리 없음(검색 입력 예외).
- **아티스트 칩(공연 상세):** 같은 36px 서피스 알약 + `ChevronRight`(올리면 2px 오른쪽, `.mb-more`).
- **ConcertMeta:** 라벨 열(88→112px, 600) + 왼쪽 정렬 본문(뮤트, `whitespace-pre-line`). KOPIS 안내 원문이 길고 줄바꿈이 섞여 InfoGrid의 오른쪽 정렬 대신 쓴다.
- **TicketLinks:** 서피스 목록 묶음, 56px 행에 예매처 이름(600) + 도메인(14px 뮤트) + `ArrowUpRight`. 아래에 '공연 정보는 바뀔 수 있으니 예매처에서 다시 확인하세요.'
- **바깥 링크 화살표(`.mb-ext`):** 예매처·네이버 지도·출처 링크의 `ArrowUpRight`는 올리거나 포커스하면 오른쪽 위로 2px. 동작 줄이기면 정지.
- **SourceCredit:** `KopisCredit`은 KOPIS 예시 문구 그대로 14px 뮤트 링크(목록·상세 아래, 푸터는 문장). `SetlistFmCredit`과 세트리스트 행은 응답 `url`로 `rel="noopener"`만(nofollow 없음).
- **ConcertRow:** 좁은 자리(아티스트 홈 탭 미리보기)의 한 줄 카드. 서피스 목록 묶음 안에서 56px 3:4 포스터 · 제목(600, 2줄, '공연 중'이면 앞에 코발트 면 배지) · 기간 · '지역 · 공연장' · `ChevronRight`. 행 전체가 링크다.
- **SetlistRow:** 세트리스트 요약 행. 본문(날짜 600 · 'N곡 ›' · '공연장, 도시, 국가 · 투어' 14px 뮤트 1줄)은 세트리스트 상세로 가고, 오른쪽 48px 칸(왼쪽 헤어라인)의 `ArrowUpRight`는 setlist.fm 원본으로 간다(`rel="noopener"`만). 약관상 세트리스트가 보이는 곳마다 원본 링크가 필요해서 행마다 둔다. 공연 상세에서는 날짜 앞에 아티스트 이름이 붙는다.
- **세트리스트 곡 행:** 서피스 `ol` 안의 48px 이상 행. 번호(뮤트, 24px 칸, 세트를 넘어 이어짐) · 곡명(600, 녹음 재생은 뮤트) + '녹음'·'원곡: …'·'with …' 배지 · 원문 메모(14px 뮤트) · 끝 16px 아이콘. Wavespace에 있는 곡은 `ChevronRight`로 곡 상세, 없는 곡은 돋보기로 `/songs?q=아티스트 곡명`. 녹음 재생에는 번호가 없다. 곡명·메모·세트 이름은 setlist.fm 원문 그대로다.
- **결과 전환:** 조건을 바꾸면 이전 결과가 자리를 지킨 채 50%로 흐려지고(`.mb-results[aria-busy]`), 새 결과가 4px 아래에서 fade 스프링으로 올라온다(`.mb-rise`, 이동과 불투명도는 따로라 불투명도는 넘치지 않음). 첫 표시는 불투명도만(`.mb-fade-in`). 스켈레톤은 첫 로딩에만.

### Review Card
서피스 카드(16px 패딩). 선택적으로 상단에 곡 또는 앨범 링크(56px 커버 + 제목 + 보조 줄, 앨범은 '앨범 · 아티스트'). 작성자 머리는 56px 아바타 옆에 두 줄을 아바타 가운데에 맞춘다. 첫 줄은 15px '리뷰 ·' 뮤트 + 600 작성자, 둘째 줄은 14px 뮤트 '날짜 작성'(리뷰 상세로 가는 24px 높이 링크)이다. 아바타와 글 덩어리가 한 단위로 읽히도록 머리에는 다른 메타를 두지 않는다. 리뷰 상세 화면의 머리도 같은 모양('{작성자}님의 리뷰' / '날짜 작성 · 수정됨')이다. 그 아래 별점과 숫자('4.5', 14px/600 잉크. 반 별을 숫자로도 확인하게 하고, 읽는 문구는 별의 `aria-label` 하나라 숫자는 `aria-hidden`), 본문(6줄 말줄임 + '더 보기/접기'), 하단 동작 줄 왼쪽에 '좋아요 N'·'댓글 N'(아이콘이 본문 왼쪽 선에 맞음), 오른쪽에 신고 또는 소유자 전용 '수정'·'삭제'. 삭제는 인라인 확인('리뷰를 삭제할까요?' + 삭제/취소)을 거친다. 오류는 카드 하단 `ErrorNotice`.

### Review Dialog
네이티브 `<dialog>`(`showModal`), 폭 min(520px, 100%-32px)(대상 표시가 있으면 800px), 8px 라운드, 패딩 20px. 제목 17px/600(Lead), `RatingInput`, 한 줄 제목과 본문 입력, 카운터, 인라인 오류, 오른쪽 정렬 '취소'·제출 버튼. 처리 중에는 배경 클릭·Esc로 닫히지 않는다. 연 뒤 평점·제목·본문이 바뀌었으면 Esc·배경 클릭·닫기·취소·'다른 음악 고르기' 모두 `UnsavedDialog`('작성 중인 내용을 버릴까요?', Danger '버리고 닫기' / '계속 쓰기', 초점은 '계속 쓰기')를 먼저 띄우고, 바뀐 것이 없으면 바로 닫는다. 신고 창도 사유를 고르거나 내용을 쓴 뒤에는 같은 확인('신고를 그만둘까요?')을 거친다. 확인 창은 원래 대화상자 안이 아니라 형제로 렌더링한다. 안에 두면 확인 창의 `close`·`cancel` 이벤트가 React 트리를 따라 바깥 대화상자 처리기까지 전파된다. 제목·본문 입력(`.mb-textarea`)은 테두리 대신 서피스 2 채움과 1px `input-border` 고리(hover는 `text-2`, 포커스는 코발트 + 워시 바깥 고리)로 Field Border Rule의 3:1을 지킨다. 대화상자가 열리면 첫 입력으로 포커스가 간다. 단 기존 평점으로 여는 수정은 선택된 별로 포커스를 옮긴다. 선택 안 된 첫 별(0.5점)에 포커스가 남으면 화살표 한 번에 기존 평점이 바뀐다. `showModal()`은 첫 포커스 요소로 포커스를 옮겨 React `autoFocus`를 덮으므로, 검색형 대화상자는 `showModal()` 직후 입력에 직접 `focus()`한다.

### Detail Hero (Signature)
`DetailHero`: 곡·앨범 상세의 머리. 16px 라운드 흰 면에 그 곡의 커버를 `opacity-30 blur-3xl saturate-150`으로 깔고 아래로 흰색에 녹아드는 그라데이션을 얹어, 대상마다 다른 첫인상을 준다. 면 전체가 `.mb-tint`라 안쪽 보조 글자는 반투명 잉크다. 왼쪽은 커버(곡 120→168px, 앨범 160→220px, 이 커버만 그림자) + 종류 표시('곡'·'발매 형태 · 연도', 형태는 '앨범'·'EP'·'싱글') + 32→44px 제목(앨범은 이름 끝의 ' - EP'·' - Single'을 뗀 이름) + 아티스트 링크 + 보조 줄, 오른쪽(lg 420px)은 `RatingPanel`(총 평가·평균·내 평점 3칸 `dl` + 평가한 사람 아바타 + 전폭 Primary). 커버 번짐 불투명도는 대비 근거가 있는 30%가 상한이다.

### Artist Hero
`ArtistHero`: 아티스트 화면의 머리. 배경 사진(관리자 지정 또는 자동 수집)이 있으면 '뒤로' 줄 아래 화면 폭 전체 사진 띠(높이 `clamp(240px, 42vw, 480px)`, 라운드 없음, 다 받은 뒤 200ms 불투명도로 드러남)를 깔고, 띠 안쪽 아래에 원형 사진(160→176px) + 흰 이름 h1을 올린다. lg 이상은 오른쪽 320px에 흰 글자 통계 3칸(`StatTriplet onImage`, 라벨 `white/80`)과 전폭 Primary 평가 단추도 띠 위에 두고, 1024px 미만은 이름과 부딪히므로 그 묶음을 띠 아래 밝은 바탕으로 내린다. 배경이 없거나 불러오지 못하면 밝은 바탕의 기존 머리(사진 + 잉크색 이름 + 통계)다.
- **어두운 막(`.mb-banner-scrim`):** 띠 아래쪽에 깐 검정 알파 막. 글자가 띠 높이와 상관없이 아래쪽에 놓이므로 막도 비율이 아니라 px로 고정한다. 768px 미만은 띠 안에 사진·이름만 있어 높이 170px, 진하기는 0 → 100px 구간 0.62 → 0.5, 170px에서 0이다. 두 줄로 감긴 이름(28px 굵게)까지 흰 사진 위에서 3:1을 지키고 위쪽 사진은 가리지 않는다. 768px 이상은 높이 240px, 진하기는 0 → 150px 구간 0.78 → 0.66, 195px에서 0.4, 240px에서 0이다. 150px까지 0.66 이상이라 흰 사진 위에서도 `white/80` 14px 라벨이 4.5:1, 그 위는 여러 줄로 감긴 이름(큰 글자)의 3:1을 지킨다. lg 이상에서 띠 위에 올라오는 평가 묶음의 윗부분(아래 약 230px까지)은 아주 밝은 사진에서 이 기준 아래로 떨어질 수 있다. 사진을 덜 가리려고 막을 그 높이까지 늘리지 않았다. 막을 옅게 하거나 높이를 줄이거나 통계를 위로 옮기면 이 대비부터 다시 잰다.
- **출처:** 사진·배경의 작성자·라이선스·원본은 정보 카드 아래 `ArtistPhotoCredit`(14px 메타)이 표기한다. 띠 위에는 출처를 두지 않는다.

### Attached Song Card
`AttachedSongCard`: 게시글에 첨부한 곡. 서피스 2 + 헤어라인 테두리, 8px 라운드, 최대 448px. 56px 커버 · '첨부한 곡'(14px/600 반투명 잉크, 앞의 음표 아이콘만 코발트) · 곡명 · 아티스트. 바탕은 커버의 8×8 썸네일(Apple CDN 크기 치환)을 늘려 15% 불투명도로 깐 번짐이라 목록 행마다 blur 필터를 그리지 않는다. 카드 전체가 `.mb-tint`다. 크기를 바꿀 수 없는 주소일 때만 `blur-2xl`로 흐린다. 커뮤니티 목록 행과 글쓰기 시트가 같은 카드를 쓴다.

### Post Badges
게시글 제목 앞 12px/600 배지, 4px 라운드. '인기'(좋아요+댓글 10 이상)는 코발트 면 + 흰 글자, '새 글'(24시간 이내)은 코발트 워시 + 링크 코발트 글자. 같은 강조색의 진하기로만 구별하고 다른 색을 쓰지 않는다.

### Track Row / Info Grid / Action List
- **TrackRow:** 최소 높이 48px, 번호 · 제목(링크 전체 영역 확장) · 아티스트 · 길이(sm 이상) · 미리듣기 원형 버튼(44px) · 앰버 별과 평균. 현재 곡은 코발트 워시 배경, 코발트 링크색 제목과 `aria-current`. 미리듣기 버튼은 재생 아이콘이다. 플레이어에 올라 있는 곡은 코발트 링크색이고, 재생 중이면 파형 막대로 바뀌며 그 위에 올리면 일시정지 아이콘이 된다. 접근 이름은 '{곡} 미리듣기' / '{곡} 일시정지' / '{곡} 미리듣기 없음'이다.

### Preview Player
- **구성:** `PlayerProvider`(앱 전체에 오디오 하나, 라우트 바깥이라 화면을 옮겨도 재생 유지)와 `PlayerBar`(화면 아래 고정 막대).
- **재생 목록:** 재생 목록은 앨범 수록곡 응답의 `previewUrl`로 만든다(iTunes 30초 미리듣기, 서버에 저장하지 않음). 곡 상세는 같은 앨범 목록을 그 곡부터 이어 듣고, 앨범 정보가 없으면 그 곡 하나만 재생한다.
- **재생 시작:** iOS Safari 제약 때문에 재생 시작은 모두 클릭 처리 안에서 바로 `play()`한다.
- **곡이 끝나면** 다음 곡으로 넘어가고, 반복이 켜져 있으면 처음으로 돌아간다. 이전 버튼은 3초 넘게 들었으면 처음부터, 아니면 앞 곡이다.
- **막대 (데스크톱):** 높이 72px 흰 면, 위 헤어라인. 왼쪽 48px 커버 · 곡명 링크 · 아티스트 · '미리듣기 제공: iTunes'. 가운데 이전 · 44px 코발트 원형 재생/일시정지 · 다음과 그 아래 '0:05 — 탐색 막대 — 0:30'. 오른쪽 반복(`aria-pressed`, 켜지면 링크 코발트) · 음소거와 음량 막대(마우스 기기만) · 닫기.
- **막대 (모바일):** 768px 미만은 높이 64px에 위 가장자리 2px 진행선, 40px 커버 · 곡명 · 재생 · 다음 · 닫기만 둔다.
- **탐색·음량 막대(`.mb-range`):** 네이티브 range이고 눌리는 높이는 24px, 트랙은 4px다. 지나온 부분은 코발트, 남은 부분은 `input-border`(3:1)다. 12px 손잡이는 올리거나 잡거나 포커스할 때만 보인다. 트랙 어디를 눌러도 그 지점으로 이동하고, 방향키는 5초씩 움직인다. `aria-valuetext`는 '0:07 / 0:30'.
- **모션:** 막대는 아래에서 300ms 넘침 없는 감속 곡선으로 올라온다. 스프링 넘침이 있으면 막대 아래 틈이 보이기 때문이다. 닫힐 때는 150ms exit 곡선이다. 재생/일시정지 아이콘은 바뀔 때 pop.
- **자리:** 막대가 열리면 `html[data-player]`로 `--mb-player-h`(1024px 미만 65px, 이상 85px, 터치 기기의 1024px 이상은 44px 단추·탐색 막대가 들어가도록 97px + 안전 영역)가 생긴다. 본문 아래 여백, 토스트 위치, 스크롤 여백(`scroll-padding-bottom`), 글쓰기 도구줄, 온보딩 하단 막대가 그만큼 올라간다. 새로 화면 아래에 붙는 요소도 `bottom-[var(--mb-player-h)]`를 쓴다. 화면 자체의 고정 막대(글쓰기 작성 바·도구줄, 리스트 편집 저장 막대, 온보딩 하단 막대)는 `data-scroll-inset` 표시로 그 높이만큼 `scroll-padding`을 더해 Tab 초점이 막대 밑에 가려지지 않는다.
- **미디어 세션:** 잠금 화면·이어폰 버튼으로 재생·일시정지·이전·다음·탐색을 조작할 수 있다.
- **수록곡 카드(`AlbumTracklist`):** 미리듣기가 있는 곡이 하나라도 있으면 제목 오른쪽에 Ghost '전체 듣기'(이 앨범을 재생 중이면 '일시정지'), 카드 아래 오른쪽에 출처 표기를 둔다. 앨범 상세에서는 11곡 이상이면 8행 높이로 접고 아래 80px을 안개 마스크로 흐린 뒤, 카드 맨 아래 전폭 단추 'N곡 모두 보기 ⌄'(펼치면 '접기', 화살표 180° 회전)를 둔다. 안개 영역을 눌러도 펼쳐지고, 숨은 행은 `inert`라 Tab이 들어가지 않는다. 높이는 `useHeightGlide`(펼침 `--mb-spring-settle`, 접힘 `--mb-ease-standard` `--mb-dur-5`)로 움직이며, 접을 때 카드 머리가 화면 위에 있으면 머리를 화면 안으로 스크롤한다. 펼침 상태는 저장하지 않고, 숨은 곡이 재생돼도 자동으로 펼치지 않는다. 곡 상세의 수록곡 카드는 접지 않는다.
- **InfoGrid:** 라벨(600) | 값(뮤트, 오른쪽 정렬) 행, 헤어라인 구분선, sm 이상 2열. 값이 비면 행을 그리지 않는다.
- **ActionList:** 8px 라운드 서피스 묶음, 항목 높이 48px 가운데 정렬, 켜진 항목은 링크 코발트 + 체크 아이콘 + `aria-pressed`.

### Avatar / Section Header / Empty State / Error Notice / Skeleton
- **Avatar:** 원형, 이름으로 고른 아바타 색 쌍(Data & Brand Colors) 바탕에 이름 첫 글자(600), 장식용이라 `aria-hidden`.
- **SectionHeader:** 20px/600 제목, 링크·버튼이면 오른쪽에 `ChevronRight`가 붙고 `aria-label`은 '제목 더 보기'.
- **EmptyState:** 서피스 카드, 세로 패딩 40px 가운데 정렬, 제목 600 + 설명 14px 뮤트 + 선택적 Primary 버튼.
- **ErrorNotice:** 14px 경고 레드 `<p role="alert">`, 내용이 없으면 렌더하지 않는다.
- **Skeleton:** `react-loading-skeleton`, 기본색 `--mb-border` / 하이라이트 `--mb-surface-2`(`App.jsx`의 `SkeletonTheme`). 카드 자리는 8px 라운드로 맞춘다. 반짝임 애니메이션은 끄고, 짧은 로딩에서 깜빡이지 않도록 200ms 뒤 불투명도로만 나타난다.

## Screens

- **홈(로그인 전, 랜딩):** 히어로(h1 3줄 + 설명 + 검색 + '무료로 시작하기', 인기 리뷰가 있으면 `lg`에서 오른쪽에 리뷰 미리보기 2장) → '이렇게 씁니다' 3단계 → 최근 평가된 곡 그리드 → 최근 리뷰 3열과 그 아래 오른쪽 '리뷰 더 보기 >'(15px/500 링크 코발트, `/reviews`) → 서피스 마무리 블록.
- **홈(로그인 후, 대시보드):** 1200px, h1은 `sr-only`. 본문 유동 | 340px 사이드의 2열. 본문은 작성 바 → '타임라인' 제목과 세그먼트 탭 '친구'/'전체' → 활동 카드(`FeedItem`) 목록과 Secondary '더 보기'. '친구'는 팔로잉의 활동, '전체'는 모든 사용자의 리뷰·글·리스트 활동이며 둘 다 시간 역순이다. 고른 탭은 기기에 기억하고, 고른 적이 없으면 팔로잉이 있을 때 '친구', 없을 때 '전체'로 연다. 인기 리뷰 탐색은 홈이 아니라 리뷰 화면(`/reviews`)이 맡는다. 사이드는 지금 인기 곡 · 인기 리스트 · 추천 사용자 · 커뮤니티 최근 글 패널.
- **곡 찾기:** h1 → 검색 입력 → 검색 대상 탭(곡/아티스트) → 검색어 없으면 '인기 앨범'(커버 그리드) 다음 '최근 평가된 곡', 있으면 결과 그리드(24곡씩 '더 보기') 또는 아티스트 목록 카드. 검색어는 URL에 연동된다.
- **순위(`/rankings`):** 1200px. 뮤직보드 Charts 구성을 Wavespace 세계로 옮긴 화면이다. 상단 '음악' 메뉴의 순위 항목 여섯 개가 이 화면으로 온다.
  - 머리: h1(공용 틀의 20px/700)은 정렬마다 바뀐다('평점 높은 앨범' · '많이 평가된 곡' · '이번 주 인기 앨범'). 문서 제목도 h1과 같다. h1 아래에는 설명도 탭도 두지 않는다.
  - 본문(lg 이상): 2열이다. 왼쪽은 순위 행 카드, 오른쪽 300px 열은 12px 간격으로 쌓은 접힌 필터 카드 네 장(정렬 기준 · 유형 · 장르 · 발매 연도)이다. 오른쪽 열은 고정하지 않는다(장르를 펼치면 화면보다 길어짐).
    - 제목 줄: 공용 틀(`BrowseLayout`)의 h1 · '필터' 줄. 두 제목 아래 16px에서 왼쪽 첫 순위 카드와 오른쪽 첫 필터 카드가 같은 선으로 시작한다.
    - 정렬 기준·유형 카드: '정렬 기준 평점 높은순 ⌄'(평점 높은순 · 평가 많은순 · 이번 주 인기순), '유형 앨범 ⌄'(앨범 · 곡). 늘 값이 있어 지우기 단추가 없다. 앨범/곡 전환은 예전 밑줄 탭 대신 이 카드가 맡는다.
    - 펼친 목록: 줄은 40px·15px·6px 라운드, 고른 줄은 왼쪽 16px 칸에 코발트 체크 + 600 잉크, 나머지는 뮤트. `role="radiogroup"`이고 방향키로 옮기면 바로 고른다.
    - 장르·발매 연도 카드: 56px 머리 단추(왼쪽 15px 뮤트 이름, 오른쪽 600 현재 값과 꺾쇠, `aria-expanded`)를 누르면 헤어라인 아래로 같은 체크 목록이 펼쳐진다. 높이 전환은 `useHeightGlide`(펼침 settle 스프링, 접힘 standard 곡선, 감속 설정이면 즉시). 값이 걸리면 머리 오른쪽에 36px × 지우기 단추('장르 조건 지우기'). 늘 값이 있는 정렬 카드는 `clearable={false}`로 지우기를 끈다.
    - 사이드에는 '필터 초기화'를 두지 않는다. 카드마다 지우기가 있고, 빈 결과 상태가 '필터 초기화'를 준다.
  - 본문(lg 미만): 펼침 카드를 쌓으면 순위가 밀려나므로 목록 위 한 줄로 바꾼다. 정렬 `SegmentedControl`(평점 · 평가 수 · 이번 주) 아래 `InlineSelect` 유형·발매 연도·장르, 필터가 걸렸을 때만 '필터 초기화'.
  - 정렬 설명: 순위 카드 아래 14px 뮤트 한 단락('평가 2개 이상인 앨범만 보입니다…'), 100위가 차면 '순위는 100위까지 보여 줍니다.'를 이어 붙인다.
  - 순위 행: 상세로 가는 링크다. 왼쪽부터 32px 원형 순위 번호(1~3위만 코발트 워시), 52px 커버, 제목과 '아티스트 · 연도', 오른쪽 앰버 별 + 평균과 '평가 n'(숫자는 tabular)이다.
  - 상태 보존: 주소에 `?type=SONG&sort=popular|week&year=|decade=&genre=`로 남고, 기본값(앨범 · 평점)은 주소에서 빠진다.
  - 불러오기: 바꾸는 동안 이전 결과를 흐리게 남긴다(`aria-busy`). 처음에는 스켈레톤 행을 보인다.
  - 빈 결과: 정렬마다 문구가 다르다. 이번 주가 비면 '평가 수 순으로 보기'를 준다.
- **새로 나온 앨범(`/new-releases`):** 1200px, 로그인 없이 열린다. 최근 4주(한국 날짜, Apple Music 발매일 기준) 안에 나온 앨범을 훑어보고 고르는 화면이다. 음악 메뉴의 '새로 나온 앨범'이 이 화면으로 온다. `/albums/new`는 숫자 앨범 경로와 겹쳐 쓰지 않는다.
  - 머리: 공용 틀(`BrowseLayout`)의 h1 '새로 나온 앨범'. 문서 제목도 같다.
  - 본문(lg 이상): 순위 화면과 같은 2열. 오른쪽 300px 열은 접힌 `FilterDisclosure` 세 장(정렬 기준 화제순·최신순 · 종류 앨범·EP·싱글 포함 · 장르)과 그 아래 14px 뮤트 '최근 4주 · Apple Music 발매일 기준'. 정렬·종류는 지우기가 없다.
  - 본문(lg 미만): 목록 위 정렬 `SegmentedControl`(화제순 · 최신순), 그 아래 `InlineSelect` 종류·장르 한 줄, 그 아래 같은 14px 안내.
  - 격자: `CoverCard` 2열 → sm 3열 → lg 4열(가로 16px, 세로 32px 간격). 순위 번호는 없다. 커버 아래 제목(' - EP'·' - Single'을 뗀 이름)·아티스트, 셋째 줄 14px 뮤트 '11월 27일 · EP · 차트 12위'. 형태는 EP·싱글일 때만, 차트 순위는 오늘 KR 앨범 차트에 있을 때만 붙는다. 셋째 줄은 항목 사이에서만 줄바꿈하고, 구분점은 항목 앞 칸에 두어 줄 머리에 오면 잘려 줄 끝에 '·'가 남지 않는다. 커버 위 날짜 알약은 커버를 가리고 장식 면이 되므로 쓰지 않는다.
  - 최신순: 달력 주(월요일 시작, 서버가 준 오늘 기준)마다 18px/600 소제목('이번 주' · '지난주' · 'N주 전')으로 끊는다. 화제순은 끊지 않는다.
  - 정렬 설명·페이지: 격자 아래 40px에 `Pagination`(24개씩), 그 아래 14px 뮤트 정렬 설명 한 단락. 쪽 이동은 기록에 쌓이고 조건 변경은 1쪽으로 간다.
  - 상태 보존: 주소에 `?sort=latest&type=all&genre=&page=`로 남고 기본값(화제순 · 앨범·EP · 1쪽)은 빠진다.
  - 불러오기·빈 결과: 처음에는 커버 격자 스켈레톤 8칸, 바꾸는 동안 이전 격자를 흐리게 남긴다(`aria-busy`). 빈 결과는 장르가 있으면 '장르 조건 지우기', 앨범·EP만이면 '최근 4주 안에 나온 앨범이 없습니다'와 '싱글 포함으로 보기', 싱글까지 비면 '음악 찾기'. 오류는 `ErrorNotice` + '다시 시도'.
- **리뷰 탐색(`/reviews`):** 1200px, 로그인 없이 열린다. 홈 타임라인이 '팔로우한 사람을 읽는 곳'이라면 여기는 잘 쓴 리뷰와 그 리뷰를 쓴 사람을 찾는 곳이다. 본문이 있는 리뷰만 나온다.
  - 머리: h1(공용 틀의 20px/700)은 정렬마다 바뀐다('인기 리뷰' · '이번 주 인기 리뷰' · '최신 리뷰' · '오래된 리뷰' · '별점 높은 리뷰' · '별점 낮은 리뷰'). 문서 제목도 h1과 같다. 설명 문구는 두지 않는다.
  - 본문(lg 이상): 순위 화면과 같은 2열과 제목 줄(왼쪽 목록, 오른쪽 300px 필터 열, 고정하지 않음). 필터 열은 접힌 `FilterDisclosure` 네 장이다.
    - '정렬 기준 인기순 ⌄': 인기순 (전체 기간) · 인기순 (이번 주) · 최신순 · 오래된순 · 별점 높은순 · 별점 낮은순. 머리 값은 짧은 이름('인기순', '이번 주 인기순' …), 지우기 없음.
    - '유형 전체 ⌄'(전체 · 앨범 · 곡), 장르, 발매 연도. 값이 걸리면 지우기 단추가 나온다.
  - 본문(lg 미만): 목록 위 한 줄 `InlineSelect` 네 개(정렬 · 유형 · 장르 · 발매 연도)와 필터가 걸렸을 때만 '필터 초기화'. 줄 전체를 8px 당겨 줄바꿈된 둘째 줄도 본문 왼쪽 선에 맞춘다.
  - 목록: 홈 타임라인과 같은 리뷰 활동 카드(`FeedItem`: 대상 커버·제목·'앨범 · 아티스트' 또는 '아티스트 · 곡' → 제목 → 별점 → 본문 다섯 줄 + '더 보기' → 작성자 → 좋아요·댓글·날짜), 16px 간격. 로그인 전에 좋아요를 누르면 로그인으로 갔다가 이 화면으로 돌아온다.
  - 페이지: 20개씩, 아래 32px에 `Pagination`. 쪽 이동은 기록에 쌓여 뒤로 가기로 앞 쪽에 돌아오고, 조건 변경은 기록을 바꾸지 않고 1쪽으로 간다. 목록 머리가 화면 위로 지나가 있으면 목록 머리로 스크롤한다.
  - 상태 보존: 주소에 `?order=week|latest|oldest|highest|lowest&type=ALBUM|SONG&genre=&year=|decade=&page=`로 남고 기본값(인기 · 전체 · 1쪽)은 빠진다.
  - 불러오기·빈 결과: 바꾸는 동안 이전 목록을 흐리게 남기고(`aria-busy`) 처음에는 카드 스켈레톤 3장. 빈 결과는 경우마다 다르다: 없는 쪽이면 '첫 페이지로', 필터가 있으면 '필터 초기화', 이번 주가 비면 '인기 리뷰 보기', 리뷰가 아예 없으면 '곡 찾기'.
- **곡 상세:** '{앨범} 앨범으로'(앨범이 없으면 '뒤로') 알약 → `DetailHero`(커버, '곡', 곡명, '{앨범}의 N번 트랙', 아티스트 링크, 통계 3칸, 평가한 사람, '리뷰 쓰기') → 탭 '홈'/'리뷰 N'. 홈은 정보 카드(히스토그램 + InfoGrid), 인기 리뷰, 연결된 영상과 오른쪽 액션 목록. 리뷰 탭은 760px 열에 정렬 세그먼트 탭 + 내 리뷰 + 리뷰 카드 목록.
- **앨범 상세:** 곡 상세와 같은 골격('뒤로' 알약 → `DetailHero`(커버 · '발매 형태 · 연도'(예: 'EP · 2026') · 형태 표시를 뗀 앨범명 h1 · 아티스트 링크 · '12곡 · 52분 · 장르' 줄 · 통계 3칸 · '평가하기') → 탭 '홈'/'리뷰 N'). 홈 본문은 수록곡 카드(`AlbumTracklist`) → 정보 카드(히스토그램 + InfoGrid, 발매일을 알면 '발매일 2026년 11월 27일', 모르면 '발매 연도') → 인기 리뷰 3개 + '리뷰 더 보기', 사이드는 액션 목록 + Apple Music 배지 + '{아티스트}의 다른 앨범' 2×2 커버. 수록곡 카드는 TrackRow를 쓰고 디스크가 둘 이상이면 '디스크 N' 소제목으로 나눈다. 곡 상세도 같은 앨범의 수록곡 카드를 본문에 두고 현재 곡을 `aria-current`와 코발트 글자색으로 표시한다. 앨범 커버는 Apple CDN 주소의 크기 치환(100x100 → 300x300)만 하고 자르거나 효과를 주지 않는다.
- **아티스트:** `ArtistHero`(배경 사진이 있으면 화면 폭 사진 띠 위의 사진 · 이름 h1 · 통계 3칸 · 평가 단추, 없으면 밝은 바탕 머리) → 탭 홈 / 앨범 / 공연(주소 `?tab=albums|concerts`, 다른 화면에 다녀와도 탭 유지). 홈은 인기 곡(TrackRow 목록 카드) → 공연 중·예정 공연이 있으면 '다가오는 공연' ConcertRow 최대 3개(제목 화살표는 공연 탭) → 앨범(뮤직보드 디스코그래피 구성: 흰 카드 안 2 / sm 4열에 최대 8장, 커버 아래 가운데 정렬로 제목 한 줄과 '앨범 · 2024'(이름 끝 ' - Single'·' - EP'는 떼고 '싱글'·'EP'로 표시), 제목 화살표는 앨범 탭). 앨범 탭도 같은 카드에 전부. 공연 탭은 '다가오는 공연' 포스터 격자(2/3/4열, 카드의 아티스트 줄 없음) + KOPIS 출처 → '지난 세트리스트'('총 N개', SetlistRow 20개씩, Secondary '더 보기', '{아티스트} setlists on setlist.fm'). 서버에 setlist.fm 키가 없거나 아티스트의 MusicBrainz ID를 모르면 세트리스트 구역을 숨긴다. 오른쪽 320px '정보' 카드는 탭과 상관없이 그대로다.
- **세트리스트 상세:** 760px 한 열. '‹ 뒤로'(바로 들어왔으면 '‹ {아티스트}'로 그 아티스트의 공연 탭) → h1 '{아티스트} 세트리스트'(아티스트 이름은 공연 탭 링크, 28→40px) → 달력(날짜 17px/600) · 핀('공연장, 도시, 국가') · 경로 아이콘(투어) 줄 → '곡 N개 · 녹음 재생 M개 · Wavespace에 있는 곡 K개'(14px) → setlist.fm 메모(서피스 상자) → 세트마다 20px 소제목('세트 1 · {원문 이름}', '본 공연', '앙코르 N')과 곡 행 묶음 → 위 헤어라인 아래 '{아티스트} setlist on setlist.fm'과 'setlist.fm에서 고칠 수 있음' 안내. 형식이 틀리거나 없는 ID는 404 화면, 호출 제한·일시 오류는 인라인 오류와 '다시 시도'.
- **커뮤니티 목록:** 1200px, h1 → 게시글 행 카드(아바타 · 배지 + 제목 · 본문 2줄 · 곡을 첨부했으면 `AttachedSongCard` · 작성자와 상대 시간 · 좋아요·댓글 수) 무한 스크롤, 공용 틀의 오른쪽 300px 사이드(상단 고정)에 정렬(lg 이상은 '정렬 기준 최신순 ▾' `FilterDisclosure`, 지우기 없음 / lg 미만은 최신·인기 세그먼트) · '글쓰기' · '요즘 이야기되는 곡'(제목 아래 14px 뮤트 '최근 30일', 최근 30일 동안 곡을 첨부해 글을 쓴 사람이 2명 이상인 곡을 쓴 사람 수 순으로, 행 끝은 'N명', 1~3위 번호만 코발트 워시, 해당 곡이 없으면 카드 숨김). **글 상세:** 760px 열. **글쓰기:** 내비 아래 작성 바('커뮤니티' · '새 글' · Primary '등록') → 760px 열의 흰 시트 한 장(첨부 곡 카드 → 28px 제목 → 17px 본문) → 시트 아래에 붙는 도구줄('곡 첨부'). 곡 분류 탭은 없고 곡 첨부는 선택이다.
- **리스트 탐색:** 1200px, 뮤직보드 Top Lists 구성이다.
  - 왼쪽: h1('인기 리스트'/'최근 리스트') → 흰 판 하나를 헤어라인으로 나눈 `ListFeedCard` 피드(카드 사이 간격 없음, `OtherLists`와 같은 짜임) → '더 보기'. 커버 띠는 3장 이하면 겹치지 않고 6px 간격으로 나란히 둔다.
  - 오른쪽 300px(공용 틀): '정렬 기준 인기순 ▾' 펼침 카드(`FilterDisclosure`, 인기순/최신순, URL `?sort=recent`, 지우기 없음) 아래 12px에 커뮤니티 '글쓰기'와 같은 전폭 Primary '+ 리스트 만들기' 단추만 둔다. 설명 문구는 두지 않는다.
  - lg 미만: '필터' 제목 없이 `InlineSelect` 정렬과 '리스트 만들기'가 제목과 목록 사이에 한 줄로 온다.
- **리스트 상세:** 1200px 2열이다. 뮤직보드의 'I'm feeling lucky'와 리액션 스티커는 제외했다.
  - 왼쪽 머리: '← 리스트' 줄 아래 사이드 판과 같은 흰 판(8px 라운드, 1px 헤어라인, 16/24px 패딩) 한 장. 배너가 있으면 판 맨 위 16:5 와이드 배너, 없으면 왼쪽 대표 커버(sm 이상 176px, 모바일 88px. 항목 4개 이상은 2×2 모자이크, 1~3개는 첫 커버, 0개는 옅은 음표 자리)와 첫 커버의 아주 옅은 색 번짐(8%). 오른쪽은 32px 아바타 + 작성자 / '날짜 업데이트 · 항목 N개' → 17→28px h1 → '순위 리스트 · 비공개' 표시 → 설명(60ch, 3줄 말줄임 + 더 보기). 모바일은 커버 옆에 작성자·제목, 설명은 그 아래 전체 폭이다. 통계 상자는 두지 않고, 좋아요 수는 동작 단추에, 댓글 수는 댓글 제목에만 한 번씩 보인다.
  - 머리 아래(24/32px): 상자 없는 항목 막대 → 격자 또는 목록(30개씩, 한 페이지면 페이지 이동 숨김) → 댓글. 격자는 리스트 순서로 볼 때만 커버 왼쪽 위에 반투명 검정 번호 배지(밝은 커버에서도 읽힘)를 두고, 커버 오른쪽 아래 미리듣기 단추는 마우스를 올렸을 때·초점·재생 중에만 보인다(터치 기기는 늘 보임). 막대는 sm 이상에서 정렬·종류·장르·발매 연도 드롭다운과 보기 전환이 한 줄, sm 미만에서 정렬 + '필터' 단추 + 보기 전환 한 줄이다. 좁은 화면의 필터는 하단 시트(`OptionList` 묶음, '초기화' + '항목 N개 보기')에서 고르고, 적용 중인 필터 수를 단추에 표시한다.
  - 관리 동작: 작성자는 편집·삭제, 그 외는 신고. 모든 폭에서 '← 리스트' 줄 오른쪽이고 삭제 확인 중에는 편집을 숨긴다. lg 미만은 설명 아래에 좋아요·링크 복사(공유 가능 기기는 공유) 한 줄을 둔다.
  - 오른쪽 340px: `ActionList`(좋아요 N · 링크 복사. 공유 시트는 모바일 동작 줄에만)와 '{작성자}의 다른 리스트 >'(사이드용 `ListFeedCard` 최대 3개, 화살표는 작성자 프로필의 리스트 탭). **리스트 편집기:** 1200px · 거터 16/24px. '← 리스트' 고스트 단추 바로 아래 28px h1(위 16px), 24px 아래에 lg 이상 `minmax(0,1fr) | 360px` 2열(열 간격 24px).
  - 왼쪽: '음악 N/100' + 다중 선택 검색 + 항목 행.
  - 오른쪽: '정보' 제목 아래 12px에서 왼쪽 검색칸과 같은 높이로 시작하는 흰 카드 한 장(8px 라운드, 20px 패딩). 순서는 배너 → 설정 → 제목·설명 → 전폭 저장.
  - 배너(`ListBannerPicker`): 16:9 점선 칸(이미지 아이콘 · '배너 이미지 선택' · '끌어다 놓거나 눌러서 고르기 · 5MB 이하'). 끌어 오는 동안 코발트 테두리와 accent-soft 바탕. 고르면 칸을 꽉 채운 `object-cover` 미리보기와, 포인터를 올리거나 초점이 오면(터치 기기는 늘) 40% 검정 덮개 위 '변경'·'삭제' 흰 단추. 이미지가 아니거나 5MB를 넘으면 칸 아래 오류 문구. 저장 시 Cloudflare R2 업로드/삭제 API(`/api/lists/{id}/banner`)와 연동되어 리스트 상세 상단에 배너를 표시한다.
- **디깅(`/dig`, `/dig/weekly`, `/dig/saved`):** 1장씩 카드 스와이프·키보드(`←` 넘기기, `↑` 평가, `→` 담기, `Z` 되돌리기)로 취향 기반 추천 곡을 탐색하는 화면. 카드마다 추천 근거(비슷한 아티스트, 친구·취향 이웃, 리스트 링크 등)와 30초 미리듣기 재생 바를 제공하며, 모바일 하단 액션 바를 통해 한 손 조작을 지원한다. 주간 디깅(`/dig/weekly`)은 이번 주 추천 묶음을 요약·재청취할 수 있고, 담은 곡(`/dig/saved`)은 저장한 곡을 모아 평가·관리한다.
- **오류 경계·대화상자·모바일 하단 내비:** 전역 `ErrorBoundary`가 렌더링 예외를 한국어 복구 화면으로 감싼다. 모든 모달·바텀 시트·전체 화면 대화상자는 공용 `DialogShell`(`body:has(dialog[open])` 스크롤 잠금 포함)로 통일한다. 모바일(`md` 미만)은 하단 5탭 바(`MobileBottomNav`: 홈·찾기·평가·커뮤니티·나)와 확장형 `PlayerBar` 시트가 `--mb-bottom-nav-h` + `--mb-player-h` 변수로 간격을 맞춘다.
  - 설정: '비공개 리스트'·'내 프로필에 고정'을 한 줄 2칸(둘째 칸은 글자 폭), 그 아래 '리스트에 순위 표시'. 설명 문구는 라벨 옆 18px `CircleHelp` 단추의 말풍선(잉크 바탕 14px 흰 글자, 설정 묶음 위에 카드 폭으로 뜸)으로만 보이고 체크칸의 `aria-describedby`로 읽힌다. 말풍선은 마우스를 올리거나 초점이 오면 열리고, 말풍선 위로 포인터를 옮겨도 유지되며(단추에서 벗어난 뒤 300ms 여유), 어느 상태든 Esc로 닫힌다(WCAG 1.4.13). 한 번에 하나만 열린다. 터치는 초점으로만 여닫는다.
  - 제목·설명칸: 흰 카드 위 흰 칸이라 입력 테두리(`--mb-input-border`, 3:1)로 경계를 보이고, 포인터를 올리면 `text-2`, 초점은 코발트 테두리 + 3px accent-soft 고리. 제목이 비었는데 저장하면 테두리가 위험색. 오른쪽 열은 화면 높이 840px 이상에서만 상단 고정해 낮은 화면에서 저장 버튼이 가려지지 않는다. 저장하지 않고 나가면 확인 대화상자.
- **공연 탐색:** 1200px. h1 '공연'(28→40px) + 'KOPIS에 등록된 국내 대중음악 공연입니다.' → 밑줄 탭(다가오는 공연 / 공연 중 / 지난 공연) → 도구 막대(검색 · 기간 칩 · '지역 ▾', lg 이상은 오른쪽 끝에 '공연 N개'와 '필터 초기화') → 포스터 격자(2 / sm 3 / md 4 / lg 5열, 행 간격 32px, 20개씩) → 페이지 이동 → KOPIS 출처. 조건은 주소에 남고 기본값은 빠진다. 빈 상태는 탭별 문구, 필터가 걸렸으면 '조건에 맞는 공연이 없습니다' + '필터 초기화'.
- **공연 상세:** 1200px. '‹ 공연' → 머리(포스터 120 / sm 220 / lg 280px + 상태 배지 · h1 24→32→40px · 달력 아이콘 기간 17px/600 · 핀 아이콘 '지역 · 공연장' + '네이버 지도' · 아티스트 칩) → lg에서 본문 유동 | 340px 사이드. 사이드는 '예매처'(지난 공연은 숨김, 모바일은 본문보다 먼저), 본문은 '공연 정보' 카드(ConcertMeta)와 공연 중·지난 공연의 '이 공연의 세트리스트'(SetlistRow, 따로 불러오고 실패해도 나머지는 그대로, 서버에 키가 없으면 숨김). 상세를 아직 못 받은 공연은 카드 위에 안내 한 줄. 주소 형식이 틀리거나 없는 공연은 404 화면.
- **프로필:** 1200px(상단 내비·홈과 같은 폭과 거터라 좌우 끝선이 맞음). 머리(`ProfileHeader`)는 뮤직보드 프로필과 인스타그램 프로필의 배치를 옮겼다. 내비 바로 아래 전폭 서피스 띠(하단 헤어라인, 위아래 40px · md 이상 56px)이고 안쪽만 1200px 컨테이너다. 왼쪽은 128px 아바타(640px 미만 88px)와 이름(28px → sm 36px/700) · 소개(15px 뮤트, 없으면 '아직 소개글이 없습니다.') · 팔로워/팔로잉 수 한 덩어리를 아바타 높이 가운데에 맞추고, 오른쪽은 `StatTriplet`(칸마다 96px, 내 프로필 리뷰·좋아요한 곡·들은 기록·게시글 4칸, 남의 프로필 리뷰·들은 기록·게시글 3칸)과 그 아래 20px에 48px 높이 전폭 동작 단추(내 프로필은 Secondary '프로필 수정'과 '선호 장르 바꾸기', 남의 프로필은 팔로우). 768px 미만은 아바타·이름 줄 아래로 통계와 단추가 전폭으로 내려온다. 로딩 중에는 같은 모양의 스켈레톤 띠. 띠 아래 회색 본문은 32px 뒤 최애(최근 활동과 같은 격자 `grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6`이라 네 칸이 왼쪽부터 최근 활동 표지와 같은 크기) → 최근 활동 → 탭 리뷰 / 좋아요한 곡 / 보관함 / 게시글 / 리스트 / 설정. 설정은 `ProfileSettings`(프로필 수정, 위험 영역 '회원 탈퇴'는 제목이 경고 레드).
- **로그인·회원가입:** `AuthCard` 432px 가운데, 로고 → 흰 카드(24px 패딩, h1 24px) → 소셜 버튼 → '또는' 구분선 → 필드 → 전폭 Primary → 카드 아래 안내 링크. 소셜 버튼은 `GET /api/auth/providers`에 있는 제공자만 보이고, 응답을 받기 전이나 실패하면 버튼과 구분선 모두 없다. 로그인으로 돌아온 `oauthError`는 `ErrorNotice`로 한 번 보이고 주소에서 지운다.
- **소셜 로그인 버튼:** 높이 48px 전폭 앵커(브라우저 이동이라 `<a>`), 구글 → 네이버 → 카카오 순서로 쌓고 간격 8px. 구글은 공식 Light 버튼 색(흰 바탕·#747775 테두리·#1f1f1f 글자)과 공식 로고, 문구 '구글로 계속하기'. 네이버는 공식 한국어 버튼 이미지(문구 '네이버 로그인')를 비율 그대로 쓰고, 보이는 문구와 접근 이름이 어긋나지 않도록 `alt`는 이미지 속 문구 그대로 '네이버 로그인'으로 둔다. 카카오는 카카오 로그인 디자인 가이드 수치(바탕 #FEE500, 검정 말풍선 심볼, 85% 검정 15px/500 문구 '카카오 로그인')로 직접 그린다. 색은 `index.css`의 `--social-google-*`·`--social-kakao-*` 토큰으로만 둔다. **제공자 가이드가 정한 색이라 코발트 단일 강조색 규칙의 예외**이며, 새 제공자를 더할 때도 공식 가이드를 그대로 따르고 소셜 버튼과 제공자 표시(가입 화면·계정 연결의 작은 마크) 밖으로 번지게 하지 않는다.
- **소셜 콜백·가입:** `/auth/callback`은 `AuthCard` 안의 짧은 로딩 문구(`role="status"`)뿐이고 앱 시작의 세션 복구 결과를 기다려 이동한다. `/signup/social`은 `AuthCard`에 '{제공자} 계정으로 가입' 제목, 받은 이메일 읽기 전용 표시, 추천 아이디가 채워진 아이디 입력, 동의 3개, 전폭 '가입하기'. 10분이 지나면 '가입 시간이 지났어요' 안내와 '로그인 화면으로 이동'.
- **설정의 로그인 연결:** `Card` 안에 제공자 행(24px 로고 · 이름과 '연결됨/연결 안 됨' · Secondary '연결'/'연결 해제'). 비밀번호가 없는 계정은 설명 문구가 달라지고, 프로필 수정의 비밀번호 칸이 '비밀번호 설정'(현재 비밀번호 칸 없음)으로, 회원 탈퇴가 비밀번호 입력 없이 확인만으로 바뀐다. 해제가 409면 행 아래 `ErrorNotice`로 안내한다.
- **관리 콘솔(`/admin/*`, 관리자 전용):** 960px. 사이트 내비는 그대로 두고 h1 위에 밑줄 링크 탭 한 줄('개요 · 신고 · 회원 · 작업 · 기록', `Tabs` 밑줄과 같은 모양, 신고 탭에 대기 수 `CountBadge`). 관리자 템플릿의 사이드바·카드 격자를 쓰지 않고 모든 목록을 '흰 카드 하나 + divide-y 행 + 펼침'(`.mb-reveal`) 틀로 통일한다. 권한이 없으면 404 화면.
  - 개요: 기간 세그먼트(7·30·90일) → '확인할 일'(처리 대기 신고, 연속 실패 작업 → `/admin/jobs#작업`) → 지표 → 추이 막대(SVG, 코발트 한 색) → 구성 → 재방문 코호트 표 → 사람. 적은 표본은 퍼센트 대신 "2/4", 비교 기록이 없으면 비교 문구를 숨긴다.
  - 신고: 대상 하나가 처리 단위인 펼침 행 대기열, 펼친 행 안에서 기각(Secondary)·숨기기(Danger)와 작성자 정지.
  - 회원: 검색(아이디·#번호·이메일 전체) · 상태 세그먼트 · 정렬, 데스크톱 열 표 → 상세는 머리(아바타·배지·정지·로그아웃 동작) → 최근 30일 방문 칸 → 계정 → 활동 → 받은 신고 → 관리 기록. 상태 배지는 12px 한 크기에 코발트 진하기만 다르게(정지 중 코발트 면, 관리자 연한 코발트, 탈퇴 회색).
  - 작업: '외부 데이터'(차트·재검증·신보·사진·공연) · '정리'(토큰 2종·통계 보관) 두 카드와 '외부 API'(setlist.fm 오늘 사용량) 카드. 행은 이름 600 + 14px '매일 05:30 · 다음 실행 내일 05:30' / 오른쪽 '오늘 05:30 · 성공 · 12분'. 상태는 색 점이 아닌 글자로: 성공 잉크, 실패만 경고 레드 600('실패 · 2회 연속', 마지막이 건너뜀이어도 남은 연속 실패를 붙임), 실행 중 링크 코발트 600('실행 중 · 3분째'), 부분 성공·건너뜀·꺼짐 뮤트. 펼치면 InfoGrid 지표(라벨 뮤트, 보조 설명은 운영자 문장) → 최근 10회(서피스 2 바탕, 10회보다 적으면 '…부터 기록한 N회 전부입니다') → Secondary '지금 실행'(막혔으면 비활성 + 이유 문장, 확인 대화상자에 호출량·시간 경고). 실행 중이 있을 때만, 화면이 보이는 동안 5초마다 그 실행을 다시 읽고 끝나면 토스트. 경과 숫자 외에는 움직이지 않는다.
  - 기록: 날짜 소제목('12월 3일 수요일')별 문장 타임라인, 조치·관리자 필터와 회원 칩, '더 보기' 커서.

## Do's and Don'ts

### Do:
- **Do** 바탕은 `mb-bg`, 카드는 `mb-surface`로 두고 구분은 바탕색 차이로 한다.
- **Do** 글자 강조에는 `mb-accent-text`, 면에는 `mb-accent`, 입력칸 테두리에는 `mb-input-border`를 쓴다.
- **Do** 버튼은 44px 높이, 8px 라운드의 Primary / Secondary / Danger / Ghost 네 종류만 쓴다. 영역마다 Primary는 하나.
- **Do** 오류는 `ErrorNotice`(인라인, `role="alert"`)로 보이고, 빈 상태는 `EmptyState`, 로딩은 `Skeleton`으로 각각 실제 문구와 함께 설계한다.
- **Do** 로그인이 필요한 동작은 `/login`으로 보내되 `state: { from: location }`을 넘겨 로그인 후 원래 위치로 돌려보낸다.
- **Do** 아이콘은 `lucide-react`만 쓰고 장식 아이콘에는 `aria-hidden="true"`를 준다.
- **Do** 한국어 문장 표기의 라벨과 `word-break: keep-all`을 유지하고, 긴 본문은 68ch로 제한한다.
- **Do** 새 화면 폭은 1200 / 960 / 760 중에서 고른다.
- **Do** 그리드는 기본 열을 `grid-cols-1`로 두고 넓은 화면의 유동 열은 `minmax(0,1fr)`로 써서, 말줄임 제목이 열을 넓히지 않게 한다.

### Don't:
- **Don't** `alert()`를 쓰지 않는다. 확인·오류는 모두 화면 안에 인라인으로 둔다.
- **Don't** 이모지나 글리프 문자를 아이콘 대신 쓰지 않는다.
- **Don't** 대문자 eyebrow, 넓은 자간, 장식 라벨을 쓰지 않는다.
- **Don't** 카드·버튼·팝오버·흰 면 위의 커버에 그림자를 쓰지 않는다. 그림자는 상세 히어로의 커버 하나뿐이다.
- **Don't** 두 번째 강조색이나 그라데이션, 색 배경 면을 추가하지 않는다. 상태 배지도 코발트의 진하기로만 구별한다. 커버 번짐(히어로·첨부 곡 카드)은 커버가 정하는 데이터 색이라 예외이며, 그 위 글자는 `.mb-tint`로 대비를 지킨다. 수록곡 접힘 안개(`.mb-fog-bottom`)도 예외다. 색을 칠하지 않고 목록의 불투명도만 아래 80px에서 줄이는 마스크라 서피스·다크 모드와 무관하다. 아티스트 사진 띠의 어두운 막(`.mb-banner-scrim`)도 예외다. 색을 더하지 않는 검정 알파 막이고 사진 위 흰 글자 대비를 받치는 용도로만 쓴다.
- **Don't** 메타 글자를 14px 아래로 내리지 않는다. 12px는 Badge 크기로 정한 곳에만 쓴다.
- **Don't** 화면이 저절로 움직이게 하지 않는다. 자동 재생은 히스토그램 막대 등장, 로딩 중 로고 파형, 미리듣기 재생 중 막대뿐이고, 나머지 모션은 누르거나 올리거나 값이 바뀔 때만 재생한다. 스프링 프리셋 밖의 값을 컴포넌트마다 새로 만들지 않고, 목록 항목마다 순차 등장시키지 않으며, 색·불투명도에는 넘침을 주지 않고, 버튼을 원이나 알약으로 바꾸지 않으며, 글자가 떨어지거나 흩어지는 연출을 쓰지 않는다. 모션 라이브러리 의존성은 추가하지 않는다.
- **Don't** 좋아요의 눌림 상태를 추측해 표시하지 않는다. 리뷰·게시글·리스트는 서버 응답의 `liked`를 그대로 쓰고, 응답에 `liked`가 없는 곳은 눌림 표시 없이 개수만 보인다.
- **Don't** 이전 `--mmo-*` 토큰, 크림·테라코타·초록 팔레트, Manrope, `.song-page` 범위 토큰을 쓰지 않는다.

## Known Limits

- 장르 탭은 Wavespace에 저장된 곡만 대상으로 한다. 곡은 리뷰·추천글이 생길 때 저장되므로 iTunes 전체 장르를 둘러볼 수는 없다.
- 곡 상세의 '뒤로' 버튼과 미리듣기 원형 버튼 등 일부는 Button 변형 밖의 개별 스타일이다(알약형 1곳).
- 토큰 밖 예외 값: 구글 로그인 버튼 색(`index.css`의 `--social-google-*`, 구글 브랜드 가이드), 네이버 버튼 이미지의 초록(공식 PNG 그대로), 카카오 버튼 노랑(`--social-kakao-*`, 카카오 디자인 가이드). 로고 블루는 `--mb-logo`(#1d4ed8)로 UI 강조색과 통일되었다.
- 리스트 편집기 폭은 1100px로 1200 / 960 / 760 단계 밖이다.
