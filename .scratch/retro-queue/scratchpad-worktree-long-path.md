# scratchpad-worktree-long-path: **세션 스크래치패드 안에 `git worktree add`로 대조용 체크아웃을 만들면 윈도 긴 경로 때문에 "Could not reset index"로 실패하고 반쯤 만든 폴더가 남는다**(ops-backup-upgrade 06의 `origin/dev` 대조. 스크래치패드 경로가 `C:\Users\User\AppData\Local\Temp\claude\<해시>\<세션 식별자>\scratchpad\…`로 이미 길어 저장소 안쪽 경로가 한계를 넘었다. 남은 폴더를 지운 뒤 `C:/project/agent/.claude/worktrees/` 아래 짧은 이름(`bl16`)으로 만들어 해결했다)

**상태:** 만료 2026-12-23 (ADR 0036)
**어디로:** `CLAUDE.md`(다섯 번째 반복에서 retro가 더할 때) 환경 함정 한 줄: 대조용 워크트리는 스크래치패드가 아니라 `.claude/worktrees/` 아래 짧은 이름으로 만든다. 자동 검사로 옮기려면 `git worktree add`의 대상 경로 길이를 보는 새 훅을 만드는 길이 있다(지금 등록된 훅에는 그런 검사가 없다). 호출이 드물어 이 항목의 회차가 쌓일 때 다시 본다
**승인:** 자체 승인 2026-12-08, 1회차, 일지 2026-12-08-1400-backup-list-now-and-delete-routes.md. ADR 불필요

손상은 없다(만들다 만 폴더를 지우고 다시 만들었다). 같은 일을 다룬 항목을 `queue_open_rows.py --search 긴.경로 --search 스크래치패드.*워크트리`로 찾았고 맞은 것이 없었다.
