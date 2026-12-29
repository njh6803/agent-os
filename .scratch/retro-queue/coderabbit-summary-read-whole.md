# coderabbit-summary-read-whole: CodeRabbit이 지적 없이 끝났는지 확인하려고 요약 코멘트를 통째로 읽어 약 14.6K자가 컨텍스트에 실렸다

**상태:** 열림
**어디로:** `tools/wait_ci.py`: CodeRabbit이 끝났을 때 요약 코멘트의 `Reviewing files … between` 범위와 `No actionable comments` 줄을 통과 줄에 함께 낸다. 그러면 `next-session` `merge.md` 2대로 범위를 볼 때 본문을 읽지 않는다. 새 출력이라 문턱은 다섯 번째 반복이고 그 전에는 회차를 센다
**승인:** 자체 승인 2026-12-25, 4회차(만료한 `coderabbit-inline-size`의 4회차. 그 항목은 인라인 코멘트였고 이번은 요약 코멘트다), 일지 2026-12-25-1502-test-page-server-reads-login-servers.md. ADR 불필요 자체 승인 2026-12-26, 5회차, 일지 2026-12-26-1714-login-server-e2e-and-deploy-guide.md. 자체 승인 2026-12-27, 6회차(이번은 리뷰 본문까지 통째 읽어 약 12K자였다), 일지 2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md. 자체 승인 2026-12-28, 7회차, 일지 2026-12-27-2118-login-cookies-and-token-answers.md. 자체 승인 2026-12-29, 8회차, 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. 자체 승인 2026-12-29, 9회차(`gh pr view --json comments`로 건너뜀 요약까지 약 10K자를 읽었다), 일지 2026-12-28-1532-tool-and-phrase-checks-and-rounds.md.

(PR 783에서 `gh api repos/{owner}/{repo}/issues/comments/<id> --jq .body`로 요약 코멘트를 읽은 한 번이 약 14,581자였다(큰 결과 알림이 적은 수다). 판단에 쓴 것은 "No actionable comments were generated in the recent review."와 리뷰한 범위 두 줄이었다. `wait_ci`의 통과 줄은 `CodeRabbit: Finished`만 냈다. 요약 코멘트를 읽는 다른 처방은 `wait-ci-rate-limit-only-in-summary-comment`이고 그것은 한도 문구를 가르는 일이다.)
