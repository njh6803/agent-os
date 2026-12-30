# python-write-text-bad-newline-empties-file: 따옴표를 붙인 heredoc의 파이썬이 `write_text(..., newline="\\n")`을 주면 `ValueError`로 끝나며 대상 파일을 비운다

**상태:** 열림
**어디로:** `tools/` 아래 PreToolUse(Bash) 훅: 따옴표를 붙인 heredoc(`<<'EOF'`) 안에 `newline="\\n"`이 있으면 막는다. 더하는 것이라 5회차 전에는 회차만 센다
**승인:** 자체 승인 2026-12-30, 2회차, 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md. ADR 불필요

첫 회차는 미추적 변이 표가 빈 일이고(`.claude/rules/probes.md`의 사례, 일지 2026-10-23-18), 이번에는 커밋 전 편집이 있던 추적 파일 `web/apps/portal/e2e/stack.ts`가 비었다. `git checkout`으로 되돌리고 다시 고쳤다. 잃은 것이 곧바로 다시 친 몇 줄이라 손상으로 보지 않았다.
