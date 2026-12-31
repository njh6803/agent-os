# standalone-llm-screen-check-never-run: **단독 배포 실제 모델 시험(`calc.llm.ts`)은 CI가 돌지 않아, 그 안의 화면 확인이 위젯 요소의 속성이 바뀐 커밋(`8f0729fb`) 뒤에 낡은 채 남았다**

**상태:** 열림
**어디로:** `web/packages/e2e-standalone/e2e/deployment.e2e.ts`: `calc.llm.ts`의 화면 확인(위젯 테스트 페이지를 열어 보는 것, 모델이 필요 없다)을 `chromium` 프로젝트로 옮겨 main으로 가는 PR의 CI가 돌게 한다. 더하는 것이라 5회차나 손상 한 번에 반영한다
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-28-2323-standalone-llm-widget-check.md. ADR 불필요

`llm` 프로젝트는 `AGENT_OS_STANDALONE_LLM=1`일 때만 서고 CI의 `e2e-standalone` 잡은 그 변수를 주지 않는다. 낡은 확인은 2026-12-27의 portal-login 03 세션이 이 시험을 손으로 돌려서야 드러났다(일지 2026-12-27-2246-proxy-log-drops-login-query.md). main과 dev의 검사는 빨개지지 않았다. 같은 잡이 dev PR에서 안 돌아 생긴 다른 사건은 [standalone-e2e-inline-body-missed-contract-change](standalone-e2e-inline-body-missed-contract-change.md)이고 고치는 길이 다르다.
