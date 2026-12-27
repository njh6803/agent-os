# agent-docs-skill-before-edit: **`.claude/rules/agent-docs.md`(스킬·서브에이전트·규칙·`CLAUDE.md`를 고치기 전에 `writing-for-agents`를 부른다)를 어기고, 백업 복원 티켓의 세션이 `.claude/rules/adapters.md`에 복원 항목을 쓴 뒤에야 그 스킬을 불렀다**(0488의 2회차. `adapters.md`는 그 세션이 이미 Read로 열어 둔 규칙이라 `agent-docs.md`의 `paths`에 든 파일을 여는 계기가 따로 없었다. 부른 뒤 쓴 문장을 다시 봐 군더더기를 걷었다)

**상태:** 만료 2026-12-23 (ADR 0036)
**어디로:** 다섯 번째에 `tools/`의 계기 훅 하나: 0488이 정한 처방과 같다. `agent-docs.md`의 `paths`를 겨눈 Edit·Write 앞에서, 이 세션의 기록에 `writing-for-agents`를 부른 흔적이 없으면 부르라고 알린다. 그 시험과 `tools/hook_payloads.toml`의 발동·비발동 입력, `.claude/settings.json` 등록
**승인:** 자체 승인 2026-12-08, 0488의 2회차(0488은 만료 2026-11-11, 1회차였다), 일지 2026-12-08-2102-agent-os-restore-command.md. ADR 불필요
