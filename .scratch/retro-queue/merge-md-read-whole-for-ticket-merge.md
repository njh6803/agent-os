# merge-md-read-whole-for-ticket-merge: **티켓 PR 하나를 병합하는 세션이 `next-session/merge.md`를 통째로 읽어 약 2.3만 자가 컨텍스트에 실렸는데, 이 병합에 쓴 절은 "병합 전"과 "병합 방법"과 "워크트리에서 병합할 때"뿐이고 "출시 PR", "판 내기를 기다린다", "운영에서 개발로 합치기"(대략 절반)는 쓰지 않았다**(PR 728의 이어받은 세션이 `merge.md`를 Read 한 번으로 열었고 PostToolUse 알림이 23,341자라고 알렸다. 파일은 41,708바이트다)

**상태:** 열림
**어디로:** `.claude/skills/next-session/merge.md`: 티켓 PR의 병합 길과 출시 PR·핫픽스의 길(출시 PR, 판 내기를 기다린다, 운영에서 개발로 합치기)을 파일 둘로 가른다. `SKILL.md` 순서 1이 티켓 PR이면 앞의 것을, 머리가 `hotfix/*`이거나 dev→main PR이거나 결정표가 그 줄을 고르면 뒤의 것을 열게 한다. 이 파일을 가리키는 스킬·훅·rules·지시문(`directive.md`, `handoff.md`, `tools/hook_prompt_directive.py`, `.claude/skills/pr-merge/`)의 문장을 같이 고치고 옛 이름의 잔존을 grep으로 본다(`CLAUDE.md` 작업 규약 4). `writing-for-agents`의 점진 공개(branching 시험: 모든 갈래가 쓰는 것만 안에 두고 일부 갈래만 쓰는 것은 포인터 뒤로)가 근거다
**승인:** 자체 승인 2026-12-16, 자체 승인 2026-12-22, 자체 승인 2026-12-24, 6회차, 일지 2026-12-15-2104-compose-and-proxy-widget-admin-ui-port.md·2026-12-22-1541-default-models-5-6.md·2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md·2026-12-22-1840-answer-eval-design.md·2026-12-24-0840-answer-eval-tickets.md, 자체 승인 2026-12-24, 7회차, 일지 2026-12-24-1215-seal-secret-and-report-login-server-states.md. ADR 불필요

큰 결과 알림 훅이 읽은 뒤에 한 번 알렸지만, 읽기 전에 막지는 못한다. 손상은 없다(컨텍스트 약 2.3만 자). 이 세션이 한 일은 티켓 PR의 병합이라 위 절 셋이면 충분했다 **[어림: 절 크기는 `merge.md`의 제목 줄로 가늠했고 글자 수를 절별로 재지는 않았다]**.
