# sibling-overlap-fails-on-initializing-worktree: 만드는 중인 임시 워크트리가 있을 때 `tools/sibling_overlap.py`가 `git diff (종료 129): Not a git repository`로 끝났다

**상태:** 열림
**어디로:** `tools/sibling_overlap.py`: 아직 만들어지는 중인 워크트리(`git worktree list --porcelain`의 `locked initializing`)는 건너뛰고 건너뛴 것을 출력에 적는다. 고치기 전에 그 상태를 만들어 같은 실패가 나는지 먼저 본다
**승인:** 자체 승인 2026-12-30, 1회차(고침), 일지 2026-12-29-1919-adr-history-reread-body.md. ADR 불필요

그때 목록에 `canary-control-…` 임시 워크트리가 `locked initializing`으로 있었다. 그것이 원인이라는 것은 어림이다. 조금 뒤 다시 돌리니 지나갔다.
