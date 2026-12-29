# standalone-e2e-inline-body-missed-contract-change: **위젯 테스트 페이지의 안쪽 길 요청에 필수 칸을 더한 변경이, 단독 배포 e2e가 노드 스크립트 문자열로 적어 보내는 옛 꼴의 본문을 놓쳐, dev로 가는 PR의 CI는 초록인 채 판을 내는 PR에서야 빨개질 뻔했다**

**상태:** 열림
**어디로:** `web/packages/e2e-standalone/e2e/deployment.e2e.ts`: 안쪽 길의 요청 본문을 계약에서 뽑은 타입으로 지어 문자열에 넣어, 계약이 바뀌면 타입 검사가 빨개지게 한다. 더하는 것이라 5회차나 손상 한 번에 반영한다
**승인:** 자체 승인 2026-12-26, 1회차, 일지 2026-12-25-2137-close-sites-without-login-server.md. ADR 불필요

`e2e-standalone` 잡은 dev로 가는 PR에서도 통과로 보이지만(PR 787에서 4초) 시험 단계는 main으로 가는 PR과 main 푸시에서만 돈다(`ci.yml` 머리 주석). `CLAUDE.md` web 줄이 든 로컬 실행 계기에도 안쪽 길의 요청 꼴은 없다. PR 직전 `coderabbit-review` 서브에이전트가 코드를 읽어 잡았고 손상은 없다. CI가 돌리지 않아 시험이 낡은 다른 사건은 [standalone-llm-screen-check-never-run](standalone-llm-screen-check-never-run.md)이다.
