---
version: 1
slug: "frontend-src-pages-onboardingpage-jsx"
primary_target: "frontend/src/pages/OnboardingPage.jsx"
related_targets: []
---

# 온보딩 (`/welcome/1`~`/welcome/6`)

Mode: Experience. 가입 직후 한 번 지나는 6단계 흐름이고 앱 안에서 유일하게 몰입 화면 예외(광원·그라데이션·카드 그림자)를 받아, 단계 전환과 고른 것에 반응하는 광원 색이 경험을 이끈다. 입력은 한 줄 소개·장르·별점처럼 가볍다.

- 할 일: 1 환영(인기 곡 커버 부채 + 내 아바타) → 2 한 줄 소개(입력하는 대로 프로필 카드 미리보기에 반영) → 3 선호 장르 여러 개 고르기 → 4 인기 곡(고른 장르 우선)이나 검색 결과에서 곡 아래 별로 바로 평가, 커버를 누르면 평가 창 → 5 추천 회원 팔로우(건너뛰기) → 6 마무리 요약과 둘러볼 곳 셋. '다음'은 늘 누를 수 있고 누를 때 그 단계를 저장. 완료한 사용자가 다시 열면 마지막 단추가 '프로필로 돌아가기', 3단계만 열면(선호 장르 바꾸기) 머리의 '나중에 하기'와 진행 점 없이 '취소' · '저장'이고 저장 즉시 돌아감.
- 데이터: `GET /api/users/me`, `PUT /api/users/me`(bio), `GET /api/genres/preferred` + 장르마다 `/api/songs/popular?genres={code}&size=2&page=0`, `PUT /api/users/me/genres`, 4단계 `GET /api/users/me/reviews`·`/api/songs/popular?genres=…&size=20`·`/api/music/search?term=`·`POST /api/reviews`·`PUT`·`DELETE /api/reviews/{id}`, 5단계 `/api/users/me/follow-suggestions?size=5`, 1단계 `/api/songs/popular?size=16&page=0`, 6단계 `/api/songs/popular?size=12`·`/api/users/me/reviews`, 마칠 때 `POST /api/users/me/onboarding/complete`.
- 상태: 로그인 필요(`ProtectedRoute`). 내 정보 불러오는 중 240px 골격, 실패 '온보딩을 불러오지 못했습니다' + '다시 시도'(둘 다 전용 머리 유지). 단계 번호가 1~6 밖이면 1단계로. 저장 실패는 하단 막대 안 '다음' 바로 위 오류. 장르·곡 목록 실패는 단계 안 오류 + '다시 시도', 검색 결과 없음·둘러볼 곡 없음 빈 상태, 추천할 사람 없음은 한 줄 안내, 커버를 못 받으면 1단계는 아바타만. '나중에 하기'는 바꾼 소개·장르가 있으면 확인 창을 띄우고, 처음 하는 사용자는 나갈 때도 완료 요청을 보낸 뒤 이동.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장 작성·편집 행·14장 726~741행, `docs/plan/05-onboarding.md`(로컬, Git 제외), `.impeccable/design-full.md` Screens '온보딩(`/welcome/1~6`)'.

## Direction contract

THESIS: 온보딩은 설정 양식이 아니라 내 음악 공간이 채워지는 장면이다. 한 번에 한 단계만 보이고, 고른 장르와 평가한 커버가 화면 뒤 광원 색으로 바로 돌아온다. 회색 카드 안 입력칸을 늘어놓은 설정 화면식 마법사를 거부한다.
OWN-WORLD: 흰 바탕 위 두 모서리의 흐린 광원(`blur-3xl`, 22%·15%)이 앞 단계는 아바타 계열 선명한 색, 장르를 고르면 그 장르 무드 색, 곡을 평가하면 그 커버 추출 색으로 700ms 동안만 바뀌고 스스로 움직이지 않음. 앱의 그라데이션·글로우·카드 그림자 금지에서 빠지는 유일한 앱 화면: 장르는 `genreMood.js` 12색 무드 그라데이션 타일(16px 라운드)에 그 장르 인기 곡 커버 두 장을 ±6° 기울여 `shadow-lg`로 얹고, 프로필 미리보기(24px 라운드)와 마무리 벤토 카드(20px 라운드)는 흰 면 + 부드러운 그림자에 옅은 색 그라데이션 그림 칸. 고른 장르는 `scale-[1.02]` + 검정 2px 고리 + 검정 체크 원, 평가한 커버는 금빛 2px 고리 + `★ N` 금빛 알약, 첫 평가 진행은 금빛 세 칸 게이지, 단계 진행은 검정 점. 주 단추 검정, 하단 고정 막대는 흰 면 + 위 헤어라인. 제목 28px/700, Pretendard. 안내는 합쇼체이고 마무리 제목('준비됐어요')과 벤토 설명만 해요체.
STORY: 새 사용자는 인기 곡 커버 부채 아래쪽에 겹쳐 앉은 자기 아바타로 환영받고, 한 줄 소개가 프로필 카드에 그대로 찍히는 것을 보며 쓰고, 장르 타일을 누를 때마다 화면 색이 바뀌는 것을 보고, 곡 아래 별로 세 곡을 평가해 게이지를 '취향 분석 준비 완료!'로 채운다. 취향이 비슷한 사람을 팔로우하거나 건너뛰고, '{이름}님의 음악 공간이 준비됐어요'에서 고른 장르 알약과 평가한 커버 묶음을 확인한 뒤 '시작하기'나 '음악 찾기'·'커뮤니티'·'리스트'로 떠난다.
FIRST VIEWPORT: 전역 머리·푸터·하단 탭 대신 전용 머리(64px, 1120px 열: 왼쪽 링크 아닌 28px 로고 | 오른쪽 '나중에 하기' 14px/600 뮤트)와 화면 아래 고정 막대(64px, sm 72px: Secondary '이전'(1단계는 자리만) · 진행 점 6개(12px 원, 잇는 선은 양옆 단추가 남긴 폭에 맞춤)과 'N / 6' · Primary '다음', 마지막은 '시작하기'). 1단계는 가운데 560px 열: 커버 부채(640px 이상 가운데 132px에서 칸마다 18px 작아지며 4°씩 더 기울고 낮아지는 7장, 미만은 가운데 104px · 5장) 아래쪽에 흰 4px 테두리 88px 아바타가 겹쳐 앉고, 그 아래 '{이름}님, Wavespace에 오신 것을 환영합니다'와 설명. 3~6단계는 1024px 이상 왼쪽 1 : 오른쪽 2 두 열(사이 48px, 왼쪽 제목·선택 수·게이지·요약은 위에 고정), 미만은 한 열. 2단계는 1024px 이상 반반(왼쪽 제목·소개칸 | 오른쪽 최대 400px 프로필 카드), 휴대폰은 제목 → 카드(최애 칸 생략) → 입력. 3단계 장르 타일 2열 · 768px 이상 4열(높이 104/112px). 단계 전환은 들어오는 쪽만 20px 미끄러지는 380ms `spring-fade`.
FORM: 단계 흐름(제목 왼쪽 | 콘텐츠 오른쪽, 환영만 가운데 한 열) + 전용 머리 + 고정 하단 막대. seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장). 온보딩은 그 위에 2026-12-13 사용자 요청(애플 뮤직·스포티파이 온보딩처럼)으로 그라데이션·글로우·카드 그림자 금지에서 빠진 몰입 화면이다(14장 731행, 원문 인용 없음).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
