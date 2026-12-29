# wait-ci-graphql-403-in-cloud-session: 클라우드 세션에서 `tools/wait_ci.py`가 PR을 읽는 `gh` 명령의 HTTP 403(GraphQL이 막혀 있다)으로 종료 코드 4를 내, PR의 검사를 기다리는 스크립트를 세션마다 손으로 쓴다

**상태:** 닫힘 (.scratch/harness/issues/cloud-tools-read-prs-over-rest.md, 2026-12-29, `tools/wait_ci.py`가 PR과 헤드 커밋의 상태·체크 런·워크플로 실행을 REST로 읽는다)
**어디로:** `tools/wait_ci.py`: PR의 헤드와 병합 가능 여부와 검사 결과를 GraphQL을 쓰는 명령 대신 REST로 읽는다(지금은 `gh pr view --json`을 부른다. REST는 `gh api`로 읽는 그 PR과 헤드 커밋의 check-runs와 status다). 도구를 고치는 고침이라 사건 하나로 반영한다. 그 시험과 변이 표를 함께 고친다. 만료된 대기열 0141이 남긴 몫(하네스의 다른 GraphQL 사용처)은 이 항목이 다루지 않는다. 그 가운데 체크아웃 정리 도구의 몫은 `tidy-checkouts-graphql-403-in-cloud-session`이다
**승인:** 자체 승인 2026-12-24, 만료된 0141의 2회차(그 항목이 1회차였다), 일지 2026-12-24-1242-deploy-package-design.md. 3회차 2026-12-28, 일지 2026-12-28-0310-deploy-package-spec.md. 4회차 2026-12-29, 일지 2026-12-29-1237-upload-sends-token-copies.md(PR의 검사를 PR 활동 구독과 REST로 기다렸다). ADR 불필요 5회차 2026-12-29, 일지 2026-12-29-1613-login-names-in-events-and-tokens.md(PR 818의 대기를 띄우자 종료 4로 끝났다).
