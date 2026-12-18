---
version: 1
slug: "frontend-src-pages-albumdetailpage-jsx"
primary_target: "frontend/src/pages/AlbumDetailPage.jsx"
related_targets: []
---

# 앨범 상세 (`/albums/:itunesCollectionId`)

Mode: Operate. 앨범을 평가하고 담고 미리 듣는 동작이 머리에 모이는 작업 화면이고, 곡 상세(Operate)와 같은 골격을 그대로 씀.

- 할 일: 앨범 정보 확인 → 평가 요약과 분포로 반응 파악 → 인기 리뷰 읽기 → 머리의 '평가하기' 또는 본문 '내 평점' 바로 별점. 앨범 전체 미리듣기·리스트에 담기·나중에 듣기는 머리, 들은 날 기록·링크 복사는 '동작 더 보기'(768px부터 단추 옆 메뉴, 미만은 시트). 아래로 수록곡·정보, 이 앨범이 담긴 리스트, 같은 아티스트의 다른 앨범. '모두 보기'로 여는 리뷰 화면(`?tab=reviews`)에서 정렬·별점 필터로 리뷰를 훑음.
- 데이터: `/api/albums/{id}`(수록곡 포함), `/api/albums/{id}/ratings`(평균·인원·분포), `/api/albums/{id}/status`(로그인 시 내 리뷰·나중에 듣기·들은 횟수), `/api/albums/{id}/reviews?sort=likeCount`(20개 받아 글 있는 리뷰 3개), 리뷰 화면 `/api/albums/{id}/reviews?sort=createdAt|likeCount&rating=`(10개씩 '더 보기'), `/api/albums/{id}/lists?size=3`, `/api/artists/{아티스트}/albums?artistId=`(다른 앨범 6개, 그 아티스트 이름의 발매만, 정규·EP가 싱글보다 앞).
- 상태: 평가 0개면 평가 블록과 빈 리뷰를 회색 타일 하나로('아직 평가와 리뷰가 없습니다.' + 검정 '리뷰 쓰기' | 내 평점). 별점만 있고 글 리뷰가 없으면 한 줄 타일 `ReviewPrompt`. 로그인 전 주 단추 '로그인하고 평가하기', 내 평가가 있으면 '내 평가 수정', 내 평가 확인 전에는 평가 단추·바로 별점 잠금. 미리듣기할 수록곡이 없으면 미리듣기 단추를 그리지 않음. Apple Music 제공 중단 앨범은 본문 맨 위 회색 타일 안내. 없는 앨범(404·400)은 '앨범을 찾을 수 없습니다' + '음악 찾기', 그 밖의 실패는 '다시 시도'.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장·14장(2026-12-11 앨범 결정 행), `.impeccable/design-full.md` Screens '앨범 상세 — 개편 구조'.

## Direction contract

THESIS: 앨범의 첫인상은 그 앨범 커버가 정한다. 상단 막대까지 감싸는 머리를 커버에서 뽑아 누른 색으로 칠하고 동작을 모두 그 머리에 모으며, 아래 흰 무채색 본문은 평가 → 수록곡 순서로 읽힌다. 오른쪽 액션 사이드바·흰 카드 머리·코발트 주 버튼으로 짠 옛 앨범 페이지를 거부한다.
OWN-WORLD: 머리 면은 `CoverHead`가 커버에서 뽑아 OKLCH로 누른 색(무채색·추출 실패는 `#f3f4f6` / `#18181b`), 글자·아이콘은 면 명도에 따라 검정 `#111111` 또는 흰색. 머리 주 단추는 `--mb-head-btn` 알약(밝은 머리 검정, 어두운 머리 흰색), '미리듣기'는 1.5px 머리 선 알약, 둥근 단추 셋은 48px 선 원에 `aria-label`과 같은 문구의 툴팁. 앨범에는 좋아요 단추가 없음. 본문은 순백, 탭 줄 없음, 섹션 제목 24px/700, 4rem 큰 평균 | 앰버 세로 분포 | 내 평점 세 칸(휴대폰은 타일 하나에 2.5rem 평균 | 낮은 분포, 그 아래 내 평점), 리뷰는 `#f5f5f7` 타일(반경 18, 경계·그림자 없음), 수록곡·정보는 1px 헤어라인 줄, 다른 앨범은 커버 선반. 강조는 검정 하나, 별만 노랑, 입체감은 커버 그림자뿐.
STORY: 방문자는 커버 색과 앨범명으로 무엇인지 먼저 알고 '{형태} · 연도 · N곡 · N분 · 장르'와 별·평균·'평가 N개'를 본 뒤 평가하기나 미리듣기를 누른다. 내려가면 큰 평균·분포·내 평점과 '{이름}님 외 N명이 평가했습니다', 인기 리뷰 3개, 수록곡(11곡 이상이면 접고 'N곡 모두 보기')과 정보(발매일·발매 형태·장르·수록곡·총 재생 시간·출처, Apple Music 링크), 이 앨범이 담긴 리스트, '{아티스트}의 다른 앨범'으로 이어 간다.
FIRST VIEWPORT: 커버 색 면이 상단 막대까지 이어지고 맨 위 56px 줄에 '← 뒤로'(바로 들어왔으면 '← 음악'). lg는 340px 커버(600px 이미지, 반경 10, 머리 색을 어둡게 한 그림자) | 아래 정렬 글 묶음: 형태를 뗀 앨범명 58px/800(-0.04em) → 아티스트 24px/700 링크 › → 메타 17px → 별 + 평균 28px/700 + '평가 N개' 14px → 48px 알약 '평가하기'(주, 최소 132px)·'미리듣기'(선)와 48px 둥근 단추 셋(리스트에 담기·나중에 듣기·동작 더 보기). md는 커버 칸 260px. 머리 아래 여백 64px(휴대폰 48px) 뒤 바로 '평가 및 리뷰'. 휴대폰은 가운데 정렬로 커버 `clamp(160px, 24svh, 220px)` → 앨범명 36px → 아티스트 20px → 메타 15px → 별 줄 → 두 알약이 반씩 나눈 한 줄 → 둥근 단추 셋 한 줄.
FORM: 색 머리 + 흰 본문 두 층. 곡 상세 골격(사이드바·탭 줄 없음)에 평가 및 리뷰 → 수록곡 + 정보 2열(`minmax(0,1fr) 340px`) → 담긴 리스트 → 다른 앨범 선반, 리뷰 화면은 `minmax(0,1fr) 320px`(옆 칸 별점 분포 필터·내 평점). seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
