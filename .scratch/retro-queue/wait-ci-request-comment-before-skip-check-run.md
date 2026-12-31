# wait-ci-request-comment-before-skip-check-run: 푸시 직후 남긴 `@coderabbitai review` 코멘트가 CodeRabbit의 건너뜀 체크 런보다 4초 일찍 생기면 `tools/wait_ci.py`가 요청이 없다고 끝낸다

**상태:** 열림
**어디로:** `tools/wait_ci.py`의 요청 전 건너뜀 판정과 그 시험: 요청 코멘트와 체크 런의 시각을 견주는 자리가 몇 초 먼저 온 코멘트도 요청으로 읽게 한다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 1회차(고침), 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 3회차 2026-12-30, 일지 2026-12-30-0526-pre-approved-tools.md. 4회차 2026-12-30, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. 5회차 2026-12-31, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md(요청 코멘트 07:12:22Z, 그 헤드의 CodeRabbit 체크 런 07:12:24Z. 도구는 `리뷰가 요청되지 않았다`로 끝났고, 실제로는 한도에 걸린 것을 PR 요약 코멘트에서 읽었다). 6회차 2026-12-31, 일지 2026-12-31-1407-setup-env-and-certificates.md. 7회차 2026-12-31, 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md(요청 코멘트 10:08:02Z, 그 헤드의 CodeRabbit 체크 런 10:08:04Z).

PR 805의 머리 `c67e74aa`에서 코멘트가 23:37:51Z, 체크 런이 23:37:55Z였다(앞 세션의 지시문이 적은 값이고 이 회고에서 다시 재지 않았다. 도구의 코드도 읽지 않았다). 닫힌 `wait-ci-rate-limit-only-in-summary-comment`가 덮지 않는 길이다.
