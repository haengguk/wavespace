---
version: 1
slug: "frontend-src-pages-communitypage-jsx"
primary_target: "frontend/src/pages/CommunityPage.jsx"
related_targets: ["frontend/src/pages/PostDetailPage.jsx"]
---

# 커뮤니티 피드 (`/community`) · 글 상세 (`/board/:postId`)

Mode: Operate(피드) · Read(글 상세). 피드는 정렬을 바꾸고 그 자리에서 쓰고 반응하는 자주 여는 작업 화면이고, 글 상세는 글 한 편과 첨부 곡을 읽고 댓글을 남기는 읽기 화면이다.

- 할 일: 정렬(최신 | 인기) 고르기 → 맨 위 작성 줄(휴대폰은 탭 줄의 '글쓰기')을 펼쳐 제목·본문(선택: 곡 1개 첨부)을 바로 올림 → 글을 훑으며 좋아요·댓글·링크 복사, 첨부 곡 미리듣기 → 빈 곳을 눌러 글 상세로 가서 전문·첨부 곡을 읽고 댓글. 내 글은 `···`에서 그 자리 수정·삭제, 남의 글은 신고. 예전 목록 주소 `/board`는 `/community`로 보내고 글 상세·글쓰기는 `/board/:postId`·`/board/write` 그대로.
- 데이터: `GET /api/board?excludeNotices=true&sort=createdAt,desc`(최신) · `?excludeNotices=true&sort=likeCount,desc&sort=createdAt,desc`(인기), 20개씩, 끝에서 800px 앞에 다음 쪽. `POST /api/board`(title·content 필수, 곡은 itunesTrackId·songTitle·songArtist·songImageUrl·previewUrl), `PUT /api/board/{id}`(곡은 itunesTrackId를 보내면 교체, `removeSong: true`면 빼기, 둘 다 없으면 유지)·`DELETE /api/board/{id}`, `POST /api/board/{id}/like`. 공지 `GET /api/board/notices`(최근에 올린 순, 최대 3개, id·title·commentCount·createdAt), 관리자는 작성할 때 `notice: true` 또는 `PUT`·`DELETE /api/admin/posts/{id}/notice`(직접 쓴 글만). 오른쪽 칸 `/api/board/popular-songs?size=5`(비거나 실패하면 `/api/songs/popular?size=5`), `/api/lists?sort=popular&size=3`. 글 상세 `GET /api/board/{id}`(`followedByMe`는 여기서만 내려옴), 댓글 `/api/board/{id}/comments`(목록·작성·수정·삭제·좋아요).
- 공지: 작성 줄 아래, 글 목록 위에 제목만 한 줄씩. 두 정렬 모두 같은 자리이고 피드에서는 빠진다. 관리자에게만 펼친 도구줄의 '공지'(누르면 아이콘이 체크로, 올리기가 '공지 올리기'로 바뀜)와 내 글 `···`의 '공지로 올리기'·'공지 내리기'(상세)가 보인다. 비거나 실패하면 자리째 없다.
- 상태: 처음 불러오는 동안(공지까지 받을 때까지) 글 골격 4개(이어 받을 때 2개), 글 0개 '아직 글이 없습니다. 첫 이야기를 남겨 보세요.', 실패 '글을 불러오지 못했습니다.' + '다시 시도'. 로그인 전 작성 줄은 안내 문구·'곡 첨부'·'글쓰기' 모두 로그인으로. 펼친 '올리기'는 늘 켜져 있고 빈 칸이 있으면 보내지 않고 그 칸에서 알림(제목이 비었으면 제목 줄을 흔듦). 쓰던 글이 있으면 떠날 때 확인. 고른 정렬은 세션 동안 유지(`board_sort`). 오른쪽 칸의 많이 언급된 곡은 비면 인기 곡으로 채우고, 인기 리스트는 비면 통째로 숨김. 댓글 '등록'은 늘 켜져 있고 비어 있으면 입력칸으로. 글 상세: 없는 글 '게시글을 찾을 수 없습니다' + '목록으로', 실패 '게시글을 불러오지 못했습니다' + '다시 시도', 고친 내용이 있는 수정 취소는 확인 창, 로그인 전 좋아요는 로그인으로.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장 게시판 행·14장 2026-12-18 커뮤니티 행, DESIGN.md The Community Thread Rule, `.impeccable/design-full.md` Screens '커뮤니티(`/community`)'·'글 상세'. 글쓰기 화면은 별도 브리프(`frontend-src-pages-postwritepage-jsx`).

## Direction contract

THESIS: 커뮤니티는 짧은 대화가 이어지는 피드다. 글 하나가 블로그 글이 아니라 한마디처럼 읽히도록 제목과 본문을 같은 크기로 붙이고, 상자 대신 1px 선으로만 나눈다. 글 상세는 그 한마디를 620px 열에 펼친 것이고 본문 바로 아래에서 댓글이 이어진다. 회색 덩어리로 감싼 작성칸·카드, 큰 제목의 블로그 상세, 열 끝까지 늘어난 빈 막대 같은 곡 카드를 거부한다.
OWN-WORLD: 순백 바탕에 1px `#e8e8ed` 선, 무채색, 그림자 없음, 회색 면 없음(The Community Thread Rule). 검정이 앵커다: 글쓰기·올리기·팔로우·첨부 곡 재생·등록은 처음부터 검정 알약이나 원. 정렬은 글자 폭 밑줄 탭. 글은 왼쪽 36px 아바타 열과 그 아래로 이어지는 1.5px 선, 오른쪽에 이름 14px/700 · 시간, 제목 15px/700, 본문 15px/1.55 세 줄 접기. 첨부 곡은 최대 390px(상세 440px)의 선 두른 흰 카드. 오른쪽 칸은 상자 없이 14px 제목과 36px 커버 줄. 글 상세는 40px 아바타 작성자 줄, 20px/800 제목, 16px/1.7 본문, 선 사이 반응 줄, 아바타 열 댓글.
STORY: 방문자는 최신이나 인기를 고르고, 작성 줄을 누르면 제목·본문·'곡 첨부'가 300ms로 펼쳐져 그 자리에서 글을 올린다. 휴대폰은 첫 화면을 글로 채우고 탭 줄의 검정 '글쓰기'가 작성칸을 펼친다. 글을 내려 읽다가 좋아요·댓글·링크 복사를 하거나 첨부 곡을 미리 듣고 본문에 적힌 YouTube 영상을 그 자리에서 보며, 빈 곳을 눌러 글 상세로 가서 작성자를 팔로우하거나 본문 바로 아래에서 댓글을 남긴다. 끝에 가까워지면 다음 글이 단추 없이 이어 붙는다.
FIRST VIEWPORT: 데스크톱(1024px 이상)은 974px 틀: 24px 제목 '커뮤니티'와 밑줄 탭이 앉은 선 → 작성 줄(36px 아바타 · 안내 · '곡 첨부' · 검정 '글쓰기') → 공지(있을 때) → 글 줄 | 260px 오른쪽 칸('요즘 많이 언급된 곡 · 최근 30일' 다섯 줄, 1px 선, '인기 리스트' 세 줄). 768~1023px은 오른쪽 칸 없이 가운데 610px 한 열. 768px 미만은 보이는 제목과 접힌 작성 줄 없이 탭 줄(최신 · 인기 | 검정 '글쓰기') 바로 아래부터 글이고 선은 화면 끝까지. 글 상세는 가운데 620px: '← 커뮤니티' → 작성자 줄(검정 '팔로우' · `···`) → 제목 → 본문 → 첨부 곡 → 날짜·집계 → 선 사이 반응 줄 → 댓글 입력 → 댓글.
FORM: 밑줄 탭 + 열린 작성 줄 + 아바타 열 피드(피드 | 상자 없는 보조 열), 상세는 같은 문법의 한 열 대화. seed: pinned — 사용자(2026-12-18)가 고른 시안 `community-directions-v2.html`의 '1 · 스레드/대화형'과 그 점검 보정안. 같은 날 먼저 만든 '에디토리얼 스트림'(회색 면 작성칸, 28/36px 상세 제목)을 대신한다.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
