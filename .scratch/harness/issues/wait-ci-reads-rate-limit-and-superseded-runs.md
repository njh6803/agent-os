# wait-ci-reads-rate-limit-and-superseded-runs: `wait_ci`가 CodeRabbit 한도와 밀려 취소된 검사를 바로 읽는다

**What to build:** `tools/wait_ci.py`가 잘못 읽는 두 가지를 고친다.

하나. CodeRabbit이 한도로 리뷰를 못 하면 체크 런 제목은 요청 전과 같은 `Review skipped: manual review required …`로 남고, 한도라는 사실은 PR의 CodeRabbit 요약 코멘트에만 적힌다. 그래서 요청한 뒤에도 `끝: CodeRabbit 리뷰가 요청되지 않았다`(종료 4)로 끝나고, 안내대로 다시 요청해도 같은 끝이 난다. 그 끝을 내기 직전에 PR 코멘트를 읽어, 이 헤드의 리뷰를 요청했고 가장 늦은 요청 뒤에 고친 요약 코멘트가 이 헤드를 한도로 적었으면 통과로 끝내고 리뷰가 없었다고 적는다.

둘. 같은 헤드에서 새 실행에 밀려 취소된 검사를 실패로 세어, 새 실행이 성공했는데도 `끝: 실패 title`(종료 1)로 끝난다. 같은 워크플로의 같은 이름이 더 늦게 다시 시작했으면 앞의 취소된 실행은 세지 않는다.

손으로 본 모양이다(`gh api repos/{owner}/{repo}/issues/<N>/comments`, 2026-12-27). 한도로 걸린 PR #742·#744·#755·#762·#764·#771·#780·#787의 요약 코멘트는 모두 `<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->`부터 `end of …`까지의 구간을 가졌고, 그 구간의 `between <base> and <head>` 끝 커밋이 PR 헤드와 같았다. 같은 여덟 PR에서 요청 코멘트는 그 헤드의 건너뜀 체크 런이 시작한 때와 같거나 늦었다(`check-runs`의 `started_at`과 견줬다. 같은 초부터 약 21분까지). 한도 구간은 요청 뒤 7~34초에 쓰였고, 다시 요청해도 CodeRabbit이 코멘트를 고치기 전까지 앞 구간이 남았다(`gh api graphql`의 요약 코멘트 `userContentEdits`, #739·#766을 더한 열 PR). PR #789의 제목 검사 둘은 워크플로 `pr-title`, 이름 `title`로 롤업에 함께 남았다(`gh pr view 789 --json statusCheckRollup`).

고른 것 둘.

- 한도 표지는 헤드와 묶는다. 요약 코멘트는 한 개를 계속 고쳐 써서, 문구만 보면 옛 헤드의 한도가 남은 것을 지금의 한도로 읽어 리뷰 없이 통과할 수 있다.
- 세지 않는 것은 취소된 실행만이다. 대기열의 "어디로"는 "가장 나중에 시작한 실행만 판정한다"였으나, 출시 PR(머리 dev)은 같은 헤드에 `ci`의 push 실행과 pull_request 실행이 같은 이름으로 함께 남아, 그 규칙은 한쪽의 진짜 실패를 가린다.

고칠 곳은 `tools/wait_ci.py`, `tests/tools/test_wait_ci.py`, `.scratch/harness/probes/wait_ci_mutations.toml`이다. `next-session`의 `merge.md` 2 대기 문장은 통과 줄의 문구(`Review rate limited`)가 그대로라 고치지 않는다.

**대기열:** wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check

**Status:** done

## 수용 기준

- [x] 요청 유예가 지난 건너뜀에서, 이 헤드의 요청 코멘트가 있고 가장 늦은 요청 뒤에 고친 요약 코멘트의 한도 구간이 이 헤드를 적었으면 종료 0이고 끝 줄에 `CodeRabbit: Review rate limited`가 붙는다
- [x] 요청 코멘트가 없거나 건너뜀 체크 런보다 이르면 전과 같은 끝 줄과 종료 4다(출시 PR의 기다림이 이 끝에 기댄다)
- [x] 한도 구간이 다른 헤드를 적었거나, 요약 코멘트가 가장 늦은 요청보다 앞에 고쳐졌으면 통과하지 않는다. 요청은 있었으면 끝 줄이 요약 코멘트를 읽으라고 한다
- [x] 체크박스 글자(`Review rate limited`)만 있는 모양도, 요청 뒤에 고쳐진 코멘트면 한도로 읽는다
- [x] 코멘트를 읽는 gh 호출은 시간 제한을 지키고, 연달아 실패하면 통과하지 않고 그 이유를 적는다
- [x] 코멘트는 모든 쪽을 읽고, 가장 늦은 요청과 같은 초에 고친 요약 코멘트는 그 요청의 답으로 읽지 않는다
- [x] 같은 워크플로의 같은 이름이 더 늦게 시작했으면 앞의 `CANCELLED`는 세지 않는다. 취소가 아닌 실패, 다른 워크플로의 취소, 뒤에 다시 시작한 실행이 없는 취소는 전처럼 실패다
- [x] 위 판정마다의 변이가 빨강이다(`wait_ci_mutations.toml`)
- [x] 독스트링의 CodeRabbit 상태 문단, 판정, 못 보는 것이 이 변경과 맞다
- [x] 검증 명령이 모두 초록이다(손으로 치는 명령 전부. 커밋 직전의 pre-commit이 갈음하는 것은 그 결과로 갈음한다)
