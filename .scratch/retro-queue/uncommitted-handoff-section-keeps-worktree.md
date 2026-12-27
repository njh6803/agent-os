# uncommitted-handoff-section-keeps-worktree: **인계 절을 일지에 커밋하지 않은 채 병합해, 병합된 워크트리 여덟 개가 "바뀐 파일이 있다"로 남아 `tidy-checkouts`가 지우지 못했다**

**상태:** 열림
**어디로:** `.claude/skills/next-session/handoff.md` 2(넘겨받은 세션이 그 절을 싣거나 버리는 때)와 `.claude/skills/next-session/merge.md` 5(병합 직전에 워크트리가 깨끗한지 보는 것) 가운데 반영할 때 고른다. 원인이 둘이라 한쪽만으로 닫히는지 먼저 본다
**승인:** 자체 승인 2026-12-24, 8회차(인계한 PR마다 한 번), 일지 2026-12-24-1921-storybook-module-fetch-queue.md. ADR 불필요

`handoff.md` 2는 새 세션이 같은 일지를 이어 쓰고 커밋한다고 이미 적는다. 여덟 번 모두 그 커밋이 없었고, 인계 절이 스스로 적은 말은 셋으로 갈린다.

| 인계 절이 적은 말 | 수 | 워크트리 |
|---|---|---|
| 병합에 싣지 않아도 된다 | 넷 | `06-round-drive-record`, `approval-rules-spec`, `approval-rules-tickets`, `03-widget-admin-ui-app-and-operator-relay` |
| 새 세션이 커밋에 함께 싣는다. 그런데 빠졌다 | 둘 | `03-default-model-plugin-and-explicit-flag`, `05-site-save-routes-and-change-log` |
| 실을지 말하지 않았다 | 둘 | `rename-portal-to-widget-preview`, `widget-test-page-term-leftovers` |

첫 줄의 넷 가운데 셋이 든 까닭은 일지만 실은 푸시를 피하는 것이다(둘은 그 푸시로 리뷰 봇이 한 번 더 돈다고 적었다). 거기에만 적힌 사실은 dev에 닿지 않는다. 대기열 storybook-module-fetch-fails-precommit의 4회차는 첫 줄에서, 3회차는 둘째 줄에서 그렇게 빠졌다.
