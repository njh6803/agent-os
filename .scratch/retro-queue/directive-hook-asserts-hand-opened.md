# directive-hook-asserts-hand-opened: 첫 줄이 지시문의 라벨 줄이면 시작 훅이 "사람이 손으로 열어 붙여 넣은 것"이라고 단정하는데, 앞 세션이 도구로 만든 클라우드 세션도 그 꼴이었다

**상태:** 열림
**어디로:** `tools/hook_prompt_directive.py` + `tests/tools/`
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-30-0751-cloud-llm-portal-check.md. ADR 불필요

`get_session`에는 `parent_session_id`가 있었고 `origin`은 `claude_code_mcp_seed`였다. 훅은 첫 줄만 보고 판정하므로 둘을 가를 수 없다. 처방은 단정을 빼고 "`open-session` 꼴이 아니다"와 일지에 적을 것만 말하는 것이다. 그 문장은 대기열 72가 넣었다.
