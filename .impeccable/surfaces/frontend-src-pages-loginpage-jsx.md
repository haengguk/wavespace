---
version: 1
slug: "frontend-src-pages-loginpage-jsx"
primary_target: "frontend/src/pages/LoginPage.jsx"
related_targets: ["frontend/src/pages/SignupPage.jsx","frontend/src/pages/SocialSignupPage.jsx","frontend/src/pages/FindAccountPage.jsx","frontend/src/pages/ResetPasswordPage.jsx","frontend/src/pages/VerifyEmailPage.jsx","frontend/src/pages/VerifyEmailPendingPage.jsx"]
---

# 인증 흐름 (`/login` · `/signup` · `/signup/social` · `/find-account` · `/reset-password` · `/verify-email` · `/verify-email/pending`)

Mode: Operate. 짧은 양식 하나(로그인·가입·재설정)나 상태 안내 하나를 끝내고 다음 화면으로 떠나는 작업 화면이라 입력·오류·다음 길이 분명해야 한다.

- 할 일: 로그인(소셜 또는 '아이디 또는 이메일' + 비밀번호) → 원래 가려던 곳, 인증 대기·온보딩 미완료면 그 화면. 가입(소셜, 또는 아이디·비밀번호·사용자 이름·이메일·약관 동의 셋) → 같은 자격으로 바로 로그인 → 인증 대기 → 메일 링크(`/verify-email`)로 인증 → 온보딩 미완료면 '시작하기'로 `/welcome/1`. 소셜 가입은 받은 이메일 확인 + 사용자 이름 + 동의 후 '가입하기'(계정 확인 뒤 10분 안). 계정 찾기는 인증한 이메일로 아이디·재설정 링크(30분) 받기, 재설정은 새 비밀번호 두 번 → 로그인으로. 인증 대기는 다시 보내기·주소 바꾸기·다른 기기 인증 확인, 다른 계정은 머리의 '로그아웃'.
- 데이터: `POST /api/auth/login`, `GET /api/auth/providers`(한 번 받아 기억, 소셜 시작은 브라우저 이동), `POST /api/auth/signup`, `GET /api/users/username-availability`, `GET /api/auth/social/pending`·`POST /api/auth/social/signup`, `POST /api/auth/password-reset/request`·`/confirm`, `POST /api/auth/email/verify`, `POST /api/users/me/email/verification`(다시 보내기), `PUT /api/users/me/email`(주소 바꾸기), 인증 대기의 '확인하기'는 내 정보 다시 읽기.
- 상태: 로그인 — 빈 칸 제출은 칸 아래 오류와 첫 빈 칸 초점, 잘못된 자격 '아이디 또는 비밀번호가 올바르지 않습니다.', 정지 계정(서버 문구 + 문의 연락처), 호출 제한, 서버 연결 실패, 소셜이 돌려보낸 `oauthError`는 `ErrorNotice`로 한 번만 보이고 주소에서 지움, 비밀번호 변경·설정 뒤 안내 문장, 이미 로그인했으면 바로 이동. 가입 — 칸을 떠날 때 검증해 칸 아래 오류, 409 충돌은 그 칸에, 동의 누락은 첫 빈 항목에 초점(오류 문구는 제출하거나 약관 묶음을 떠난 뒤), 가입 뒤 로그인 실패면 '가입이 완료되었습니다' + '로그인 화면으로 이동'. 소셜 가입 — 확인 중 · '가입 시간이 지났습니다' · '가입 정보를 불러오지 못했습니다' + '다시 시도'. 계정 찾기 — 계정이 있든 없든 같은 '메일을 확인해 주세요'. 재설정 — '재설정 링크를 사용할 수 없습니다' + '재설정 메일 다시 받기'. 메일 인증 — 확인 중 · 완료 · 다른 계정이 쓰는 이메일 · 서버 오류 · 링크 무효(로그인했으면 다시 보내기). 인증 대기 — 보낸 뒤 남은 시간 동안 다시 보내기 비활성, 그동안만 한도 문구('주소마다 한 시간에 세 번'), 이메일이 없으면 등록 양식, 인증되면 토스트와 함께 이동. 소셜 단추는 켜진 제공자만, 받기 전에는 지난 방문의 제공자 수만큼 48px 골격과 구분선으로 자리를 잡고, 실패하거나 0개면 단추·구분선 없이 이메일 양식만. `/auth/callback`도 같은 인증 머리를 쓰지만 이 브리프 대상 밖.
- 참고 문서: `docs/plan/30-fe-redesign-cover-head.md`(로컬, Git 제외) 6장 인증·안내 행·7장 6단계·14장 742~748행, `.impeccable/design-full.md` Screens '로그인·회원가입'·'소셜 로그인 버튼'·'소셜 콜백·가입'.

## Direction contract

THESIS: 인증은 한 번에 한 가지를 끝내는 400px 한 열이다. 로고만 남긴 머리 아래 카드도 장식도 없이 제목 → (소셜 단추) → 회색 면 입력칸 → 전폭 검정 단추 → 다음 길 한 줄이 순서대로 쌓인다. 회색 카드 위 큰 로고·그림·홍보 문구를 얹은 로그인 페이지를 거부한다.
OWN-WORLD: 순백 바탕. 상단 64px 막대는 흰 95% + 흐림 + 아래 헤어라인에 로고만(인증 대기만 오른쪽 고스트 '로그아웃'), 휴대폰 하단 탭 없음. 제목 28px/700, 라벨 15px/600, 안내 15px·힌트 14px 뮤트. 입력칸은 테두리 없는 `#f5f5f7` 회색 면 44px · 12px 라운드, 포커스는 2px 잉크 고리, 오류는 빨간 고리 + 칸 아래 문구. 주 단추는 전폭 검정 44px 알약 하나, 보조는 회색 채움 알약. 소셜 단추만 제공자 가이드 색(구글 Neutral `#F2F2F2` + 공식 로고, 네이버 공식 이미지, 카카오 `#FEE500` + 검정 말풍선)으로 48px · 12px 라운드 — 검정 단일 강조의 예외이고 문구는 '… 로그인'. '또는'은 양옆 헤어라인. 아이콘은 인증 대기의 40px 회색 원 안 메일 하나뿐. 이동 링크는 검정 600 글자 + 올리면 밑줄. 합쇼체, 아래 안내는 '~신가요?' 말투.
STORY: 처음 온 사람은 구글·네이버·카카오 중 하나를 누르거나 아이디·비밀번호·사용자 이름·이메일과 동의 셋으로 가입하고, 바로 로그인돼 인증 대기 화면에서 메일을 기다린다. 메일의 링크를 누르면 '이메일 인증을 마쳤습니다'에서 '시작하기'로 온보딩에 들어간다. 돌아온 사람은 로그인하고, 잊었으면 인증한 이메일로 아이디와 재설정 링크를 받아 새 비밀번호를 정한 뒤 다시 로그인한다.
FIRST VIEWPORT: 로고만 둔 64px 머리 아래, 흰 바탕 가운데 400px 열(좌우 16px). 768px 이상은 머리 아래 화면 높이 안에서 세로 가운데보다 조금 위(아래 여백 14vh), 미만은 위 32px(sm 56px)부터. 로그인: h1 '로그인' → 48px 소셜 단추(구글 → 네이버 → 카카오, 간격 8px) → '또는' → '아이디 또는 이메일'·'비밀번호' 칸 → 전폭 '로그인'(주 동작) → '아이디·비밀번호 찾기' → 24px 아래 가운데 14px '아직 계정이 없으신가요? 회원가입'. 가입은 같은 틀에 칸 넷(칸마다 14px 힌트)과 약관 동의('모두 동의' + 이용약관·개인정보·만 14세) 뒤 전폭 '회원가입'이라 위에서부터 흐름. 소셜 가입은 제공자 표시 + 10분 안내 → 읽기 전용 이메일 → 사용자 이름 → 동의 → '가입하기'. 인증 대기: 메일 아이콘 → '메일함을 확인해 주세요' → 두 문장 → 전폭 '인증 메일 다시 보내기' → Secondary '이메일 주소 바꾸기' → 위 헤어라인 줄 '다른 기기에서 인증했다면 | 확인하기'. 나머지 화면은 제목 → 안내 → 전폭 단추 하나(필요하면 보조 단추) 구성.
FORM: 카드 없는 가운데 한 열 양식(`AuthCard`) + 로고만 둔 인증 머리. seed: none (pinned) — 사용자(2026-12-11): “우리 프론트는 이 합본으로 전체 수정을 하도록 하자”(합본 = 커버 색 머리 + 무채색 본문, `docs/plan/30-fe-redesign-cover-head.md` 2.1·3장). 인증 화면은 커버가 없어 흰 머리 쪽이고, 2026-12-14 결정(인증 머리·하단 탭 숨김과 '~신가요?' 말투는 사용자 요청을 흐름 전체로 넓힌 것)으로 카드·큰 로고 제거(참고: shadcn login-02), 회색 면 입력칸, 인증 머리와 하단 탭 숨김, '~신가요?' 말투가 정해졌다(14장 742~748행).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
