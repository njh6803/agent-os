# cloud-session-clone-has-no-origin-head: 클라우드 세션의 클론에 `origin/HEAD`가 없어 PR 직전 보안 축의 대체인 내장 `/security-review`가 `git diff origin/HEAD...`에서 실패했다

**상태:** 열림
**어디로:** 클라우드 세션의 시작 훅(`tools/hook_session_web_deps.py`가 선례다)이나 `.scratch/harness/cloud-setup.sh`: 세션을 시작할 때 `origin/HEAD`가 없으면 기준 브랜치로 세운다(`git remote set-head origin dev`). 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-28, 1회차(고침), 일지 2026-12-28-0310-deploy-package-spec.md. ADR 불필요 2회차 2026-12-28, 일지 2026-12-28-1653-deploy-package-measure-joint-runner.md. 3회차 2026-12-29, 일지 2026-12-29-0315-router-docstrings-drop-shared-token.md. 4회차 2026-12-29, 일지 2026-12-28-2251-step-up-login-spec.md. 5회차 2026-12-29, 일지 2026-12-29-1237-upload-sends-token-copies.md(메모를 보고 `/security-review` 전에 손으로 쳐, 실패하지는 않았다). 6회차 2026-12-29, 일지 2026-12-29-1315-step-up-login-tickets.md. 7회차 2026-12-29, 일지 2026-12-29-1616-signal-wakes-sleeping-loop.md. 8회차 2026-12-29, 일지 2026-12-29-1613-login-names-in-events-and-tokens.md(`/security-review` 전에 손으로 쳤다). 9회차 2026-12-30, 일지 2026-12-30-0259-admin-shows-the-login-boundary.md. 10회차 2026-12-29, 일지 2026-12-29-1820-out-of-scope-and-calc-sets-in-the-bundle.md. 11회차 2026-12-29, 일지 2026-12-29-1849-login-completes-and-shows-the-name.md. 12회차 2026-12-30, 일지 2026-12-30-0300-widget-knows-whose-saved-conversation.md(`/security-review`가 한 번 실패했다). 13회차 2026-12-29, 일지 2026-12-29-1842-judge-model-and-accuracy.md. 14회차 2026-12-29, 일지 2026-12-29-2234-fifty-expected-answers.md. 15회차 2026-12-29, 일지 2026-12-29-2141-web-edit-readme-page-save.md(PR 직전 `/security-review` 앞에서 `origin/HEAD`를 손으로 세웠다).

그 세션은 `git remote set-head origin dev`를 손으로 쳐 풀었다. 이 명령은 로컬의 ref 하나만 만든다. 그 스킬은 커밋된 변경만 보므로 커밋 뒤에 다시 불러야 한다는 것도 그때 알았다.

같은 사건을 `operations.md`의 문장 고침으로 적은 항목은 `cloud-clone-has-no-origin-head`다.
