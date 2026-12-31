# cloud-tools-read-prs-over-rest: CI 대기 도구와 체크아웃 정리 도구가 클라우드 세션에서도 PR을 읽는다

**What to build:** 클라우드 세션에서 `tools/wait_ci.py`(PR의 검사가 끝나기를 기다린다)와 `tools/tidy_checkouts.py`(병합된 워크트리와 브랜치를 지운다)가 돈다. 지금은 둘 다 시작하자마자 멈춘다. 두 도구가 PR을 읽는 `gh pr view`와 `gh pr list`는 GitHub의 GraphQL을 쓰고, 클라우드 세션은 GraphQL을 HTTP 403으로 거절하기 때문이다. 그래서 클라우드 세션은 검사를 기다리는 스크립트를 세션마다 손으로 썼고, 정리는 돌지 않았다.

두 도구가 PR을 REST(`gh api`)로 읽게 한다. REST는 PC와 클라우드에서 모두 되므로 환경에 따라 가르지 않는다. 바꾸는 것은 읽어 오는 부분이다. 어떤 PR을 통과로 볼지와 어떤 브랜치를 지울지의 판정은 그대로다. 다만 `wait_ci`에서 드문 모양 둘은 전보다 엄하게 읽힌다. 이름이 같은 상태와 체크 런의 결과가 다르면 나쁜 쪽을 들고(전에는 상태가 이겼다), GitHub Actions가 아닌 앱의 취소는 밀린 것인지 알 수 없어 실패로 센다.

- **CI 대기.** 헤드와 충돌은 PR 하나(`pulls/<N>`)에서, 검사는 그 헤드의 체크 런과 상태에서 읽는다. 체크 런에는 워크플로 이름이 없다. 새 실행에 밀려 취소된 검사를 가르려면 워크플로를 알아야 해서, 취소된 검사가 있을 때만 그 헤드의 워크플로 실행 목록을 더 읽는다.
- **체크아웃 정리.** 닫힌 PR 목록을 끝 쪽까지 읽는다. 이 목록에는 병합하지 않고 닫은 PR도 들어 있다. 그것을 병합된 것으로 읽으면 병합되지 않은 브랜치를 지우므로, 병합한 때(`merged_at`)가 있는 것만 센다.

클라우드에서 고치기 전의 모습을 손으로 봤다(2026-12-29, gh 2.89.0). `uv run python tools/wait_ci.py 817 --head <817의 헤드> --interval 1`은 세 번 실패한 뒤 종료 4였다.

고칠 곳은 두 도구와 그 시험, 변이 표 둘(`.scratch/harness/probes/wait_ci_mutations.toml`, `tidy_checkouts_mutations.toml`), `.claude/rules/tools.md`의 클라우드 항목, `tidy-checkouts` 스킬의 2다. 하네스의 다른 GraphQL 자리(`next-session`과 `pr-merge` 등 스킬에 적힌 `gh pr …` 명령, `hook_pr_head_sync`, `morning_collect`)는 이 티켓이 다루지 않는다.

**대기열:** wait-ci-graphql-403-in-cloud-session, tidy-checkouts-graphql-403-in-cloud-session

**Status:** done

## 수용 기준

- [x] 두 도구가 `gh`의 GraphQL 명령(`gh pr view`, `gh pr list`)을 부르지 않는다
- [x] 클라우드 세션에서 `wait_ci`가 실제 PR을 읽는다. 모두 통과한 PR은 종료 0, 충돌한 PR은 종료 1이다. 새 실행에 밀린 취소가 남은 커밋의 실제 응답은 그 취소를 빼고 읽는다
- [x] `wait_ci`의 판정 시험이 REST 모양의 입력으로 모두 남는다. GitHub이 충돌을 아직 셈하지 않은 PR(`mergeable`이 null)은 충돌로 읽지 않는다
- [x] 다시 돌린 잡은 마지막 회차로 판정한다. 새 회차가 도는 동안은 앞 회차가 초록이어도 통과가 아니다
- [x] 한 쪽에 다 오지 않은 검사 목록은 통과로 읽지 않고 조회 실패로 센다
- [x] 클라우드 세션에서 `tidy_checkouts judge`가 끝까지 돈다
- [x] 병합하지 않고 닫은 PR의 브랜치는 병합된 것으로 읽지 않는다
- [x] 닫힌 PR이 한 쪽을 넘어도 끝까지 읽고, 도중의 쪽 하나를 읽지 못하면 판정하지 않고 종료 3이다
- [x] 위 판정마다의 변이가 빨강이다
- [x] 두 도구의 독스트링, `.claude/rules/tools.md`의 클라우드 항목, `tidy-checkouts` 스킬의 2가 이 변경과 맞다
- [x] 검증 명령이 모두 초록이다(손으로 치는 명령 전부. 커밋 직전의 pre-commit이 갈음하는 것은 그 결과로 갈음한다)
