# llm-local-on-connected-computer: 사용자의 PC에 붙은 클라우드 세션은 백그라운드 명령이 없고 명령이 10분에 끊겨, `merge.md`의 `run_in_background`로는 `llm_local`을 돌리지 못한다

**상태:** 열림
**어디로:** 더함: `.claude/skills/next-session/merge.md`의 "병합 전" 3에 붙은 PC에서 돌리는 길(PC에 `pwsh` 창을 새로 띄워 돌리고 로그 파일을 읽는다)을 적는다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-1149-worker-closes-connections-cleanly-on-stop.md. ADR 불필요

같은 때에 본 것: 걸어 둔 `send_later` 알림이 있으면 PC 연결이 거부된다. 알림을 지운 뒤에 연결됐다.
