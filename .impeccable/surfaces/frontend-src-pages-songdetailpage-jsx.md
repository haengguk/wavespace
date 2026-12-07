---
version: 1
slug: "frontend-src-pages-songdetailpage-jsx"
primary_target: "frontend/src/pages/SongDetailPage.jsx"
related_targets: []
---

# 곡 상세 화면

- 모드: Operate. 방문자: 곡을 찾아온 지인 리스너(로그인/비로그인), 포트폴리오 검토자.
- 할 일: 곡 정보 확인 → 통계·분포로 반응 파악 → 리뷰 읽기 → 내 리뷰 작성·수정. 좋아요·보관함·미리듣기는 보조.
- 데이터: `/api/songs/{id}/ratings`(평균·인원·분포), `/api/songs/{id}/status`(liked·favorited·reviewed·myReview), 리뷰 목록(최신순·추천순).
- 기본 상태: 리뷰 0~3개. 빈 분포·첫 리뷰 유도가 정상 화면이다.
- 상세 설계: `docs/design/musicboard-redesign.md` 6.1.

## Direction contract

THESIS: Musicboard 트랙 페이지의 구조를 거의 그대로 따른다. 헤더(커버·제목·아티스트 + 3칸 통계·주 버튼), 홈/리뷰 탭, 정보 카드의 히스토그램, 액션 목록 사이드바. 다크 테마와 Musicboard 고유 자산은 거부한다.
OWN-WORLD: 회색 바탕 #F2F3F5 위 흰 카드(반경 12, 그림자 없음), 본문 #16181B, 보조 #5E6369, 파란 강조 #0077CC(주 버튼·활성 탭 밑줄·링크), 노란 별·막대 #F5A800, 시스템 산세리프, 고정폭 숫자.
STORY: 방문자는 몇 명이 몇 점을 줬는지 헤더에서 바로 알고, 홈 탭의 분포와 인기 리뷰를 읽고, 로그인 상태라면 대화상자로 리뷰를 쓰거나 고친다.
FIRST VIEWPORT: 상단 흰 내비(로고·검색·음악·커뮤니티). "← 뒤로" 알약, 왼쪽 커버 200, 제목·"{앨범} 수록"·아티스트 줄, 오른쪽 끝 3칸 통계(총 평가 / 평균 x/5 / 내 평점 x/5)와 폭 100% 파란 주 버튼. 그 아래 홈/리뷰 탭, 메인 정보 카드(히스토그램 + 정보 표)와 사이드바 액션 목록 카드.
FORM: seed: none (pinned) — 사용자: "musicboard를 레퍼런스로 두고 거의 비슷하게 작업했으면 좋겠어", 테마는 "라이트로 번역", 범위 "앱 전체".
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
