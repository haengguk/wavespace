<!--
dev → main 머지는 "Create a merge commit"만 쓴다. squash·rebase로 합치면 main과 dev의 커밋이 갈라진다.
머지하면 `Release`가 BE → FE 순서로 운영에 배포한다. 되돌리기 어려운 변경이나 VM에서 먼저 할 일이 있을 때만 승인을 기다린다.
-->

## 변경 요약

<!-- 이 PR로 운영에 나가는 내용을 기능 단위로 적는다. 예: 비슷한 아티스트 목록(DB·BE·FE) -->

-

## 배포 전 확인

- [ ] CI `ci-ok`가 통과했다
- [ ] 마이그레이션 경고가 있으면 실행 요약에서 내용을 확인했다 (경고가 있으면 배포할 때 승인을 따로 받음)
- [ ] 컬럼 삭제·이름 변경은 추가 → 코드 전환 → 다음 배포에서 제거 순서로 나눴고, 새 `NOT NULL` 열에는 기본값이 있다
- [ ] API 변경은 지금 운영 중인 화면에서도 동작한다 (새 화면은 BE가 반영된 뒤에 배포됨)
- [ ] 새 환경 변수가 있으면 `.env.example`, `compose.prod.yaml`, VM의 `.env.prod`, Pages 환경 변수에 반영했다
- [ ] 비밀값, DB 덤프, H2 파일이 커밋에 없다

## 머지 후

- [ ] main의 `Release` 실행에서 배포 계획 요약을 확인했고, "승인 필요"면 이유를 처리한 뒤 승인했다 (02:45~06:00 KST에는 배포하지 않음)
- [ ] 요약에 "수동 배포 필요"가 있으면 요약의 명령을 VM에서 실행했다
- [ ] `Confirm production commit`과 `Deploy and confirm frontend`가 경고 없이 끝났다
- [ ] `docs/deployment.md` 12절(배포 후 점검)을 확인했다
