# continued-chat-test-reads-earlier-run-twice: **관리 화면의 이어 가기 시험이 CI에서 한 번 빨갰다. 끝난 대화를 이어 갈 때 앞 실행 `r1`을 한 번만 읽어야 하는데 두 번 읽었다**(`ConversationPage.write.test.tsx` 518줄, 1을 기대하고 2를 받았다)

**상태:** 닫힘 (.scratch/admin-login/issues/15-earlier-runs-reread-after-send.md, 2026-12-28, 화면이 채운 앞 실행을 SWR 이 보내기 뒤에 다시 읽던 버그를 고치고 시험이 틈을 준 뒤에 세게 했다. 재현과 확인은 일지 2026-12-28-0546-earlier-runs-reread-after-send.md)
**어디로:** `web/apps/admin/components/pages/ConversationPage.write.test.tsx`: 먼저 부하를 건 반복 실행으로 빨강을 재현해 원인을 가른다. 화면이 앞 실행을 정말 두 번 읽는 것이면 화면 코드의 버그라 화면을 고치고, 시험이 세는 때가 이른 것이면 시험을 고친다. 재현하지 못하면 회차만 센다
**승인:** 자체 승인 2026-12-23, 2회차, 일지 2026-12-23-0121-answer-eval-screens.md·2026-12-23-0825-portal-login-admin-spec.md. 자체 승인 2026-12-27, 3회차(PR 791의 실행 52055277558 `web` 잡. 1을 기대하고 2를 받았다. 같은 코드의 출시 PR 790에서는 `web`이 지났다), 일지 2026-12-26-1714-login-server-e2e-and-deploy-guide.md. 자체 승인 2026-12-28, 4회차, 일지 2026-12-28-0343-cloud-session-runs-precommit.md. ADR 불필요

PR 751의 실행 51098021642 첫 시도의 `web` 잡(2026-12-22, 시험 4,992개 가운데 이 하나만 실패. 잡 기록을 읽었다). 그 PR은 문서만 바꿨고, 실패한 잡만 다시 돌려 지났다. 부하에서만 빨간 시간 시험을 받아들여 닫은 0306에는 잇지 않았다. 0306은 시간 상한을 넘긴 시험이고, 이것은 요청의 수가 달라 화면의 동작이 달랐을 수 있다.
