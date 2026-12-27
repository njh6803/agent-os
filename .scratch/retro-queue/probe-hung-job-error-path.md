# probe-hung-job-error-path: 0282의 2회차. 새 프로브 `sidebar_row_menu.ps1`이 시간을 넘겨 남긴 스레드 잡이 있을 때 오류가 나는 길을 두지 않아, 그 잡이 끝날 때까지 프로세스가 끝나지 않을 수 있었다

**상태:** 열림
**어디로:** `.claude/rules/probes.md`: 스레드 잡으로 시간을 끊는 pwsh 프로브는 하네스 규칙의 스레드 잡 항목(`.claude/rules/tools.md`)을 따른다는 한 줄. 그 규칙의 `paths`에 프로브 폴더가 없어 프로브만 열면 실리지 않는다. 더하는 것이라 5회차에 반영한다
**승인:** 자체 승인 2026-12-24, 2회차(0282의 2회차. 0282는 1회차로 닫혔다), 일지 2026-12-24-1430-open-session-finds-renamed-sidebar-rows.md. ADR 불필요

정상으로 끝나는 길에는 `[Environment]::Exit`가 있었고 오류를 던지는 길에만 없었다. 셀프 리뷰 두 축과 PR 직전 CodeRabbit CLI를 지나 PR의 CodeRabbit이 잡았고, 같은 PR에서 고쳤다.
