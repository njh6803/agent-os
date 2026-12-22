# coderabbit-auth-error-report-carries-account: `coderabbit-review` 정의 3단계가 인증 오류에 `coderabbit auth status` 출력을 보고하라고 해 보고에 계정 줄(메일 주소)이 실렸고, 정의의 끝 줄은 본 세션에 그 보고를 받은 턴에 일지로 옮기라고 한다

**상태:** 만료 2026-12-21 (ADR 0036)
**어디로:** `.claude/agents/coderabbit-review.md` 1단계와 3단계의 인증 오류 줄: `auth status`에서 보고에 옮길 줄을 판정에 쓰는 줄(`Seat:`, `Review access`, 오류 글)로 좁히고 계정과 메일 주소의 줄은 옮기지 않게 한다. 고침이라 같은 대상 파일의 열린 `coderabbit-review-cli-not-run-no-reason`(7회차)이 chore로 열릴 때 함께 묶는다
**승인:** 자체 승인 2026-12-05, 1회차(고침), 일지 2026-12-05-0103-ops-backup-upgrade-tickets.md. ADR 불필요

일지는 공개 저장소에 커밋된다. 이 세션은 보고의 계정 줄을 일지에 옮기지 않았고, 저장소의 일지와 `.scratch`에서 `@gmail.com`을 찾은 두 자리는 도메인만 든 글이었다(그 줄을 손으로 봤다).
