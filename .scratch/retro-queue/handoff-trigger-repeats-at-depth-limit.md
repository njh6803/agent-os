# handoff-trigger-repeats-at-depth-limit: 새 세션을 열 깊이가 없는 클라우드 세션에도 `hook_handoff`가 단계 경계마다 인계 계기를 넣는다

**상태:** 열림
**어디로:** `tools/hook_handoff.py`나 `.claude/skills/next-session/handoff.md`의 "인계하지 않는 때": 넘기지 못한다고 가른 세션은 일지에 한 줄을 남기고 훅이 그 줄을 읽어 조용해지게 한다(닫힌 0518과 같은 길)
**승인:** 자체 승인 2026-12-30, 1회차(고침), 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-30-2338-live-model-check-and-deploy-guide.md. 3회차 2026-12-30, 일지 2026-12-30-2332-constitution-lists-llm-portal-login-case.md. 4회차 2026-12-30, 일지 2026-12-30-0915-answer-streaming-design.md(까닭은 깊이가 아니다. `커밋 뒤`에서 넘겨받은 세션에 커밋마다 같은 `커밋 뒤` 계기가 왔고, 그때마다 `handoff.md` 1의 셋째로 갈라 넘기지 않았다). 5회차 2026-12-31, 일지 2026-12-31-0835-cloud-session-sets-origin-head.md(`depth` 8, `limit` 8인 세션에 `커밋 뒤`와 `PR 연 뒤` 계기가 커밋마다 왔다). 6회차 2026-12-31, 일지 2026-12-31-0925-conversation-survives-login-in-the-widget.md(`depth` 7, `limit` 8인 세션에 `커밋 뒤`와 `PR 연 뒤` 계기가 커밋마다 왔다). 7회차 2026-12-31, 일지 2026-12-31-0130-build-reference-bundle.md. 8회차 2026-12-31, 일지 2026-12-31-0143-start-both-bundles-joined.md. 9회차 2026-12-31, 일지 2026-12-31-0510-stop-and-status.md. 10회차 2026-12-31, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md(`depth` 7, `limit` 8인 세션의 `커밋 뒤`에 계기가 왔고 `handoff.md` 1의 클라우드 조건으로 넘기지 않았다).

`get_session`의 `lineage`가 `depth` 8, `limit` 8이라 넘길 수 없는 세션에서 커밋과 PR 여는 자리마다 계기가 거듭 왔다.
