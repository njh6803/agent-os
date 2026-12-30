# reminder-blocks-computer-attach: 클라우드 세션에서 `send_later` 예약이 걸려 있는 동안 사용자의 PC 연결 요청이 `routine_pinned`로 거절됐다

**상태:** 열림
**어디로:** `.claude/skills/next-session/merge.md`의 "병합 전" 3(로컬 모델 시험): PC 연결이 남은 세션은 `send_later`를 예약하지 않고 백그라운드 명령으로 기다린다. 더하는 것이라 다섯 번째 반복이나 손상이 한 번 났을 때 반영한다
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-30-0801-halted-run-records-calls-in-flight.md. ADR 불필요

그 세션은 CodeRabbit 리뷰 재요청을 `send_later`로 예약한 뒤 PC 연결을 요청했다. 거절 글이 예약이 끝나거나 지워져야 연결된다고 알려, 자기가 만든 예약을 지우고 백그라운드 `sleep`으로 바꿨다.
