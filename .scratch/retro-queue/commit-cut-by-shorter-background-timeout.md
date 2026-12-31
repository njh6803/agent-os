# commit-cut-by-shorter-background-timeout: 커밋의 pre-commit이 60분에도 끝나지 않았고, 러너의 검사 제한(4200초)보다 짧게 준 백그라운드 `timeout`(3600초)에 끊겨 러너가 까닭을 남기지 못했다

**상태:** 열림
**어디로:** `tools/`와 `.claude/settings.json`: 커밋을 백그라운드로 띄우는 Bash의 `timeout`이 러너의 검사 제한보다 짧으면 알리는 계기 훅을 더한다. 더하는 것이라 5회차 전에는 회차만 센다
**승인:** 자체 승인 2026-12-30, 2회차(478의), 일지 2026-12-29-2141-web-edit-readme-page-save.md. 3회차 2026-12-30, 일지 2026-12-30-0702-cannot-answer-notice.md. ADR 불필요 4회차 2026-12-31, 일지 2026-12-31-0515-start-evaluation-dialog.md.

어느 검사가 멈췄는지, 멈춘 것인지 느렸던 것인지는 확인하지 못했다. 478(pyright 하나가 멈춘 일)의 다시 일어남으로 본 것은 어림이다.
