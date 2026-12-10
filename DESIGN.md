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

<!-- impeccable:design-map -->
Name: Wavespace
Colors: primary: cobalt #1d4ed8; secondary: star-amber #e59a00; neutral: page-paper #f5f4f0; semantic: alert-red #c62828; primary: cobalt-deep #1e40af; primary: cobalt-link #1d4ed8 (+9 more in the sidecar)
Fonts: Pretendard Variable (display, headline, section, stat, body, title, lead, meta)
Spacing: xs 8px, sm 12px, md 16px, lg 24px, xl 48px
Radius: cover 4px, segment 6px, control 8px, card 8px, round 9999px
North Star: "밝은 음반 진열대"
Rules:
- The One Blue Rule. UI 강조색과 로고 파형은 딥 블루(`#1d4ed8`) 단일 계열로 통일한다.
- The Link-Text Rule. 흰 면 위의 글자 강조는 `accent-text`를, 면(버튼 배경·밑줄)에는 `accent`를 쓴다.
- The Field Border Rule. 입력칸 테두리만 `input-border`다.
- The Plain Label Rule. 라벨·탭·상태 글자는 보통의 한국어 문장 표기로 쓴다.
- The Formal Tone Rule. 화면의 안내·오류·상태 문구는 합쇼체(`~습니다`/`~입니다`)로 통일한다.
- The Tabular Numbers Rule. 개수·평점·날짜·시간 등 모든 숫자는 전역 설정의 tabular-nums로 정렬한다.
- The Warm Paper & Hairline Rule. 따뜻한 종이 바탕(`#f5f4f0`) 위 흰 카드는 1px 미세 경계로 구분하고, 앨범 커버(`CoverArt`)에만 미세한 외곽 링과 얕은 그림자(`shadow-sm`)를 허용한다.
Don't:
- Don't `alert()`를 쓰지 않는다.
- Don't 이모지나 글리프 문자를 아이콘 대신 쓰지 않는다.
- Don't 대문자 eyebrow, 넓은 자간, 장식 라벨을 쓰지 않는다.
- Don't 카드·버튼·팝오버에 무거운 그림자를 쓰지 않는다(앨범 커버와 활성 세그먼트의 미세 입체감만 예외).
- Don't 두 번째 강조색이나 그라데이션, 색 배경 면을 추가하지 않는다(상세 히어로 커버 색 번짐만 예외).
- Don't 메타 글자를 14px 아래로 내리지 않는다.
- Don't 화면이 저절로 움직이게 하지 않는다.
- Don't 좋아요의 눌림 상태를 추측해 표시하지 않는다.
- Don't 이전 `--mmo-*` 토큰, 크림·테라코타·초록 팔레트, Manrope, `.song-page` 범위 토큰을 쓰지 않는다.
Do:
- Do 바탕은 `mb-bg`(`#f5f4f0`), 카드는 `mb-surface` + `border-mb-border/80`으로 두고, 커버에는 미세한 링·그림자를 둔다.
- Do 글자 강조에는 `mb-accent-text`, 면에는 `mb-accent`, 입력칸 테두리에는 `mb-input-border`를 쓴다.
- Do 버튼은 44px 높이, 8px 라운드의 Primary / Secondary / Danger / Ghost 네 종류만 쓴다.
- (+6 more)
Map: frontend/src/index.css
Map: frontend/tailwind.config.js
Map: docs/design/musicboard-redesign.md
Map: frontend/public/fonts/pretendard-43768097
Map: frontend/src/pretendard.css
Map: frontend/public/fonts/Pretendard-LICENSE.txt
Map: frontend/src/utils/kick.js
Map: frontend/src/components/ui/
Full: .impeccable/design-full.md (read a section when you need its detail)
