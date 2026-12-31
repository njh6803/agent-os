# web-test-red-not-seen-before-impl: web 앱의 화면 시험을 구현보다 먼저 썼지만 구현 전에 돌려 빨강을 보지 않았다(원칙 II. 변이 열둘로 시험이 무는 것은 뒤에 봤다)

**상태:** 열림
**어디로:** `.claude/rules/tools.md`의 계기 훅 가름에 따른 계기 훅 후보: `web/apps/*/`나 `tools/`의 짝 시험을 쓴 뒤 그 시험을 돌리지 않고 구현 파일을 쓰면 알린다
**승인:** 자체 승인 2026-12-25, 242의 3회차(web 앱 갈래 460을 이음), 일지 2026-12-25-1455-site-picks-a-login-server.md. ADR 불필요 자체 승인 2026-12-30, 4회차, 일지 2026-12-29-1925-quote-names-probe-round.md. 5회차 2026-12-31, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md(관리 화면의 페이지 시험을 구현 뒤에 처음 돌려 빨강은 변이 13개로 뒤에 봤다).

4회차(2026-12-30)는 `tools/`의 pytest 에서 났다. 그래서 어디로의 훅 후보가 `tools/`도 본다.
