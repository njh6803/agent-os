# 2026-12-27: wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다

티켓: `.scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md`. 브랜치: `chore/wait-ci-reads-rate-limit-and-superseded-runs`(origin/dev `d2f6cab2`에서 분기).

## 사용자 프롬프트 원문

붙여 넣은 next-session 지시문이 첫 메시지이고, 그 뒤 사용자의 말은 없다.

> 사용자: 다음 작업: .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md. wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다
> 브랜치: chore/wait-ci-reads-rate-limit-and-superseded-runs
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md
> 이어받을 상태: .claude/worktrees/13-end-to-end-browser-test-and-deploy-guide에 커밋하지 않은 두 파일이 있다(docs/journal/2026-12-26-1714-login-server-e2e-and-deploy-guide.md의 뒷부분, .scratch/retro-queue/continued-chat-test-reads-earlier-run-twice.md의 3회차). 이 브랜치의 첫 커밋에 옮겨 싣고, 일지의 "회고 때 볼 것"을 회고에 넣는다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 실행 중 세션의 시작 프롬프트와는 견주지 못했다. 병합은 그 워크트리 사본의 .claude/skills/next-session/merge.md의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

## 첫 세션이 한 것

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다.

- `tidy-checkouts`: 루트 dev를 `3d901a07`에서 `d2f6cab2`로 당겼다. 지운 워크트리와 브랜치는 없다. 남긴 것은 바뀐 파일이 있는 워크트리(02, 11, 13), 병합 PR이 없는 것, 다시 만들 수 없는 `out/` 폴더, 앱 표지 워크트리, 등록 없는 `elegant-dijkstra-aaddb9`(커밋에 없는 `grep.exe.stackdump`)다.
- 옛 워크트리 13의 커밋하지 않은 두 파일을 이 워크트리에 `cp`로 옮겼다(dev의 판에 줄을 더한 것뿐이었다). 옛 워크트리의 원본은 그대로 두었다. **두 파일은 이 브랜치의 첫 커밋에 싣는다.**
- 티켓을 썼다(`Status: in-progress`, 수용 기준 아홉은 아직 빈 칸).
- `tools/wait_ci.py`를 고치고 `tests/tools/test_wait_ci.py`에 시험을 더했다. 변이 표 `.scratch/harness/probes/wait_ci_mutations.toml`은 바뀐 원문에 맞추고 새 변이를 더해 61개다.

## 결정

- 밀린 실행은 **같은 (워크플로 이름, 작업 이름)이 더 늦게 시작한 앞의 `CANCELLED`만** 뺀다. 대기열 항목의 "가장 나중에 시작한 실행만 판정한다"보다 좁다. 출시 PR은 같은 헤드에 `ci`의 push 실행과 pull_request 실행이 함께 남아, 나중 것만 보면 진짜 실패가 가려진다.
- CodeRabbit의 요청과 한도는 요청 유예 뒤 남은 것이 CodeRabbit 하나일 때만 PR 코멘트를 REST로 읽어 가른다. 한도면 통과(종료 0), 요청했는데 시작되지 않았고 한도 표지도 없으면 종료 4다. **요청이 없을 때의 끝 문구는 그대로 두었다.** `merge.md`의 출시 PR 대기가 그 문구에 기댄다.
- `merge.md`는 고치지 않았다. 통과 줄에 `Review rate limited`가 남아 그 설명이 계속 맞는다.

## 검증(첫 세션, 2026-12-27)

- 고치기 전: 새 시험이 `fetch_comments` import 실패로 종료 2였다.
- 고친 뒤: `uv run pytest tests/tools/test_wait_ci.py -q` 통과, 두 파일의 `ruff check`·`ruff format --check`·`pyright` 통과, `lint-imports` 종료 0.
- 변이 표 전체: `uv run python tools/mutate.py .scratch/harness/probes/wait_ci_mutations.toml`에서 61개 모두 기대대로였다.
- 실제 실행: `uv run python tools/wait_ci.py 787 --head 2bd0f31f3409c7d25f9d5838ddff20fac4829811 --timeout 5`가 종료 0, `끝: 모두 통과. CodeRabbit: Review rate limited(Next included review available in 59 seconds)`.
- 손으로 본 것: `b90ed1f1`의 `title` 검사는 취소가 09:23:45Z, 성공이 09:24:01Z에 시작했다. 한도였던 PR #742·#744·#755·#762·#764·#771·#780·#787은 한도 구간의 끝 커밋이 PR 헤드와 같았고, #721은 요약 코멘트의 체크박스 모양이었다.
- 아직 하지 않은 것: 셀프 리뷰, pre-commit 전체(커밋이 돈다), PR 직전 리뷰.

## 무거운 실행은 한 번에 한 세션(중재 세션의 부탁)

다른 세션 "커밋 실패 중재 처리"(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)가 이 PC의 무거운 실행(커밋, pytest·vitest 파일 하나, `--collect-only`, 서브에이전트가 돌리는 것, 변이, DB 컨테이너 확인)을 한 번에 한 세션만 돌리도록 차례를 정해 준다. 사용자 지시가 아니라 동료 세션의 부탁이다. 돌리기 전에 그 세션에 "슬롯 요청"을 보내 신호를 받고, 끝나면 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 서브에이전트와 인계받는 세션에도 알려 달라고 했다. 훅은 건너뛰지 않는다. 정적 검사(ruff, pyright, lint-imports)와 편집, gh 조회는 차례 없이 한다. 공용 `agent-os-test-postgres` 컨테이너는 내리지 않는다. 첫 세션은 반납을 마쳐 지금 잡고 있는 차례가 없다.

## 고친 것과 번복한 것

- 첫 pytest를 차례 요청 없이 돌려 다른 저장소의 전체 커밋과 겹쳤다. 중재 세션이 알려 와 사과하고 그 뒤로는 따랐다.
- 요청 문구를 바꾸면 `merge.md`와 카나리아까지 따라와서, 통과 줄의 문구를 그대로 두는 쪽을 골랐다.

## 남은 단계

1. 티켓의 수용 기준 확인과 `Status: done`, 대기열 두 항목의 처리(`.scratch/retro-queue/README.md`의 규약을 확인한다).
2. 셀프 리뷰(`/code-review`). 서브에이전트에게 pytest와 변이를 돌리지 말라고 적는다.
3. `git branch --show-current`, `uv run python tools/sibling_overlap.py`, 슬롯 요청, 커밋(제목 72자 이하, 꼬리 `(harness wait-ci-reads-rate-limit-and-superseded-runs)`), 슬롯 반납.
4. PR 직전 리뷰, PR(base dev), 봇 회차, 병합(`merge.md` "워크트리에서 병합할 때").
5. 회고. 아래 "회고 때 볼 것"을 넣는다.

## 인계 지시문(셀프 리뷰 직전, 2026-12-27)

첫 세션의 컨텍스트가 인계 문턱을 넘어, 셀프 리뷰를 새 세션에 넘긴다.

```
다음 작업: .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md. wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다
브랜치: chore/wait-ci-reads-rate-limit-and-superseded-runs
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 커밋·pytest·변이 같은 무거운 실행은 중재 세션에 차례를 받은 뒤에 한다(일지의 그 절). 일지 docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T07:03:23Z

## 셀프 리뷰와 반영(둘째 세션, 2026-12-27)

`/code-review`(고정점 `d2f6cab2`, 파일 7개, 커밋 0, 미추적 2). 표준 축은 Major 셋과 Minor·Nit 여럿, 명세 축은 Major 하나와 Minor 다섯, Nit 하나였고 범위 넘침은 없었다.

고친 것:

- **옛 한도 구간의 거짓 통과**(명세 Major, 표준 갈래 밟기). 같은 헤드에 다시 요청해도 앞 구간이 남아 리뷰 전에 통과했다. 가장 늦은 요청 뒤에 고친 요약 코멘트에서만 읽게 했다. 근거는 요약 코멘트의 편집 이력(`gh api graphql`의 `userContentEdits`, PR #739·#742·#744·#755·#762·#764·#766·#771·#780·#787, 커밋하지 않은 스크립트로 손으로 봤다)이다. 한도 구간은 요청 뒤 7~34초에 쓰였고, #766·#739의 재요청 뒤에는 답이 오기 전까지 고쳐지지 않았다.
- 다른 헤드의 한도 구간이 있어도 체크박스 글자로 통과하던 것(두 축). 체크박스는 한도 구간이 없을 때만 읽는다.
- 변이 표의 표지 14개가 `mutate.py --staged`에 걸려 커밋이 막힐 것이었다(표준 Major). 단언에 도구의 출력을 싣고 그 출력에만 있는 문구로 바꿨다. 빠진 판정의 변이 다섯을 더하고 하나를 둘로 나눠 67개(빨강 66, 대조군 1)다.
- "요청은 1~9초 뒤"가 거짓이었다(두 축). check-runs의 `started_at`과 대 보니 0초·15초·1248초가 있었다. "건너뜀이 시작한 때와 같거나 늦다"로 고쳤다.
- `ReviewRequest`의 불리언 칸을 열거 `Asked`로 바꿨다(표준). 코멘트 읽기 실패의 끝 줄을 "요청되지 않았다"와 갈랐다. `_current`를 `_without_superseded`로, `read_comments`를 `fetch_pr_comments`로 이름을 바꿨다.
- 독스트링의 "요약 코멘트에만 적힌다", 종료 4의 사유 목록, 못 보는 것(나란히 도는 push·pull_request의 취소, 뒤의 SKIPPED, 요청 뒤 다른 까닭의 편집), `KICKOFF.md`의 바꿀 곳, 프로브 README의 변이 수, 이 일지의 대기열 인용.

남긴 것:

- 코멘트 오류를 성공 때 비우지 않는다는 Nit(명세). 코멘트를 읽어 내면 그 조회에서 대기가 끝나, 쌓인 수는 연달아 실패한 수와 같다. 근거는 `_settle`의 세 갈래가 모두 값을 내는 것이다(코드를 읽었다).

반영 뒤 검증(2026-12-27 18:46부터, 중재 세션의 차례): `uv run pytest tests/tools/test_wait_ci.py -q` 95개 통과. 변이 표 전체(66개)를 돌려 57번만 어긋났다(`-x`라 표지 둘 가운데 하나만 찍혔다). 둘로 나눈 57·58은 기대대로였다. 손으로 치는 다섯은 커밋의 pre-commit에 맡겼다.

## 커밋과 인계(둘째 세션, 2026-12-27 19:08)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 첫 메시지는 위 "인계 지시문"이고 그 뒤 사용자의 말은 없다.

- 커밋 `ec2f1e8b`. pre-commit 전체가 통과했다(18:56~19:07). 중재 세션에 차례를 반납했고 지금 잡고 있는 차례가 없다.
- 컨텍스트가 인계 문턱을 넘어 `커밋 뒤`에서 넘긴다. 푸시와 PR은 아직이다.

남은 단계: PR 직전 리뷰, 푸시와 PR(base dev), 봇 회차, 병합(`merge.md` "워크트리에서 병합할 때"), 회고. 리뷰를 반영해 커밋한 뒤 변이 표 전체(67개)를 한 번 돌린다(대기열 359). pytest·변이·커밋은 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 차례를 받는다.

```
다음 작업: .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md. wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다
브랜치: chore/wait-ci-reads-rate-limit-and-superseded-runs
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
이어받을 상태: 인계: 커밋 뒤. 커밋 ec2f1e8b까지 했고(셀프 리뷰 반영 포함) 푸시와 PR은 아직이다. PR 직전 리뷰, PR, 봇 회차, 병합, 회고가 남았다. pytest·변이·커밋은 중재 세션에 차례를 받은 뒤에 한다. 일지 docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T10:09:36Z

## PR 직전 리뷰(셋째 세션, 2026-12-27 19:12~)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 첫 메시지는 위 "커밋과 인계"의 지시문이고 그 뒤 사용자의 말은 없다.

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5를 `coderabbit review --agent --committed --base origin/dev`로 돌렸다(커밋 `ec2f1e8b`). `review_completed`, 종료 코드 0, 지적 3건(CLI 심각도는 셋 다 major)이고 `coderabbit auth status`는 `Seat : not assigned`, `Plan : Free`였다. 셋 모두 오탐으로 갈랐다(서브에이전트의 판정이고 그 근거는 코드와 `ci.yml`을 읽은 것, PR #766의 편집 이력을 다시 본 것이다).

- `wait_ci.py` 코멘트 판정 전에 헤드를 다시 확인하라: 같은 틈이 다른 통과 길에도 있고, 병합은 `--match-head-commit`이 바뀐 헤드를 거절한다.
- 시작 시각만으로 취소를 빼지 마라: 롤업의 CheckRun에 이벤트 칸이 없어 알고 고른 한계이고 독스트링과 티켓에 적혀 있다.
- 요약 코멘트의 `updated_at`만으로 이번 요청의 답이라 보지 마라: 한도 구간에 요청을 가를 값이 없고 독스트링에 이미 적은 한계다.

고친 것: 지적 밖의 Minor 하나. 못 보는 것은 코멘트 100개를 넘는 PR을 통과가 아닌 쪽이라고 적었는데, 첫 쪽에 앞 요청이 있으면 거짓이었다(옛 한도 구간으로 통과할 수 있다). 문장을 고치고 그 모양을 시험으로 고정했다. 남긴 것: 없음. 리뷰 반영이라 `/code-review` 전체는 다시 돌리지 않는다(`code-review` 6단계의 5).

검증: 중재 세션의 차례를 20:53에 받아 `uv run pytest tests/tools/test_wait_ci.py -q`를 손으로 돌렸고 96개가 통과했다. 손으로 치는 다섯은 이 커밋의 pre-commit에 맡긴다.

커밋 `671cb1a9`의 pre-commit은 모두 통과했다(parallel-checks 830초, `Skipped`는 대상 파일이 없는 카나리아 명세와 헌법 판 검사). 이어서 `uv run python tools/mutate.py .scratch/harness/probes/wait_ci_mutations.toml`을 손으로 돌려 변이 67개가 모두 기대대로였고, 21:14에 차례를 반납했다. 커밋 뒤 인계 계기가 왔지만 이 세션이 `인계: 커밋 뒤`로 열려 넘기지 않았다(`handoff.md` 1).

## PR 793과 인계(셋째 세션, 2026-12-27 21:15)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 푸시하고 base dev의 PR #793을 열었다(`gh pr create`의 출력과 `get_status`로 봤다). 컨텍스트가 인계 문턱을 넘어 `PR 연 뒤`에서 넘긴다. `@coderabbitai review` 코멘트와 봇 회차, 병합, 회고는 아직이다.

```
다음 작업: .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md. wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다
브랜치: chore/wait-ci-reads-rate-limit-and-superseded-runs
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
이어받을 상태: 인계: PR 연 뒤. PR #793(base dev)이 열려 있다. merge.md 2(봇 회차)부터 하고 첫 @coderabbitai review 코멘트도 남긴다. 일지에 커밋하지 않은 줄이 있어 뒤 커밋에 싣는다. pytest·변이·커밋은 중재 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 차례를 받은 뒤에 한다. 반영으로 wait_ci를 고치면 변이 표 전체를 다시 돌린다(대기열 359). 회고가 남았다. 일지 docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T12:15:46Z

## PR 봇 회차(넷째 세션, 2026-12-27)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 첫 메시지는 위 "PR 793과 인계"의 지시문이고 그 뒤 사용자의 말은 없다.

- `@coderabbitai review` 코멘트를 남기고 `tools/wait_ci.py 793`(이 브랜치의 새 판)을 백그라운드로 띄웠다.
- claude-review 첫 회차(`gh pr view 793 --json comments`로 읽었다): Minor 하나(`_settle`이 끝낼지 정하는 일에 더해 `Asked` 갈래를 끝 줄 문구로 바꾸니 그 `match`를 작은 함수로 빼자)와 Nit 하나(`wait`의 콜백이 더 늘면 묶음 객체로 모으자).
- CodeRabbit 첫 회차(`gh api repos/{owner}/{repo}/pulls/793/comments`와 `gh pr view 793 --json reviews`로 읽었다): Major 둘과 Minor 하나.
  - 고친 것: 코멘트를 첫 100개만 읽어 둘째 쪽의 새 요청을 놓치는 것(Major). `gh api --paginate`를 붙였다. gh 2.98.0이 쪽을 배열 하나로 합치는 것은 `per_page=1`로 손으로 봤다. `KICKOFF.md`의 바꿀 곳에 `CODERABBIT`이 빠진 것(Minor).
  - 일부만 고친 것: 요약 코멘트의 고친 시각만으로 한도 구간을 이번 요청의 답으로 본다(Major). 요청과 같은 초의 편집만 뺐다. 나머지는 보류한다. 한도 구간에 요청을 가를 값이 없고 CodeRabbit은 요청마다 답글을 달지 않는다(PR #766·#787의 코멘트 목록을 손으로 봤다). 이때의 결과는 한도 통과와 같은 CodeRabbit 리뷰 없는 병합이라 뒤의 작업으로 넘기지 않는다.
- 검증(2026-12-27 23:08부터, 중재 세션의 차례): `uv run pytest tests/tools/test_wait_ci.py -q` 98개 통과. 변이 표 전체(69개)에서 53번(CodeRabbit이 아닌 코멘트를 요약으로 읽기)이 초록으로 어긋났다. 같은 초를 빼는 조건 때문에 그 사례의 코멘트가 작성자 검사 전에 걸러진 것이어서(코드를 읽었다), 코멘트의 고친 시각을 요청 뒤로 옮기고 표 전체를 다시 돌렸다.
- 보류: claude-review의 Minor와 Nit. `_settle`과 `ask`의 `None`은 둘 다 "다음 조회까지 기다린다"는 같은 뜻이고, 콜백은 지금 둘이 더 늘지 않는다. 동작 지적이 아니다.

## 회고

`/retro`. 후보 여덟: 승인 다섯, 기각 셋, 넘김 없음. 만료할 항목은 없었다(`uv run python tools/queue_open_rows.py`의 출력).

- 승인: 티켓 PR 병합에 `merge.md`를 통째로 읽었다(큰 결과 알림이 약 23.6K자라고 적었다). 지침이 처방한 항목이 열려 있다. `merge-md-read-whole-for-ticket-merge` 24회차.
- 승인: CodeRabbit 리뷰 본문을 통째로 읽어 약 12K자가 실렸다(큰 결과 알림). `coderabbit-summary-read-whole` 6회차.
- 승인: 통과 쪽 한계를 "못 보는 것"에 적고 고치지 않아 PR 봇이 Major로 잡았다. 새 항목 `false-pass-blind-spot-recorded-instead-of-fixed` 1회차.
- 승인: PR 789에서 본문을 push 뒤에 넓혔다(옛 일지). 새 항목 `pr-body-widened-after-push`(0200의 2회차).
- 승인: 큰따옴표 `python -c` 안의 백틱이 명령으로 풀려 일지 글자가 빠졌다(옛 일지). 새 항목 `backtick-inside-double-quoted-code-runs-as-command` 1회차.
- 기각: 새 세션이 무거운 실행의 차례 약속을 몰라 pytest를 돌렸다. 차례는 동료 세션의 임시 부탁이고 저장소 규칙이 아니며, 그 겹침에서 메모리 모자람은 나지 않았다. 뒤 세션은 지시문의 "이어받을 상태"로 알았다.
- 기각: 이 세션이 `/pr-feedback`을 부르기 전에 코드를 고쳤다. 코멘트는 그 스킬의 명령대로 이미 모두 읽어 비용이 없었다.
- 기각: 맨 `python`을 쳤다. `hook_bash_python_stub`가 그 자리에서 막았다.

## 다음

harness 티켓 PR이라 `next-session` 결정표의 "프론티어" 줄이다. `.scratch/plan.md`의 프론티어는 `portal-login` 하나이고, 그 티켓 가운데 이미 도는 세션이 있는지는 지시문을 낼 때 `list_sessions`로 본다. 뒤로 넘긴 봇 지적은 없다.

## 회고 때 볼 것

- 옛 일지 `2026-12-26-1714-login-server-e2e-and-deploy-guide.md`의 "PR 789 병합과 출시 PR 790의 인계" 절: "PR 본문을 push 뒤에야 넓혔다(`merge.md` "병합 전" 1). 큰따옴표로 감싼 `python -c` 안의 백틱이 셸 명령으로 풀려 일지 글자가 빠졌고 바로 고쳤다."
- 무거운 실행의 차례 규칙이 `CLAUDE.md`와 메모리에 없어 새 세션이 모르고 pytest를 돌렸다.

## 커밋과 인계(넷째 세션, 2026-12-27 23:30)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 반영과 회고를 커밋 `4761769c`로 남겼다(pre-commit 전체 통과, `Skipped`는 canary specs와 constitution version). 푸시는 아직이다. 중재 세션에서 받은 차례는 반납해 지금 잡은 차례가 없다. 컨텍스트가 인계 문턱을 넘어 `커밋 뒤`에서 넘긴다.

PR 본문은 `C:\Users\User\AppData\Local\Temp\claude\s\051802763390\scratchpad\pr793-body.md`에 넓혀 적었고 아직 적용하지 않았다. 그 파일이 없으면 지금 본문에서 셋을 고친다: 시험 98개, 변이 69개(빨강 68과 대조군 1), 남긴 위험 하나(요청 뒤에 다른 까닭으로 고친 요약 코멘트).

```
다음 작업: .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md. wait_ci가 CodeRabbit 한도와 밀려 취소된 검사를 잘못 읽는 것을 고친다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다
브랜치: chore/wait-ci-reads-rate-limit-and-superseded-runs
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
이어받을 상태: 인계: 커밋 뒤. PR #793(base dev)이 열려 있고 커밋 4761769c는 푸시 전이다. 남은 단계는 PR 본문 갱신(푸시 전, 일지 "커밋과 인계(넷째 세션)"의 파일), 푸시, merge.md 2의 남은 일(보류 이유 PR 코멘트: claude-review의 Minor·Nit과 CodeRabbit의 updated_at Major, @coderabbitai review 코멘트, wait_ci 대기), 병합이다. 둘째 회차는 Critical·Major만 고친다. 일지의 마지막 절은 커밋하지 않았으니 푸시 전에 커밋한다. pytest·변이·커밋은 중재 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 차례를 받은 뒤에 한다. 회고는 마쳤다. 일지 docs/journal/2026-12-27-1602-wait-ci-reads-rate-limit-and-superseded-runs.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T14:31:16Z

열기는 `page=` 뒤 폴더 확인에서 멈췄다(`sent=` 없음). 새 세션 화면의 입력창 묶음에서 폴더 경로와 `환경:` 버튼을 찾지 못했다는 오류다. 지시문이 든 화면이 남아 있어 사람이 폴더·모델을 맞춰 보낸다. 같은 지시문 파일은 다시 쏘지 않는다.
같은 오류는 대기열 `open-session-env-button-not-found`(열림)에 있다.

## PR 반영과 병합(다섯째 세션, 2026-12-27 23:35~)

이 세션의 지금 제목은 `chore/wait-ci-reads-rate-limit-and-superseded-runs`다. 첫 메시지는 위 "커밋과 인계(넷째 세션)"의 지시문을 붙여 넣은 것이고, 그 앞에 다음 한 줄이 더 있었다. 그 뒤 사용자의 말은 없다.

> 사용자: 대기열 wait-ci-rate-limit-only-in-summary-comment, wait-ci-counts-superseded-cancelled-check를 티켓 .scratch/harness/issues/wait-ci-reads-rate-limit-and-superseded-runs.md로 쓰고 한다

PR #793의 본문을 마지막 커밋에 맞게 고친 뒤(`gh pr edit`) 이 일지를 커밋한다. 푸시, 보류 이유 코멘트, `@coderabbitai review`, 대기와 병합은 그 뒤에 한다.
