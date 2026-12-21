# coderabbit-review-committed-conflicts-with-untracked: **`coderabbit-review` 정의 3단계는 `coderabbit review --agent --include-untracked`만 적는데, 변경이 이미 커밋된 PR 직전에는 브리프가 `--committed`를 주고, 두 옵션은 함께 쓸 수 없다는 오류로 첫 실행이 막혔다**

**상태:** 열림
**어디로:** 다섯 번째에 `.claude/agents/coderabbit-review.md` 3단계: 작업 트리가 깨끗하고 변경이 커밋에 있으면 `--committed --base <기준 브랜치>`를 쓰고, 미커밋·미추적 파일이 있으면 `--include-untracked`를 쓴다는 한 줄과, 둘을 함께 줄 수 없다는 사실. 실행 전에 `coderabbit review --help`로 옵션 상호 배제를 다시 읽는다. 첫 실행이 한도를 한 번 쓰고 막히는지는 재지 않았다
**승인:** 자체 승인 2026-12-22, 1회차(portal-admin 17의 PR 직전 리뷰. 서브에이전트가 `--committed`와 `--include-untracked`를 함께 쓰다 오류로 막혔고, `--include-untracked`를 빼고 다시 돌려 `review_completed`로 끝났다. 손상은 없다), 일지 2026-12-22-0519-end-to-end-browser-test.md. ADR 불필요

서브에이전트의 보고에서 옮겼다(그 오류 문구를 이 세션이 직접 보지는 않았다 **[어림]**). 티켓 16의 PR 직전 리뷰는 `--committed --base origin/dev`만 써서 같은 오류가 나지 않았다.
