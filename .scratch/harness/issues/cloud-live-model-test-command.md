# cloud-live-model-test-command: 클라우드 세션에서 실제 모델 시험을 돌리는 법을 운영 문서에 적는다

**What to build:** 클라우드 세션에는 `.env`가 없어, 운영 문서의 명령(`uv run --env-file .env pytest -m llm_portal`)을 그대로 치면 돌지 않는다. `docs/constitution/operations.md`의 LLM 테스트 절에 클라우드에서 키를 어디서 가져와 어떤 명령으로 돌리는지 한 문단을 더한다. 사용자가 이 세션의 선택 화면에서 "이번에 바로 적기"를 골랐다(일지 2026-12-30-0751-cloud-llm-portal-check.md).

**대기열:** cloud-sessions-cannot-run-live-model-tests

**Status:** done

## 수용 기준

- [x] `docs/constitution/operations.md`의 LLM 테스트 절에 클라우드 세션의 키 자리(`AGENT_OS_ANTHROPIC_KEY`), 옮겨 담는 명령, 돌려 본 마커가 적혀 있다
- [x] 헌법 판이 올랐고(`docs/constitution/README.md`, 3.4.9), 그 개정의 기록이 ADR 0074에 있다
- [x] 회고 반영: 위 문단과 ADR 0074, 일지 2026-12-30-0751-cloud-llm-portal-check.md
- [x] 적은 명령을 클라우드 컨테이너에서 돌려 `-m llm_portal`이 통과했다
