# commit-message-file-older-than-head: 커밋 메시지 파일을 새로 쓰는 호출이 실패했는데 같은 묶음의 `git commit -F`가 남아 있던 앞 커밋의 파일로 돌기 시작했다

**상태:** 열림
**어디로:** `git commit -F <파일>`의 파일 수정 시각이 HEAD 커밋의 시각보다 앞이면 알리거나 막는 PreToolUse 훅(`tools/`). 더하는 것이라 다섯 번째이거나 손상이 나면 더한다
**승인:** 자체 승인 2026-12-27, 1회차, 일지 2026-12-27-1645-evaluation-source-hits.md. ADR 불필요 자체 승인 2026-12-31, 2회차, 일지 2026-12-31-1457-create-empty-evaluation-set.md(앞 세션이 메시지 파일을 새로 쓰는 Write 가 거절된 것을 보지 못하고 커밋해, 일지만 담은 커밋 `b450684c` 가 `feat:` 메시지를 달고 푸시됐다).

Write 도구는 읽지 않은 기존 파일을 덮어 쓰기를 거절한다. 한 메시지에 Write와 `git add`와 `git commit`을 나란히 보내, Write가 거절된 채 커밋이 시작됐다. 바로 멈춰 커밋은 만들어지지 않았다.
