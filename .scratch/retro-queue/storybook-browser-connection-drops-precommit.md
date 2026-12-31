# storybook-browser-connection-drops-precommit: pre-commit의 web-verify가 `CreateAccountDialog.stories.tsx`를 돌리던 중 브라우저 연결이 끊겼다는 오류 1개로 커밋을 막았고, 코드를 고치지 않고 다시 커밋하자 지나갔다

**상태:** 열림
**어디로:** 다섯 번째에 `diagnosing-bugs`로 원인을 먼저 가른 뒤 고칠 자리를 정한다. 후보는 `web/vitest.config.ts`, `tools/run_checks.py`
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-30-0702-cannot-answer-notice.md. ADR 불필요. 2회차 2026-12-31, 일지 2026-12-31-0835-cloud-session-sets-origin-head.md(같은 파일, 오류 코드 `VITEST_BROWSER_CONNECTION_CLOSED`) 3회차 2026-12-31, 일지 2026-12-31-0512-offline-transfer-for-closed-networks.md(`TextLink.stories.tsx`, 같은 오류 코드, 그 파일만 돌리면 통과). 4회차 2026-12-31, 일지 2026-12-31-0205-answer-streaming-spec.md(dev를 합친 커밋에서 `DeleteBackupDialog.stories.tsx`, 같은 오류 코드. 같은 때 커널이 메모리 부족으로 프로세스를 끝냈다는 도구의 알림이 왔다). 자체 승인 2026-12-31, 5회차, 일지 2026-12-31-1523-setup-model-server.md(`CreateAccountDialog.stories.tsx`, 다시 커밋하자 지나갔다). 자체 승인 2026-12-31, 6회차, 일지 2026-12-31-1523-setup-model-server.md(`dev` 를 합친 뒤의 `tools/run_checks.py` 에서 `DisableAccountDialog.stories.tsx`, 같은 오류 코드. `pnpm -C web verify` 를 다시 돌리자 지나갔다). 자체 승인 2026-12-31, 7회차, 일지 2026-12-31-1457-create-empty-evaluation-set.md(pre-commit 에서 `DeleteBackupDialog.stories.tsx`. 같은 무렵 `dmesg` 에 메모리 cgroup 한도로 `chrome-headless` 를 죽인 줄이 있었고, 홀로 돌리자 지나갔다).

`storybook-module-fetch-fails-precommit`은 같은 검사의 실패지만 찍힌 오류가 달라 회차를 잇지 않고 따로 센다. 원인이 같은지는 가르지 않았다. 다음에 나면 찍힌 오류 문구를 그대로 적는다.
