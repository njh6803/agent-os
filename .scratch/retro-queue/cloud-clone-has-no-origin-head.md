# cloud-clone-has-no-origin-head: 클라우드 세션의 클론에 `origin/HEAD`가 없어 `/security-review`를 부르기 전에 손으로 만들어야 했다. `operations.md`는 클라우드 클론의 `origin/HEAD`가 dev일 것이라는 어림을 적고 있다

**상태:** 닫힘 (.scratch/harness/issues/cloud-session-sets-origin-head.md, 2026-12-31, operations.md 의 어림을 본 사실과 훅의 동작으로 고치고 헌법 판을 3.4.12 로 올렸다)
**어디로:** `docs/constitution/operations.md`(리뷰 파이프라인 2의 `/security-review` 문장: 클라우드 클론에는 `origin/HEAD`가 없었으니 `git remote set-head origin dev`를 먼저 친다. 틀린 사실의 고침이고 헌법 파일이라 판을 함께 올린다)
**승인:** 자체 승인 2026-12-28, 1회차, 일지 2026-12-28-0343-cloud-session-runs-precommit.md. ADR 불필요

같은 사건을 시작 훅으로 없애는 길은 `cloud-session-clone-has-no-origin-head`다. 그 항목이 먼저 반영되면 이 문장 고침은 필요 없는지 다시 본다.
