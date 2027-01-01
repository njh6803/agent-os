# wait-ci-limit-block-without-commit-range: CodeRabbit이 첫 리뷰를 한도로 못 할 때의 요약 코멘트에는 커밋 범위가 없어, `tools/wait_ci.py`가 한도 표지가 없다고 보고 종료 4로 끝난다

**상태:** 열림
**어디로:** `tools/wait_ci.py`의 `coderabbit_request`와 그 시험: 한도 구간에 커밋 범위가 하나도 없으면 체크박스 모양처럼 요청 뒤에 고친 때로 묶어 한도로 읽는다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2027-01-01, wait-ci-rate-limit-only-in-summary-comment의 22회차(고침), 일지 2026-12-31-2351-queue-approval-line-per-round.md. ADR 불필요

njh6803/agent-os#905의 첫 요청(2026-12-31T23:56:11Z) 뒤 요약 코멘트가 23:56:17Z에 고쳐졌고, `rate limited by coderabbit.ai` 구간에는 "Review limit reached"와 "Next included review available in 33 minutes."만 있고 `between <base> and <head>`가 없었다(`gh api`로 손으로 봤다). 도구는 그 구간이 이 헤드를 적었을 때만 한도로 읽는다(코드를 읽었다).
