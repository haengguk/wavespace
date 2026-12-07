---
version: 1
slug: "frontend-src-pages-postwritepage-jsx"
primary_target: "frontend/src/pages/PostWritePage.jsx"
related_targets: ["frontend/src/components/profile/PickDialog.jsx"]
---

# 커뮤니티 글쓰기

Mode: Operate. 로그인 사용자가 커뮤니티에 글 한 편(제목·본문, 선택적으로 곡 1개)을 올리는 화면.
제약: 백엔드는 title·content 필수, 곡은 itunesTrackId로만 연결. 곡 검색은 앱 공통 `useSearchResults`(입력 즉시 검색) 대화상자와 같은 방식.

## Direction contract

THESIS: 글쓰기는 양식이 아니라 한 장의 원고. 카드 두 장(본문/곡 첨부)으로 나눈 설정 화면식 배치를 거부하고, 한 장의 흰 시트 안에서 곡·제목·본문이 글의 순서대로 쌓임.
OWN-WORLD: Wavespace 그대로. 회색 바탕 위 흰 시트, 코발트 하나, 그림자 없음, Pretendard. 첨부 곡은 커뮤니티 목록의 '첨부한 곡' 카드와 같은 흐린 커버 워시 카드로 보여, 쓰는 순간 목록에서의 모습이 보임.
STORY: 화면 제목(새 글)에 초점이 온 뒤 바로 다음 칸이 제목 입력. 시트 빈 곳을 누르면 본문으로 이어 씀. 쓰다가 하단 도구줄의 '곡 첨부'로 검색 창을 열어 입력 즉시 결과에서 곡을 고르면 시트 머리에 카드가 붙음. 상단 바의 등록으로 끝. 쓰던 글은 나갈 때 확인.
FIRST VIEWPORT: 내비 아래 붙는 얇은 작성 바(왼쪽 '커뮤니티' 돌아가기, 가운데 '새 글', 오른쪽 Primary '등록'). 그 아래 720px 흰 시트: (첨부 곡 카드) → 28px 굵은 제목 입력 → 17px 본문 입력이 시트 높이를 채움 → 시트 하단에 붙는 도구줄('곡 첨부' 단추, 데스크톱에서 Ctrl Enter 등록 안내).
FORM: 집중 작성 시트, 목록 7순위 중 7번(THE ROLL 선두). seed: none (unavailable)
SIGNATURE: 곡을 고르면 첨부 카드가 settle 스프링으로 시트 머리에 내려앉음(움직임 줄이기 설정이면 즉시).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
