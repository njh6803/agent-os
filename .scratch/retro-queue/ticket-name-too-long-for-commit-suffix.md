# ticket-name-too-long-for-commit-suffix: **harness 티켓 이름이 54자라 커밋 제목에 `(harness <이름>)` 꼬리를 붙일 자리가 남지 않아, 로컬 커밋의 제목은 꼬리 없이 쓰고 티켓 이름을 본문에 적었다**

**상태:** 열림
**어디로:** `tests/test_harness_ticket_names.py`: 새 티켓 이름의 길이 상한. 상한 값은 반영할 때 `tools/check_commit_msg.py`의 `MAX_SUBJECT`와 기존 이름의 길이 분포를 보고 정한다(더하는 검사라 5회차에 반영한다)
**승인:** 자체 승인 2026-12-22, 1회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md. ADR 불필요
