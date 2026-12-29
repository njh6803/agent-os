# tidy-checkouts-graphql-403-in-cloud-session: 클라우드 세션에서 `tools/tidy_checkouts.py judge`가 병합된 PR을 읽는 `gh pr list`의 HTTP 403(GraphQL이 막혀 있다)으로 종료 코드 3을 내, 병합 뒤의 워크트리와 로컬 브랜치 정리가 돌지 않는다

**상태:** 열림
**어디로:** `tools/tidy_checkouts.py`의 `gh_merged_heads`와 `.claude/skills/tidy-checkouts/SKILL.md`의 2: 병합된 PR의 브랜치 이름과 머리 커밋을 GraphQL을 쓰는 `gh pr list` 대신 REST(`gh api`로 읽는 닫힌 PR 목록)로 읽는다. 고침이라 사건 하나로 반영한다. 도구의 시험과 변이 표를 함께 고친다. PR의 검사를 기다리는 도구의 같은 일은 `wait-ci-graphql-403-in-cloud-session`이 다루고, 고치는 길이 같아 함께 고칠 수 있다
**승인:** 자체 승인 2026-12-29, 만료된 0141의 4회차, 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요
