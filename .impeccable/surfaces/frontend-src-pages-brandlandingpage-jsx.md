---
version: 1
slug: "frontend-src-pages-brandlandingpage-jsx"
primary_target: "frontend/src/pages/BrandLandingPage.jsx"
related_targets: ["frontend/src/components/landing"]
---

# 랜딩 (비로그인 첫 화면, `/`)

Mode: Persuade. 방문자: 링크를 받고 들어온 지인(한국어 음악 리스너). 1순위 행동은 가입, 기능 둘러보기는 보조.

- 할 일: 무엇을 하는 곳인지(기록·디깅·취향 이웃) 첫 화면에서 알고, 실제 곡을 30초 들어 보고, 가입한다.
- 데이터: 직접 고른 유명곡 20곡(`LANDING_SONGS`, 2026-12-20 사용자 결정) + 묶음 미리듣기·평점(`/api/music/ratings`), `/api/concerts`(다가오는 공연 하나), 기록 탭 곡 분포, 공연 탭 아티스트 최근 세트리스트, `/api/auth/providers`. 로그인이 필요한 API는 쓰지 않는다.
- 상태: API가 실패해도 고른 커버는 남고 들을 수 없는 디깅 덱만 조용한 안내, 미리듣기 없는 곡은 막힌 단추, 커버 없는 곡은 음표, 좁은 폭·큰 글자에서 머리 단계별 축소.
- 예시: 커뮤니티 글 카드의 글쓴이·문구는 예시라고 표기. 취향 표의 이름·별점은 예시(표기 없음, 2026-12-14 사용자 결정). 사용자 수·후기는 쓰지 않는다.
- 모션: 히어로 커버 아치와 소개 문단 채움은 스크롤 진행도 연동. 등장은 28px·0.7/0.85s(1024px 미만 그림은 0.5s)·`cubic-bezier(0.22, 1, 0.36, 1)`·묶음 안 80ms 순차(사용자 지정). 저절로 움직이는 장식 없음, 줄인 모션이면 완성 상태.
- 상세 설계와 결정 기록: `docs/plan/32-landing.md`(로컬, Git 제외).

## Direction contract

THESIS: 랜딩의 증거는 실제 곡이다. 누구나 알아볼 곡의 커버 아홉 장이 스크롤에 따라 더미에서 원근 아치로 펴지고, 누르면 그 자리에서 30초가 재생된다. 화면 캡처·목업 폰·지어낸 수치로 설득하는 SaaS 랜딩을 거부한다.
OWN-WORLD: 순백 바탕, 검정 글자와 검정 알약 주 버튼, 코발트는 로고 파형만. 색 면은 셋뿐: 히어로 무대 뒤 고른 곡 커버 색 광원, 고른 기능 탭 알약의 커버 색, 디깅 장 전체를 칠하는 카드 커버 색. 그림은 앱과 같은 회색 면 한 겹, 입체감은 커버 그림자뿐. 글자는 앱 rem 토큰의 극굵은 한글 제목.
STORY: 들은 음악을 별점으로 남기면 분포가 바로 움직인다 → 리스트·추천글·공연으로 이어진다 → 매주 카드를 넘기며 처음 듣는 곡을 담는다 → 같이 평가한 아티스트 다섯 팀의 별점 차이로 취향이 닮은 사람이 보인다(실제 계산식) → 오늘 들은 한 곡부터 가입.
FIRST VIEWPORT: 전용 머리(로고, 바로가기 셋, 로그인, 검정 '무료로 시작하기'), 가운데 두 줄 제목 64px/800, 그 아래 검정 가입 알약과 '기능 둘러보기' 링크, 커버 아홉 장 무대(가운데 224px)와 재생 안내 한 줄. 휴대폰은 40px 제목, 무대 높이 220px.
FORM: seed: none (pinned) — "이제 v4 이걸로 디자인을 확정 지을거야" (v3 기능 탭 + v2 디깅 + v1 취향 찾기 + 검정으로 채워지는 문단 조합, 2026-12-14)
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
