# tidy-checkouts-graphql-403-in-cloud-session: 클라우드 세션에서 `tools/tidy_checkouts.py judge`가 병합된 PR을 읽는 `gh pr list`의 HTTP 403(GraphQL이 막혀 있다)으로 종료 코드 3을 내, 병합 뒤의 워크트리와 로컬 브랜치 정리가 돌지 않는다

**상태:** 닫힘 (.scratch/harness/issues/cloud-tools-read-prs-over-rest.md, 2026-12-29, `tools/tidy_checkouts.py`가 닫힌 PR을 REST로 끝 쪽까지 읽어 `merged_at`이 있는 것만 병합된 머리로 센다. 스킬의 2도 같은 REST 명령이다)
**어디로:** `tools/tidy_checkouts.py`의 `gh_merged_heads`와 `.claude/skills/tidy-checkouts/SKILL.md`의 2: 병합된 PR의 브랜치 이름과 머리 커밋을 GraphQL을 쓰는 `gh pr list` 대신 REST(`gh api`로 읽는 닫힌 PR 목록)로 읽는다. 닫힌 목록에는 병합하지 않고 닫은 PR도 들어 있으니 `merged_at`이 빈 것을 거르고, 쪽을 끝까지 넘긴다. 거르지 않으면 병합되지 않은 브랜치를 병합됐다고 읽어 지운다. 고침이라 사건 하나로 반영한다. 도구의 시험(병합하지 않고 닫은 PR의 사례를 더한다)과 변이 표를 함께 고친다. PR의 검사를 기다리는 도구의 같은 일은 `wait-ci-graphql-403-in-cloud-session`이 다루고, 고치는 길이 같아 함께 고칠 수 있다
**승인:** 자체 승인 2026-12-29, 만료된 0141의 5회차, 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요

2026-12-29에 클라우드 세션에서 손으로 봤다. `gh api --paginate`로 `pulls?state=closed&per_page=100`을 읽으니 아홉 쪽이 모두 나왔고, 닫힌 PR 812개 가운데 하나가 병합하지 않고 닫은 것이었다. 브랜치 하나로 좁힐 때의 `head`는 `<주인>:<브랜치>` 꼴이다.
