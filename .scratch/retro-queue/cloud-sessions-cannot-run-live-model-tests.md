# cloud-sessions-cannot-run-live-model-tests: 클라우드 세션에 모델 API 키가 없어 실제 모델 시험(`-m llm_portal` 등)을 돌리지 못하고, 티켓의 검증 칸이 빈 채 병합된다

**상태:** 닫힘 (`.scratch/harness/issues/cloud-live-model-test-command.md`, 2026-12-30, 사용자가 클라우드 환경 변수 `AGENT_OS_ANTHROPIC_KEY`에 키를 넣었고 클라우드에서 `-m llm_portal`이 통과했다. 돌리는 법은 `docs/constitution/operations.md`의 LLM 테스트 절과 ADR 0074에 적었다. 일지 2026-12-30-0751-cloud-llm-portal-check.md)
**어디로:** 사람 몫: 클라우드 환경에 Anthropic API 키를 네트워크 비밀로 저장할지, 사용자의 PC에서 돌릴지 정한다
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-29-2131-login-mode-sites-show-the-widget.md. ADR 불필요

사용자 답 2026-12-30: "클라우드에 키 저장"(일지 2026-12-29-2131-login-mode-sites-show-the-widget.md). Anthropic 주소에는 네트워크 비밀값을 저장할 수 없어 환경 변수로만 넣을 수 있다. 넣을지는 사용자가 그 조건을 보고 정한다.
