# tidy-session-list-times-out-in-cloud: 클라우드 세션에서 `tidy-checkouts`가 시키는 `list_sessions`를 데스크톱 앱의 도구로 불렀더니 답이 없어 60초 뒤 시간 초과로 끝났다

**상태:** 열림
**어디로:** `.claude/skills/tidy-checkouts/SKILL.md` 3의 1: 클라우드 세션에서는 어느 도구로 세션 목록을 받는지, 또는 받지 않고 판정하는지 한 줄. 더하는 문장이라 5회차 전에는 회차만 센다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md. ADR 불필요

부른 것은 `mcp__ccd_session_mgmt__list_sessions`다. 데스크톱 앱에서 이 세션을 연 사람이 없어 답이 없었던 것으로 본다(어림). `--running`과 `--idle` 없이 판정했다. 이 컨테이너에서 도는 세션은 하나뿐이라 잃은 것은 기다린 시간이다. 클라우드의 `list_sessions`에 `isRunning`이 없는 것은 `next-session` 스킬의 순서 2가 이미 적는다.
