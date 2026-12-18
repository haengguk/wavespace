---
version: 1
slug: "frontend-src-pages-songdetailpage-jsx"
primary_target: "frontend/src/pages/SongDetailPage.jsx"
related_targets: []
---

# 곡 상세 화면

- 모드: Operate. 방문자: 곡을 찾아온 지인 리스너(로그인/비로그인), 포트폴리오 검토자.
- 할 일: 곡 정보 확인 → 평가 요약과 분포로 반응 파악 → 리뷰 읽기 → 내 평점·리뷰 남기기. 좋아요·리스트에 담기·나중에 듣기·들은 날 기록·미리듣기는 머리의 보조 동작.
- 데이터: `/api/songs/{id}/ratings`(평균·인원·분포), `/api/songs/{id}/status`(liked·favorited·reviewed·myReview), 리뷰 목록(최신순·추천순).
- 기본 상태: 리뷰 0~3개. 빈 분포·첫 리뷰 유도가 정상 화면이다.
- 상세 설계: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외). 기준 시안: `.impeccable/mocks/song-detail/mix-c2-a.html`.

## Direction contract

THESIS: 곡의 첫인상은 그 곡의 커버가 정한다. 상단 막대까지 감싸는 머리 영역을 커버에서 뽑은 색으로 칠하고, 그 아래 본문은 어떤 곡이든 같은 흰 무채색으로 둔다. 흰 카드 머리·액션 사이드바·코발트 주 버튼으로 짠 Musicboard식 트랙 페이지를 거부한다.
OWN-WORLD: 머리는 커버 대표색을 원색 그대로 쓰지 않고 OKLCH 밝기·채도를 눌러 만든 차분한 면(곡마다 바뀜, 예: 노랑 #fdc903 → 머스타드 #bc9a39). 무채색 커버는 연회색 #f3f4f6 / 딥 차콜 #18181b. 머리 글자·아이콘은 면 명도에 따라 검정 #111111 또는 흰색, 주 버튼은 검정 알약이고 어두운 머리에서만 흰 바탕 + 검정 글자로 뒤집힘. 선 버튼·둥근 아이콘 버튼은 글자색 테두리, 둥근 버튼마다 aria-label과 같은 문구의 툴팁. 본문은 순백 바탕, 글자 #111111·보조 #6e6e73, #f5f5f7 회색 채움 타일(반경 18, 경계·그림자 없음), 1px #e8e8ed 줄 목록, 노란 별, 활성 탭·선택 칩은 검정, Pretendard, 고정폭 숫자. 코발트는 로고 파형에만. 입체감은 커버 그림자뿐. 서명 상호작용은 상단 막대: 맨 위에서는 머리 색, 머리를 지나면 흰 반투명 흐림으로 200ms 전환.
STORY: 방문자는 커버 색만으로 어떤 곡인지 먼저 느끼고, 머리에서 별·평균·리뷰 수를 보고 리뷰 쓰기나 미리듣기를 누른다. 내려가면 큰 평균·얇은 분포 막대·내 평점(바로 별점)을 한 줄로 읽고, 리뷰 타일을 읽고, 수록곡과 정보, 이 곡이 담긴 리스트로 이어 간다.
FIRST VIEWPORT: 커버 색 면이 상단 막대까지 감싼다. 왼쪽 커버 340px(반경 10, 머리 색을 어둡게 한 그림자), 오른쪽은 아래 정렬로 제목 58px/800, 아티스트 24px 링크, "{앨범} 수록 · 연도 · 길이 · 장르", 별 + 평균 + "리뷰 n개 · 좋아요 n", 그 아래 리뷰 쓰기(주, 48px 알약)·미리듣기(선)·좋아요·리스트에 담기·나중에 듣기·더 보기(둥근 단추, 툴팁). 머리 아래는 탭 줄 없이 평가 및 리뷰로 바로 이어진다. 오른쪽 액션 사이드바는 없고, 본문 아래쪽 수록곡 + 정보 2열은 유지. 모바일은 커버 `clamp(160px, 24svh, 220px)` 가운데, 제목 36px, 알약 둘 한 줄 + 둥근 단추 다섯('동작 더 보기' 바로 왼쪽이 '이 곡에서 디깅') 한 줄. 1280px부터 디깅은 '미리듣기' 다음의 선 알약.
FORM: seed: none (pinned) — 사용자: "우리 프론트는 이 합본으로 전체 수정을 하도록 하자"(합본 = C-2 커버 색감 몰입형 머리 + A 애플 뮤직 미니멀 본문, 시안 `.impeccable/mocks/song-detail/mix-c2-a.html`).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
