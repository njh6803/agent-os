# handoff-failed-open-asks-to-send-leftover: 인계 열기가 폴더 오류로 멈추면 `handoff.md`는 이 세션에서 일을 이으라 하고 `open-session`은 남은 지시문을 사람이 보내게 부탁하라 해, 둘을 그대로 따르면 한 브랜치를 두 세션이 쥔다

**상태:** 열림
**어디로:** `.claude/skills/next-session/handoff.md` 4의 "열기": 열기가 `page=` 뒤에 멈춰 지시문이 새 세션 화면에 남았으면, 사람에게 보이는 한 줄을 "그 화면의 지시문은 보내지 말고 지워 달라. 이 세션이 잇는다"로 정한다(`open-session` 3의 부탁은 병합 뒤 열기의 것이라고 가른다)
**승인:** 자체 승인 2026-12-23, 4회차(고침), 일지 2026-12-23-0519-portal-login-admin-screens.md·2026-12-23-0825-portal-login-admin-spec.md·2026-12-23-1443-answer-eval-spec.md·2026-12-24-0840-answer-eval-tickets.md. 자체 승인 2026-12-24, 5회차(고침), 일지 2026-12-24-1511-evaluation-set-routes.md. ADR 불필요 자체 승인 2026-12-30, 6회차, 일지 2026-12-29-1919-adr-history-reread-body.md. 자체 승인 2026-12-30, 7회차, 일지 2026-12-29-1924-probe-measured-mark-hook.md. 자체 승인 2027-01-01, 8회차, 일지 2026-12-31-2019-backup-and-diagnostics.md. 자체 승인 2027-01-01, 9회차, 일지 2027-01-01-0017-open-session-env-menu-and-button.md. 자체 승인 2027-01-01, 10회차, 일지 2027-01-01-1135-precommit-mutation-check-first.md.

`handoff.md` 4는 열지 못하면 제목을 되돌리고 `open-session`의 한 줄을 사람에게 보인 뒤 이 세션에서 다음 단계를 이으라고 한다. 폴더 오류 때 그 한 줄은 당시 `open-session` 3의 "환경을 고르고 … 보내 주세요"였다. 이번에는 세션이 그 문장을 쓰지 않고 보내지 말라고 알렸다. 사람이 보냈다면 새 세션이 첫 턴의 실행 중 세션 확인에서 멈출 것으로 본다(어림, 재지 않았다). 열기가 멈추는 까닭 자체는 open-session-env-menu-item-not-found가 든다.
