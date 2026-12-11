---
version: 1
slug: "frontend-src-pages-setlistdetailpage-jsx"
primary_target: "frontend/src/pages/SetlistDetailPage.jsx"
related_targets: ["frontend/src/pages/ArtistPage.jsx","frontend/src/components/concert"]
---

# 세트리스트 상세 + 아티스트 공연 탭 (C8)

Mode: Read (세트리스트 상세) / Operate (아티스트 공연 탭). "밝은 음반 진열대" 세계와 C7 공연 부품을 그대로 상속한다.

- 대상: 아티스트의 지난 공연에서 무슨 곡을 불렀는지 보고 그 곡으로 가서 평가하려는 리스너.
- 할 일: 아티스트 페이지 '공연' 탭에서 다가오는 공연(KOPIS)과 지난 세트리스트(setlist.fm, 20개씩 더 보기)를 보고, 세트리스트를 열어 곡 순서를 읽고, 곡을 눌러 곡 상세(있으면) 또는 곡 검색(없으면)으로 간다.
- 제약: setlist.fm 원문(곡명·투어·공연장)은 번역·수정하지 않음. 세트리스트가 보이는 곳마다 응답 url로 출처 링크(rel="noopener"만). DB 저장 없음. 키가 없거나 MBID가 없으면 세트리스트 구역을 숨김. 세트리스트 작성·수정 기능 없음, 틀린 곳은 setlist.fm으로 안내.
- 사용자 확정(2026-12-02): 세트리스트 상세는 760px 한 열. Wavespace에 없는 곡은 '/songs?q=아티스트 곡명' 검색으로.
- 레퍼런스 차용: C7과 같음(SEED 탭·이미지 프레임, transitions.dev 교차 페이드, beui 화살표, shadcn 빈 상태). 세트 구분은 SEED 리스트 헤더처럼 소제목 + 목록 묶음.

## 2026-12-12 개편 (아래 계약보다 우선)

- 회색 묶음을 걷고 흰 바탕 헤어라인 줄, 세트 소제목 24px/700, 제목 800.
- 뒤로 줄을 없애고 제목의 아티스트 이름을 링크로(인기 곡 전체 화면과 같은 규칙).
- 찾은 곡(저장된 곡 + 아티스트의 iTunes 곡 목록)은 평점과 미리듣기, 못 찾은 곡만 돋보기(검색).
- 세트리스트 줄의 화살표는 안쪽 이동 '›'. 바깥 이동만 '↗'.
- 'setlist.fm에서 고칠 수 있음' 안내는 제거(약관의 필수는 출처 링크뿐). 원문 그대로 표기와 `rel="noopener"` 출처 링크는 유지.


## Direction contract

THESIS: 세트리스트는 "공연의 트랙리스트"다. 앨범 수록곡 카드(TrackRow)와 같은 번호·제목 행으로 읽히고, Wavespace에 있는 곡은 바로 평가로 이어진다. 가사 사이트식 긴 텍스트 덤프나 타임라인 장식을 거부한다.

OWN-WORLD: 페이지 회색, 흰 서피스 묶음, 코발트 하나. 세트마다 20px 소제목 + 서피스 목록 묶음, 행은 48px 이상에 번호(뮤트 고정폭) · 곡명(600) · 원문 메모(14px 뮤트) · 끝 아이콘(있는 곡 ›, 없는 곡 돋보기). 녹음 재생·커버·협연은 '녹음'·'원곡: …'·'with …' 12px 코발트 워시 배지.

STORY: 방문자는 날짜·공연장·투어를 확인하고, 본 공연과 앙코르를 순서대로 읽고, 아는 곡을 눌러 곡 상세에서 평가하거나 없는 곡을 검색한다. 출처와 수정 안내로 setlist.fm에 간다.

FIRST VIEWPORT: 760px 열. '‹ 뒤로' → h1 '{아티스트} 세트리스트'(28→40px) → 달력·핀 아이콘 줄(날짜 17px/600, '공연장, 도시, 국가'), 투어 줄, '곡 N개 · Wavespace에 있는 곡 M개' → 첫 세트 소제목과 첫 행들이 첫 화면 안. 아티스트 공연 탭은 '다가오는 공연' 포스터 격자 → '지난 세트리스트' 행 목록 → '더 보기' → setlist.fm 출처.

FORM: 앨범 수록곡 카드 골격을 세트 단위로 반복하는 한 열 문서. seed: none (pinned) — "세트별 곡 순서. 앙코르는 \"앙코르 1\", 커버는 \"원곡: …\", 협연은 \"with …\", 녹음 재생은 \"녹음\" 표시" (docs/plan/15-concerts.md 3.3)과 사용자의 폭·없는 곡 답변.

Signature interaction / motion grammar: 곡 행은 올리면 서피스 2, 끝 아이콘(›)이 2px 오른쪽. 바깥 링크 화살표는 오른쪽 위로 2px. 데이터 첫 표시는 불투명도만(.mb-fade-in), '더 보기'로 붙는 세트리스트는 새로 붙은 묶음만 4px 올라옴(.mb-rise). 순차 등장 없음.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
