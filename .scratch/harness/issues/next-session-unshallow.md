# next-session-unshallow: 얕은 클론에서는 출시 판정 전에 전체 이력을 받는다

**What to build:** `next-session`의 "다음 작업 결정표"와 `release.md`가 `git merge-base --is-ancestor`와 `git log <a>..<b>`를 치기 전에, 클론이 얕으면(`git rev-parse --is-shallow-repository`가 `true`) `git fetch --unshallow origin`을 먼저 치게 한다.

**대기열:** 없음

**Status:** done

- [x] `.claude/skills/next-session/SKILL.md`의 결정표 머리가 조건을 보기 전에 얕은 클론을 확인하게 한다
- [x] `.claude/skills/next-session/release.md`가 같은 확인을 이력 판정 앞에 둔다
- [x] 얕은 클론에서 결정표의 `git log`가 낸 줄이 전체 이력을 받은 뒤에는 나오지 않는 것을 실제 실행으로 확인한다
- [x] 검증 명령이 모두 초록이다

## Comments

- 계기(2026-12-30, 클라우드 세션): 얕은 클론에서 출시 PR 줄의 `git log origin/main..origin/dev -G'^\*\*끝:\*\*' …`가 `3d901a07`(PR #789) 한 줄을 냈다. 그 커밋은 이미 main에 있었고(출시 PR #790), `git fetch --unshallow origin` 뒤 같은 명령은 아무것도 내지 않았다.
- 같은 날 이 티켓을 쓴 세션에서 main `734efb00`, dev `6db99add`로 다시 손으로 봤다. 얕을 때는 `3d901a07` 한 줄, 전체 이력을 받은 뒤에는 빈 출력이고 `git merge-base --is-ancestor 3d901a07 origin/main`은 0이었다. 전체 클론에서 `git fetch --unshallow origin`은 `fatal: --unshallow on a complete repository does not make sense`(종료 128)로 끝났다. `--is-ancestor origin/main origin/dev`는 전후 모두 0이라, 이 세션은 이 명령이 얕은 클론에서 틀리는 것을 보지 않았다. 셀프 리뷰 서브에이전트 둘은 더 얕은 스크래치 클론(깊이 1~40, 10)에서 1로 틀린 것을 손으로 봤다고 보고했고, 이 세션이 다시 보지는 않았다.
- 대기열 0141(만료)은 클라우드의 `gh` GraphQL 사용처를 다루고 얕은 클론을 사실로만 적었다. 이 고침은 그 항목의 남은 일이 아니라 따로 난 버그라 그 항목에 이어 적지 않는다.
