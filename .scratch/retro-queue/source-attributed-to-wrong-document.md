# source-attributed-to-wrong-document: 일지와 PR 본문이 위임문의 말(`POST /backups/now`)을 "티켓은 ~로 적었다"로 옮겨, 티켓과 명세에 없는 말을 티켓의 것으로 적었다

**상태:** 열림
**어디로:** `docs/agents/issue-tracker.md`의 근거 절(자리는 반영하는 chore가 고른다)에 한 문장: "X는 ~라고 적었다"처럼 출처 문서를 가리키는 문장은 그 문서를 열어 대 본 뒤에 쓴다. 검사로 옮길 길은 없다(어느 문서의 말인지는 글만으로 가를 수 없다). 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-09, 1회차, 일지 2026-12-09-1042-admin-backup-menu-and-list-screen.md. 2회차 2026-12-24, 일지 2026-12-24-1024-query-server-in-rag-engine.md(ADR 0055의 이력이 그 저장소의 설계로 옮기는 것 아홉을 늘어놓고 ‘본문이 … 적어 둔 대로다’라고 적었는데, 본문의 그 괄호가 든 것은 셋뿐이라 셀프 리뷰 명세 축이 Minor로 잡았다. 인용은 글자 그대로였고 인용이 받치는 범위가 넓었다). ADR 불필요. 3회차 2026-12-31, 일지 2026-12-31-0133-web-tests-fail-only-when-busy.md. 4회차 2026-12-31, 일지 2026-12-31-1124-mcp-trust-design.md 5회차 2026-12-31, 일지 2026-12-31-1407-setup-env-and-certificates.md.

이 세션을 연 위임문이 '지금 백업'의 경로를 `POST /backups/now`로 적었고, 세션은 계약(`openapi.json`)을 열어 `POST /backups`임을 보고 따랐다. 그런데 일지와 PR 본문에는 "티켓은 `/backups/now`로 적었지만"이라고 써서, 티켓에 없는 말을 티켓의 것으로 옮겼다. 셀프 리뷰 두 축, CodeRabbit CLI, 봇 둘이 모두 지나갔고 이 회고의 원문 대조(`git show origin/dev:<티켓>`과 grep)에서야 잡혔다. 일지와 PR 본문은 고쳤다.
