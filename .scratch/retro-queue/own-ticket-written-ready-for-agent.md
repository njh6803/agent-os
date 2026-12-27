# own-ticket-written-ready-for-agent: 일하는 세션이 제 harness 티켓을 `in-progress`가 아니라 `ready-for-agent`로 썼고, 셀프 리뷰가 잡았다

**상태:** 열림
**어디로:** `tools/check_ticket.py`: 커밋 검사가 브랜치의 가리키는 티켓을 찾은 뒤 그 `Status:`가 `ready-for-agent`이면 `in-progress`로 고치라고 알린다(지금 상태를 보는 것은 CI의 done 판정뿐이다)
**승인:** 자체 승인 2026-12-24, 1회차, 일지 2026-12-24-2121-open-session-skips-pr-rows.md. 자체 승인 2026-12-25, 2회차, 일지 2026-12-25-1502-test-page-server-reads-login-servers.md. ADR 불필요
