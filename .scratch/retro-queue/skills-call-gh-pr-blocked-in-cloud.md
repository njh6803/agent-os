# skills-call-gh-pr-blocked-in-cloud: 스킬이 시키는 `gh pr …` 명령이 클라우드 세션에서 막혀, PR을 읽고 열고 병합하는 단계마다 세션이 `gh api` 명령을 새로 짓는다

**상태:** 열림
**어디로:** `.claude/skills/pr-merge/SKILL.md`, `.claude/skills/pr-feedback/SKILL.md`, `.claude/skills/next-session/merge.md`, `.claude/skills/next-session/release.md`, `.claude/skills/next-session/SKILL.md`, `.claude/skills/next-session/handoff.md`, `.claude/skills/sync-design-system/SKILL.md`: 클라우드에서 칠 REST 명령을 함께 적거나 두 곳에서 모두 되는 REST로 바꾼다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 0141의 2회차(고침), 일지 2026-12-29-1916-cloud-opens-next-session.md. ADR 불필요 3회차 2026-12-29, 일지 2026-12-29-1820-out-of-scope-and-calc-sets-in-the-bundle.md. 4회차 2026-12-29, 일지 2026-12-29-1849-login-completes-and-shows-the-name.md. 5회차 2026-12-29, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 6회차 2026-12-29, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 7회차 2026-12-30, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 8회차 2026-12-30, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 9회차 2026-12-30, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 10회차 2026-12-30, 일지 2026-12-30-0128-pilot-release-spec.md(PR #843을 `gh api`로 열고 코멘트와 검사를 `gh api`로 읽었다).

0141이 사용처 전부의 클라우드 길을 남긴 채 만료됐다. `tools/wait_ci.py`와 `tools/tidy_checkouts.py`는 `.scratch/harness/issues/cloud-tools-read-prs-over-rest.md`가 REST로 바꿨다. PR #819는 `gh api`로 열고 병합했다.
