# coderabbit-review-report-lost-after-background-cli: `coderabbit-review-hands-back-before-cli-finishes`의 3회차. `coderabbit-review`가 CLI를 백그라운드로 띄운 채 결과 전에 한 번 끝났고, 다시 깨어나 낸 보고가 본 세션에 닿지 않았다

**상태:** 열림
**어디로:** 만료된 `coderabbit-review-hands-back-before-cli-finishes`의 처방 그대로다. `.claude/agents/coderabbit-review.md` 3단계(다섯 번째에): CLI는 Bash의 `timeout`을 600000으로 주어 돌리고, 백그라운드로 넘어가면 보고하지 않고 끝 알림을 받은 뒤 트리아지해 한 번만 보고한다. 에이전트가 CLI를 끝까지 받지 못하고 멈추면 본 세션이 기다리지 않고 저장된 결과를 읽어 트리아지한다
**승인:** 자체 승인 2026-12-17, 3회차(`coderabbit-review-hands-back-before-cli-finishes`의 3회차. 그 항목은 2회차로 만료됐다), 일지 2026-12-17-1214-portal-login-spec.md. ADR 불필요. 4회차 2026-12-31, 일지 2026-12-31-1058-test-page-keeps-the-conversation-after-login.md(리뷰가 분석 중일 때 보고 없이 한 번 끝났고, 본 세션이 메시지를 보내 보고를 받았다. CLI는 다시 돌리지 않았다)

본 세션은 CLI를 다시 돌리지 않고 그 서브에이전트에 메시지를 보내 보고를 다시 받았다.
