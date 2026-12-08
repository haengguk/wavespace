---
version: 1
slug: "frontend-src-pages-digpage-jsx"
primary_target: "frontend/src/pages/DigPage.jsx"
related_targets: ["frontend/src/components/dig"]
---

# 디깅 (`/dig`, `/dig/saved`)

Mode: Operate. 로그인한 리스너가 모르는 곡을 30초씩 듣고 판단하는 작업 화면. 기존 "밝은 음반 진열대" 세계 안의 새 화면(확장).

- 과업: 카드 한 장씩 듣고 넘기기·평가·담기, 직전 판단 되돌리기, 끝나면 요약. 두 번째 탭 `디깅한 곡`에서 담은 곡 다시 보기·빼기·나중에 듣기에도 담기.
- 근거: 카드마다 서버가 준 실제 근거 한 줄(평가한 아티스트, 친구 평가, 리스트, 차트). 아티스트 시드에서 비슷한 아티스트가 모자라면 같은 레이블·유통사, 시드를 좋아한 사람들의 평가, 같은 장르 근거가 섞임. 국내 아티스트 시드는 비슷한 아티스트가 넉넉해도 12장 중 4장 안팎을 국내 곡으로 채움. 섞였으면 준비 화면에 한 줄 안내.
- 모으는 중: 로딩으로 다룸(빈 상태 아님). 약 15초까지 다시 묻고, 준비된 대체 카드가 있으면 보조 버튼으로 기다리지 않고 시작.
- 제약: 버튼이 기본 조작이고 좌우 스와이프·방향키는 지름길(위로 스와이프 없음), 하단 플레이어 바 숨김 재생, iOS 자동재생은 클릭·놓기 처리 안에서 다음 곡 재생, 저절로 넘어가지 않음.
- 스와이프 피드백: 끄는 쪽 반대편 위 배지와 테두리(담기 코발트, 넘기기 먹색), 뒤 카드가 끈 만큼 앞자리로 다가옴, 놓은 자리에서 그대로 퇴장.
- 미결정: 직접 고르기(B3).

## Direction contract

THESIS: 한 번에 한 곡만 보여 주고, 듣는 30초 동안 판단 세 가지만 손 닿는 곳에 둔다. 곡을 격자·목록으로 늘어놓는 탐색 화면을 거부한다.

OWN-WORLD: 종이 바탕 위 흰 카드 한 장과 1px 미세 경계, 커버에만 링과 얕은 그림자, 코발트는 담기 버튼·재생 막대·담기 방향 스와이프 피드백(2px 테두리와 배지)에만, 넘기기 방향 피드백은 먹색 테두리와 배지, 별 노랑은 평점에만. Pretendard, 합쇼체, 아이콘은 lucide 한 벌.

STORY: 리스너는 근거 한 줄로 이 곡이 왜 왔는지 알고, 듣고, 넘기기·평가·담기 중 하나를 누른다. 끝나면 몇 곡을 담았는지 보고 한 번 더 하거나 디깅한 곡 탭으로 간다.

FIRST VIEWPORT: 제목 `디깅`과 `디깅 | 디깅한 곡` 밑줄 탭. 진행 중에는 모드 라벨과 `3 / 12`. 가운데 400px 카드(커버 최대 min(320px, 42dvh), 곡명·아티스트, 근거 줄, 재생 버튼과 30초 막대), 뒤 카드 두 장이 살짝 비침. 카드 바로 아래 44px `[넘기기] [평가] [담기]`(담기만 Primary), 그 아래 Ghost `[되돌리기]`와 데스크톱 키보드 힌트. 모바일에서도 한 화면.

FORM: seed: none (pinned) — "카드 스택(최대 3장 렌더, 뒤 2장은 `inert` + `aria-hidden="true"`)", "`[넘기기]` (Secondary) · `[평가]` (Secondary) · `[담기]` (Primary — 화면당 강조 버튼 1개 규칙 준수)" (docs/plan/26-digging.md 5.1~5.3절).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
