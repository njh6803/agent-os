# mutate-wrapped-in-outer-timeout: 변이 실행을 셸의 `timeout`으로 감싸 도구가 도중에 죽어, 변이한 줄(`if False:`)이 훅 파일에 남았다

**상태:** 열림
**어디로:** Bash의 PreToolUse 계기 훅: 한 조각에서 `timeout <수>`가 `tools/mutate.py`를 감싸면(`--check`는 뺀다) 백그라운드로 띄우라고 알린다. 다섯 번째이거나 손상이 나면 짓는다
**승인:** 자체 승인 2026-12-23, 1회차, 일지 2026-12-23-1503-handoff-silent-after-failed-note.md. ADR 불필요

`tools/mutate.py` 독스트링이 바깥에서 이 도구를 죽이면(셸의 `timeout` 명령) 되돌림이 돌지 않을 수 있다고 이미 적고 있다. 곧바로 원래 줄로 되돌려 잃은 것은 없다.
