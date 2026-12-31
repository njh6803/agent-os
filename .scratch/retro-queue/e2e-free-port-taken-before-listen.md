# e2e-free-port-taken-before-listen: CI의 `e2e-widget` 잡이 시험을 시작하기 전에 `listen EADDRINUSE 127.0.0.1:34697`로 빨갰고, 실패한 잡만 다시 돌리자 통과했다

**상태:** 열림
**어디로:** `diagnosing-bugs`로 어느 프로세스가 그 포트를 쥐었는지 먼저 가른 뒤 고친다. 후보는 `web/apps/admin/e2e/stack.ts`의 `freePort`
**승인:** 자체 승인 2026-12-30, 1회차(고침), 일지 2026-12-30-0702-cannot-answer-notice.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. 3회차 2026-12-31, 일지 2026-12-31-1800-end-to-end-check-and-guides.md(CI의 `e2e-portal` 잡, `portal-empty`가 `EADDRINUSE`). 세 번째 자리라 사례가 아니라 종류 전체를 고친다(retro의 "여러 곳에서 나는 같은 결함")

위젯 테스트 페이지 e2e의 3회차 사건에서는 그 포트를 준비를 시작할 때 다른 여섯과 함께 골라 두고, 데이터베이스와 서버 여럿과 위젯 빌드를 거친 뒤에 들었다(코드를 읽어 본 것이다). 종류 전체를 고치는 길의 후보는 포트를 쓰기 직전에 고르기, 서버가 0번 포트로 듣고 번호를 알려 주기, `EADDRINUSE`면 다시 고르기다(재지 않았다).

`freePort`는 0번 포트로 열어 번호를 얻고 닫은 뒤에 돌려주므로, 그 번호로 다시 듣기 전에 다른 소켓이 가져갈 수 있다(코드를 읽어 본 것이다). 이번 실패가 그 때문인지는 가르지 않았다.
