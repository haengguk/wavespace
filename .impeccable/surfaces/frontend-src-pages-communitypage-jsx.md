---
version: 1
slug: "frontend-src-pages-communitypage-jsx"
primary_target: "frontend/src/pages/CommunityPage.jsx"
related_targets: ["frontend/src/pages/PostDetailPage.jsx"]
---

# 커뮤니티 피드 (`/community`) · 글 상세 (`/board/:postId`)

Mode: Operate(피드) · Read(글 상세). 피드는 정렬을 바꾸고 그 자리에서 쓰고 반응하는 자주 여는 작업 화면이고, 글 상세는 글 한 편과 첨부 곡을 읽고 댓글을 남기는 읽기 화면이다.

- 할 일: 정렬(최신 | 인기) 고르기 → 맨 위 접힌 글쓰기 줄을 펼쳐 제목·본문(선택: 곡 1개 첨부)을 바로 게시 → 글을 훑으며 좋아요·댓글·링크 복사, 첨부 곡 미리듣기 → 빈 곳을 눌러 글 상세로 가서 전문·첨부 곡을 읽고 댓글. 내 글은 `···`에서 그 자리 수정·삭제, 남의 글은 신고. 예전 목록 주소 `/board`는 `/community`로 보내고 글 상세·글쓰기는 `/board/:postId`·`/board/write` 그대로.
- 데이터: `GET /api/board?sort=createdAt,desc`(최신) · `?sort=likeCount,desc&sort=createdAt,desc`(인기), 20개씩, 끝에서 800px 앞에 다음 쪽. `POST /api/board`(title·content 필수, 곡은 itunesTrackId·songTitle·songArtist·songImageUrl·previewUrl), `PUT`·`DELETE /api/board/{id}`, `POST /api/board/{id}/like`. 오른쪽 칸 `/api/songs/popular?size=5`, `/api/lists?sort=popular&size=3`. 글 상세 `GET /api/board/{id}`, 댓글 `/api/board/{id}/comments`(목록·작성·수정·삭제·좋아요).
- 상태: 처음 불러오는 동안 글 골격 4개(이어 받을 때 2개), 글 0개 '아직 글이 없습니다. 첫 이야기를 남겨 보세요.', 실패 '글을 불러오지 못했습니다.' + '다시 시도'. 로그인 전 글쓰기 줄은 누르면 로그인으로, '게시'는 비활성. 본문이 있어야 '게시'가 켜지고 제목이 비었으면 보내지 않고 제목 줄을 흔듦. 쓰던 글이 있으면 떠날 때 확인. 고른 정렬은 세션 동안 유지(`board_sort`). 오른쪽 칸 묶음은 실패하거나 비면 통째로 숨김. 글 상세: 없는 글 '게시글을 찾을 수 없습니다' + '목록으로', 실패 '게시글을 불러오지 못했습니다' + '다시 시도', 고친 내용이 있는 수정 취소는 확인 창, 로그인 전 좋아요는 로그인으로.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장 게시판 행·14장 670~693행, `.impeccable/design-full.md` Screens '커뮤니티(`/community`)'·'글 상세'. 글쓰기 화면은 별도 브리프(`frontend-src-pages-postwritepage-jsx`).

## Direction contract

THESIS: 커뮤니티는 글이 주인공인 이어지는 피드다. 큰 제목 머리 없이 상단 막대 밑에 붙은 정렬 알약과 접힌 글쓰기 한 줄로 곧장 글이 시작되고, 글 상세는 상자 없는 760px 읽기 열이다. 제목 머리 + 표처럼 늘어선 글 목록 + 다른 화면으로 넘어가는 글쓰기 단추로 짠 게시판 배치를 거부한다.
OWN-WORLD: 순백 바탕, 무채색, 그림자 없음, 주 버튼 검정. 정렬 막대는 흰 95% + 흐림 + 아래 헤어라인, 가운데 두 칸 분할 알약(13px/600)에서 고른 쪽만 글자가 로고 파랑 `--mb-logo`이고 테두리가 파랑에서 헤어라인 색으로 옅어짐 — 코발트·그라데이션 금지의 유일한 예외. 글은 헤어라인으로 나뉜 줄(올리면 `#fafafa`)에 40px 아바타 축, 이름 14px/600 · 상대 시간 13px(· '인기' 글자. 13px은 메타 14px 하한과 달라 14장 686행에서 미정), 제목 16px/700, 본문 15px/1.6 네 줄 접기(최대 62ch). 첨부 곡은 경계 없는 회색 면 카드(`mb-tile`, 12px 라운드, 52px 커버, 곡 15px/600, 미리듣기 원). 반응은 아이콘 + 숫자 알약(보이는 32px, 올리면 검정 5% 면). 오른쪽 칸은 상자 없이 제목 + 줄 목록(40px 커버, 2×2 모자이크). 글 상세는 28/36px 제목, 17px/1.75 본문, 60/72px 커버의 곡 줄, 위아래 헤어라인 반응 줄, 회색 면 하나의 댓글 입력.
STORY: 방문자는 최신이나 인기를 고르고, 맨 위 한 줄에 들어가면 제목·본문·'곡 첨부'가 300ms로 펼쳐져 그 자리에서 글을 올린다. 글을 내려 읽다가 좋아요·댓글·링크 복사를 하거나 첨부 곡을 미리 듣고, 빈 곳을 눌러 글 상세에서 전문과 곡을 읽고 댓글을 남긴다. 끝에 가까워지면 다음 글이 단추 없이 이어 붙는다.
FIRST VIEWPORT: 데스크톱(1024px 이상)은 가운데 941px 묶음 = 640px 피드 | 1px 세로 헤어라인 | 300px 오른쪽 칸(왼쪽 32px 띄움, 상단 막대 아래 고정, '지금 인기 곡' 1~5위 → 헤어라인 → '인기 리스트' 3개, 묶음마다 '더 보기'). 피드 맨 위는 상단 막대 바로 밑에 붙는 정렬 막대(위아래 12px), 그 아래 글쓰기 줄(40px 아바타 · 말줄임 안내 한 줄 · 비활성 '게시' 36px), 이어 글 줄(좌우 24px, 위아래 20px)이 첫 화면 아래까지. h1 '커뮤니티'는 화면 낭독기 전용. 휴대폰은 오른쪽 칸 없이 피드 한 열, 좌우 20px. 글 상세는 840px 틀(md부터 좌우 40px, 안쪽 760px): '← 커뮤니티' → 48px 아바타 · 이름 17px/600 · 작성 시각 | `···` → 제목 28px(md 36px)/700 → 본문 → 첨부 곡 줄 → 좋아요·댓글·링크 복사 줄 → 48px 아래 '댓글 N'(24px/700).
FORM: 큰 머리 없는 고정 정렬 막대 + 이어 보기 피드(가운데 열 | 오른쪽 칸), 상세는 상자 없는 한 열 읽기. seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장). 피드 구성은 2026-12-12 사용자 요청으로 `/community-preview` 시안(Peerlist Scroll 참고)을 정식 `/community`로 승격한 것이고, 분할 알약도 사용자 요청(14장 682·690·692행).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
