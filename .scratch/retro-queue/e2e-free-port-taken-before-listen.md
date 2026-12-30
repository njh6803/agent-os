# e2e-free-port-taken-before-listen: CI의 `e2e-widget` 잡이 시험을 시작하기 전에 `listen EADDRINUSE 127.0.0.1:34697`로 빨갰고, 실패한 잡만 다시 돌리자 통과했다

**상태:** 열림
**어디로:** `diagnosing-bugs`로 어느 프로세스가 그 포트를 쥐었는지 먼저 가른 뒤 고친다. 후보는 `web/apps/admin/e2e/stack.ts`의 `freePort`
**승인:** 자체 승인 2026-12-30, 1회차(고침), 일지 2026-12-30-0702-cannot-answer-notice.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-30-0901-logout-at-the-login-server-too.md.

`freePort`는 0번 포트로 열어 번호를 얻고 닫은 뒤에 돌려주므로, 그 번호로 다시 듣기 전에 다른 소켓이 가져갈 수 있다(코드를 읽어 본 것이다). 이번 실패가 그 때문인지는 가르지 않았다.
