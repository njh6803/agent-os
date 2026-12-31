# false-pass-blind-spot-recorded-instead-of-fixed: 리뷰 없이 통과하는 쪽의 한계를 한 인자로 고칠 수 있었는데 `wait_ci`의 "못 보는 것"에 적고 시험으로 고정해, PR 봇 리뷰가 Major로 다시 잡았다

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때): 게이트나 대기 도구의 "못 보는 것"에 통과 쪽 한계를 적기 전에, 싸게 고칠 길이 있는지 먼저 본다.
**승인:** 자체 승인 2026-12-27, 1회차, 일지 2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md. ADR 불필요

(코멘트를 첫 100개만 읽는 한계였고, 고침은 `gh api --paginate` 한 인자였다.)
