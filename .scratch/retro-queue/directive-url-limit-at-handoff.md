# directive-url-limit-at-handoff: 인계 지시문의 첫 판이 딥링크 상한(URL 8000자)을 넘어 `open_session.ps1`이 열기 전에 거절했고, 남은 일을 일지의 절로 옮겨 다시 열었다

**상태:** 열림
**어디로:** `.claude/skills/next-session/directive.md` 3(본문)이나 `handoff.md`의 "이어받을 상태" 항목에 상한과 줄이는 길(세부는 일지의 절로 옮기고 지시문은 그 절을 가리킨다)을 한 줄(5회차에). 상한의 원천은 `tools/open_session.ps1`의 `$maxUrl`이다
**승인:** 자체 승인 2026-12-25, `directive-length-bound-at-writing`의 3회차(그 항목은 만료), 일지 2026-12-25-0158-skip-repeated-full-tests.md. ADR 불필요
