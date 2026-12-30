# cloud-shallow-clone-misreads-release-condition: 클라우드 세션의 클론이 얕아, 결정표의 출시 조건 명령이 main에 이미 있는 커밋을 dev에만 있는 것으로 냈다

**상태:** 닫힘 (.scratch/harness/issues/next-session-unshallow.md, 2026-12-30, 결정표와 release.md가 이력 판정 전에 전체 이력을 받게 했다. PR #845)
**어디로:** 클라우드 세션의 시작 훅(`tools/hook_session_web_deps.py`가 선례다)이나 `.scratch/harness/cloud-setup.sh`: 클론이 얕으면 `git fetch --unshallow origin`을 친다. `cloud-session-clone-has-no-origin-head`와 같은 자리라 함께 묶는다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-30, 1회차(고침), 일지 2026-12-30-0128-pilot-release-spec.md. ADR 불필요

`git rev-parse --is-shallow-repository`가 `true`인 클론에서 `git log origin/main..origin/dev`가 끝 줄 커밋 `3d901a0`을 냈고, `git merge-base --is-ancestor 3d901a0 origin/main`은 1이었다. GitHub의 compare API는 그 커밋이 main에 있다고 답했고, 이력을 마저 받자 로컬의 목록이 비었다. 그대로 믿었으면 필요 없는 출시 PR을 열 차례로 읽었을 것이다.
