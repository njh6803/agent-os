# wait-ci-counts-superseded-cancelled-check: `tools/wait_ci.py`가 새 실행에 밀려 취소된 검사를 실패로 세어, 같은 이름의 새 실행이 성공했는데도 "끝: 실패 title"(종료 1)로 끝났다

**상태:** 닫힘 (.scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md, 2026-12-27, 같은 워크플로의 같은 이름이 더 늦게 시작했으면 앞의 취소된 실행은 세지 않는다. "가장 나중 실행만"보다 좁게 반영했고 까닭은 그 티켓에 있다)
**어디로:** `tools/wait_ci.py`: 같은 이름의 검사가 여럿이면 가장 나중에 시작한 실행만 판정한다
**승인:** 자체 승인 2026-12-26, 1회차, 일지 2026-12-26-1714-login-server-e2e-and-deploy-guide.md. ADR 불필요

(PR 789에서 `gh pr edit --body-file`로 본문을 고친 뒤 `pr-title.yml`의 실행 둘이 13초 사이에 섰고, `gh run list --workflow pr-title.yml`은 앞의 것이 `cancelled`, 뒤의 것이 `success`라고 냈다. 둘째 실행을 일으킨 편집이 누구의 것인지는 보지 않았다.)
