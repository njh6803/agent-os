# coderabbit-review-body-loads-context: **봇 회차에서 CodeRabbit의 리뷰 본문을 `gh pr view`로 읽은 한 번이 약 11,859자였고, 그 가운데 판단에 쓴 것은 심각도, 파일:줄, 지적 한 건의 본문뿐이었다**

**상태:** 열림
**어디로:** `tools/pr_review_comments.py`: PR 번호를 받아 봇 리뷰와 인라인 코멘트마다 심각도, 파일:줄, 지적의 첫 단락들만 내고 아이콘 태그, AI 프롬프트 블록, 주석 표지, 리뷰 실행 정보는 뺀다. 새 도구라 다섯 번째 반복에서 더한다. 반영하면 `.claude/skills/pr-feedback/SKILL.md`의 명령 표와 `next-session/merge.md` 2의 반영 줄이 이 도구를 가리킨다
**승인:** 자체 승인 2026-12-25, coderabbit-inline-size의 4회차, 일지 2026-12-25-1010-register-login-server-screen.md. ADR 불필요 자체 승인 2026-12-29, 5회차, 일지 2026-12-29-1616-signal-wakes-sleeping-loop.md.
