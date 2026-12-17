---
version: 1
slug: "frontend-src-pages-onboardingpage-jsx"
primary_target: "frontend/src/pages/OnboardingPage.jsx"
related_targets: []
---

# 온보딩 (`/welcome/1`~`/welcome/4`, 선호 장르만 바꾸기 `/welcome/genres`)

Mode: Experience. 가입 직후 한 번 지나는 4단계 흐름이고 앱 안에서 유일하게 몰입 화면 예외(광원·그라데이션·카드 그림자)를 받아, 단계 전환과 고른 것에 반응하는 광원 색이 경험을 이끈다. 입력은 장르·별점·팔로우처럼 누르기만 하면 된다.

- 할 일: 1 선호 장르 여러 개 고르기(제목이 환영 인사를 겸함) → 2 인기 곡(고른 장르 우선)이나 검색 결과에서 곡 아래 별로 바로 평가, 커버를 누르면 평가 창 → 3 추천 회원 팔로우 → 4 마무리 요약과 둘러볼 곳 넷(디깅이 첫 칸). 오른쪽 단추는 고른 것이 없으면 회색 '건너뛰기', 있으면 검정 '다음'이고 누를 때 그 단계를 저장. '나중에 하기'는 완료로 남기지 않아 다음 로그인 때 다시 나옴(4단계에는 없음). 완료한 사용자가 다시 열면 마지막 단추가 '프로필로 돌아가기'. 선호 장르 바꾸기(`/welcome/genres`)는 머리의 '나중에 하기'와 진행 점 없이 '취소' · '저장'이고 저장 즉시 돌아감.
- 데이터: `GET /api/users/me`, `GET /api/genres/preferred` + 장르마다 `/api/songs/popular?genres={code}&size=2&page=0`, `PUT /api/users/me/genres`(바뀐 때만), 2단계 `GET /api/users/me/reviews`·`/api/songs/popular?genres=…&size=20`·`/api/music/search?term=`·`POST /api/reviews`·`PUT`·`DELETE /api/reviews/{id}`, 3단계 `/api/users/me/follow-suggestions?size=5`·`PUT`·`DELETE /api/users/{id}/follow`, 4단계 `/api/songs/popular?size=16`·`/api/users/me/reviews`, 마칠 때 `POST /api/users/me/onboarding/complete`.
- 상태: 로그인 필요(`ProtectedRoute`). 내 정보 불러오는 중 240px 골격, 실패 '온보딩을 불러오지 못했습니다' + '다시 시도'(둘 다 전용 머리 유지). 단계 번호가 1~4 밖이면 1단계로. 저장 실패는 하단 막대 안 오른쪽 단추 바로 위 오류. 장르·곡 목록 실패는 단계 안 오류 + '다시 시도', 검색 결과 없음·둘러볼 곡 없음 빈 상태, 추천할 사람 없음은 한 줄 안내, 인기 곡 커버를 못 받으면 디깅 칸은 그림 없이 이름과 단추만. '나중에 하기'는 저장하지 않은 장르가 있으면 확인 창을 띄우고, 완료 요청 없이 로그인 전에 보던 화면(`state.returnTo`) 또는 홈으로 이동.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장 작성·편집 행·14장 726~741행, `docs/plan/05-onboarding.md`(로컬, Git 제외), `.impeccable/design-full.md` Screens '온보딩(`/welcome/1~6`)'.

## Direction contract

THESIS: 온보딩은 설정 양식이 아니라 내 음악 공간이 채워지는 장면이다. 한 번에 한 단계만 보이고, 고른 장르와 평가한 커버가 화면 뒤 광원 색으로 바로 돌아온다. 회색 카드 안 입력칸을 늘어놓은 설정 화면식 마법사를 거부한다.
OWN-WORLD: 흰 바탕 위 두 모서리의 흐린 광원(`blur-3xl`, 22%·15%)이 처음에는 아바타 계열 선명한 색, 장르를 고르면 그 장르 무드 색, 곡을 평가하면 그 커버 추출 색으로 700ms 동안만 바뀌고 스스로 움직이지 않음. 앱의 그라데이션·글로우·카드 그림자 금지에서 빠지는 유일한 앱 화면: 장르는 `genreMood.js`의 장르별 무드 그라데이션 타일(16px 라운드)에 그 장르 인기 곡 커버 두 장을 ±6° 기울여 `shadow-lg`로 얹고, 마무리 벤토 카드(20px 라운드)는 흰 면 + 부드러운 그림자에 옅은 색 그라데이션 그림 칸. 고른 장르는 `scale-[1.02]` + 검정 2px 고리 + 검정 체크 원, 평가한 커버는 금빛 2px 고리 + `★ N` 금빛 알약, 첫 평가 진행은 금빛 세 칸 게이지, 단계 진행은 검정 점. 주 단추 검정(고른 것이 없는 단계만 회색 '건너뛰기'), 하단 고정 막대는 흰 면 + 위 헤어라인. 제목 28px/700, Pretendard. 안내는 합쇼체이고 마무리 제목('준비됐어요')과 벤토 설명만 해요체.
STORY: 새 사용자는 자기 이름이 든 환영 인사를 읽으며 바로 장르를 고르고, 타일을 누를 때마다 화면 색이 바뀌는 것을 보고, 곡 아래 별로 세 곡을 평가해 게이지를 '취향 분석 준비 완료!'로 채운다. 관심 가는 사람을 팔로우하거나 건너뛰고, '{이름}님의 음악 공간이 준비됐어요'에서 고른 장르 알약과 평가한 커버 묶음을 확인한 뒤 '시작하기'나 '디깅 시작'·'음악 찾기'·'커뮤니티'·'리스트'로 떠난다.
FIRST VIEWPORT: 전역 머리·푸터·하단 탭 대신 전용 머리(64px, 1120px 열: 왼쪽 링크 아닌 28px 로고 | 오른쪽 '나중에 하기' 14px/600 뮤트, 4단계에는 없음)와 화면 아래 고정 막대(64px, sm 72px: Secondary '이전'(1단계는 자리만) · 진행 점 4개(12px 원, 잇는 선은 양옆 단추가 남긴 폭에 맞춤)과 'N / 4' · Secondary '건너뛰기' 또는 Primary '다음'(최소 폭 96px로 같음), 마지막은 '시작하기'). 모든 단계가 1024px 이상 왼쪽 1 : 오른쪽 2 두 열(사이 48px, 왼쪽 제목·선택 수·게이지·요약은 위에 고정), 미만은 한 열. 1단계 제목은 '{이름}님, 환영합니다.' / '좋아하는 장르부터 골라 주세요' 두 줄이고 장르 타일은 2열 · 768px 이상 4열(높이 104/112px), 12개라 줄 끝까지 참(홀수면 마지막 타일이 두 칸을 채움). 단계 전환은 들어오는 쪽만 20px 미끄러지는 380ms `spring-fade`.
FORM: 단계 흐름(제목 왼쪽 | 콘텐츠 오른쪽) + 전용 머리 + 고정 하단 막대. seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장). 온보딩은 그 위에 2026-12-13 사용자 요청(애플 뮤직·스포티파이 온보딩처럼)으로 그라데이션·글로우·카드 그림자 금지에서 빠진 몰입 화면이다(14장 731행, 원문 인용 없음).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
