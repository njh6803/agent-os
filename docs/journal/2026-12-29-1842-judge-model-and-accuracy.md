# 일지: answer-eval 티켓 10, 모델이 답을 판정해 정답률을 낸다

브랜치 `feature/10-judge-model-and-accuracy`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `0066b55f`.

## 사용자 프롬프트

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/10-judge-model-and-accuracy.md
>
> 다음 작업: .scratch/answer-eval/issues/10-judge-model-and-accuracy.md. 모델이 답을 판정해 정답률을 낸다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3
> 시작 프롬프트: /implement .scratch/answer-eval/issues/10-judge-model-and-accuracy.md
> 브랜치: feature/10-judge-model-and-accuracy
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-28-1541-evaluation-stop-resume-review.md의 "다음". 나란히 도는 티켓은 .scratch/portal-login/issues/05-login-completes-and-shows-the-name.md와 .scratch/answer-eval/issues/07-out-of-scope-and-calc-sets-in-the-bundle.md
> 이어받을 상태: 막힘이 풀린 answer-eval 09는 이 묶음에서 뺐다. 시작하는 본문, openapi.json, worker를 이 티켓과 함께 고쳐 겹친다고 봤다. 다른 세션이 하고 있는 step-up-login 02도 src/agent_os/worker/runner.py에서 실행을 시작하고 재개하는 자리를 고칠 수 있다
> 확인할 선행 조건: 실제 모델 시험(-m llm)에 쓸 모델 키가 새 세션에 있는지 확인하지 못했다. 이 지시문을 낸 클라우드 세션에는 환경 변수 ANTHROPIC_API_KEY가 없었다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

작업 도중 사용자가 보낸 말(원문). 병합을 먼저 묻는다는 위 마지막 줄을 대신한다.

> 병합은 묻지 말고 승인할테니 계속 진행해주고 병합이 끝나면 다음 티켓을 새 세션으로 열어줘.

## 셀프 리뷰 (커밋 전, `/code-review` 두 축)

범위: base `0066b55f`, 커밋 0개, 바뀐 파일 30개(새 파일은 `git add -N`으로 diff에 넣었다), 미추적 0개. 두 축 모두 Critical은 없었다.

### 표준 축

- Major. PR 서식의 `-m llm` 계기 목록에 `evaluation/`·`worker/`가 빠졌다. → 고쳤다.
- Minor. 키워드 전용으로 옮긴 불리언 플래그(`_check_usable(runs, judges)`, `_accuracy(complete)`, 시험 도우미 `verdict(writes_ungrounded)`). → 고쳤다. 자리의 목록과 자리 수를 넘기고, 도우미는 둘로 나눴다. 같은 규칙에 걸리는 `read_verdict(asks_grounding)`도 읽는 법을 넘기게 바꿨다.
- Minor. `judge.py`의 실패 갈래 넷이 `continue`를 되풀이한다. → 고쳤다(`_call`과 `_read`로 나눴다).
- Minor. 규칙 문서의 `paths`에 새 시험 파일 둘이 없다. → 더하고 카나리아를 다시 돌렸다.
- Minor. `EvaluationVerdictCounts`의 "판정이 없는 까닭은 둘이다". → 고쳤다.
- Minor. 모델이 스스로 낸 `TimeoutError`가 "120초 안에 답하지 않았다"로 적힌다. → 시험으로 재현하고 고쳤다(`anyio.move_on_after`).
- Minor. `evaluation.md`의 `check_results` 문장과 `CheckKind` 독스트링이 판정의 한결같음을 빠뜨린다. → 고쳤다.
- Nit. `retry_verdicts`의 설명, 프로브가 재지 않은 빈 제목의 길, 티켓 16 메모. → 고쳤다.
- 냄새(판단 항목). `_accuracy`가 `run_admin.py`와 `summary.py`에 따로 있다(답의 모양이 다르다), `runner.py`의 판정 조건이 `needs_verdict`와 겹친다(받는 타입이 다르다), `_recorded_answer`와 `_recorded`(잡는 예외가 다르다), `_refused`의 자리, `_close_unfinished`의 이름. → 두었다. 지금 고치면 다른 티켓의 코드까지 넓어진다.

### 명세 축

- Major. 판정 까닭에 짝 없는 서로게이트가 있으면 판정 전체가 "응답을 읽지 못했다"가 된다(명세는 그 글자만 바꿔 적는다). `read_verdict`를 직접 불러 재현했고, 시험으로 빨강을 본 뒤 고쳤다(JSON을 `json.loads`로 읽는다).
- Major. 표준 축의 PR 서식과 같다.
- Minor. 이어·다시 돌리기가 꺼진 에이전트의 409를 없는 판정 모델의 404보다 먼저 낸다. → 시험으로 빨강을 본 뒤 고쳤다.
- Minor. 판정을 받는 자리가 남은 때에서 빠진다. → 시험으로 빨강을 본 뒤 고쳤다(`being_judged`).
- Minor. 지시문을 비운 세트로 worker가 실제로 보낸 글을 시험이 보지 않는다. → 단언을 더했다(처음부터 초록이었다).
- Nit 둘은 표준 축과 같다.

반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장): "모델이 스스로 낸 `TimeoutError`는 그대로 올라간다", "없는 것(404)을 모두 본 뒤에 꺼진 것(409)을 본다", "pydantic의 JSON 읽기는 짝 없는 서로게이트를 거절해 판정이 통째로 버려진다", "제목이 빈 조각을 문서 이름으로 적는 길은 그 프로브가 재지 않았다".

## 검증

- 고친 뒤 평가 시험(판정, `tests/evaluation`, controls, results, evaluations) 176개 통과. `uv run ruff check .`, `ruff format --check .`, `uv run pyright`, `uv run lint-imports`, `tools/check_instructions.py` 통과. `pnpm -C web lint`, `format`, `typecheck`, `check:api-client` 통과(리뷰 전에 돌렸고, `check:api-client`는 고친 뒤에도 돌렸다).
- 카나리아(`evaluation_rule_layer.toml`, `worker_rule.toml`)는 `paths`를 고친 뒤 다시 돌려 둘 다 통과 4였다(클라우드 컨테이너, claude 2.1.358).
- **`-m llm`은 돌리지 않았다.** 이 클라우드 환경에 `ANTHROPIC_API_KEY`가 없고, 키를 넣는 입력 칸은 Anthropic 주소를 받지 않았다(`request_credential`의 결과). 새 시험 `tests/test_evaluation_llm.py`는 키가 없으면 실패하는 것과, 가짜 모델로 바꿔 끼운 임시 시험에서 틀이 끝까지 도는 것만 봤다(임시 파일은 지웠다).

## 첫 커밋 시도의 실패와 수정

pre-commit의 전체 검사가 둘에서 막았다.

- `tests/channel/http/test_router.py`의 컴포넌트 목록 시험. 새 응답 모델 넷(`EvaluationAccuracy`, `EvaluationDefaultInstructions`, `EvaluationVerdict`, `EvaluationVerdictCounts`)을 목록에 더했다. 커밋 전에 채널의 시험을 돌리지 않아 늦게 봤다.
- 변이 표 검사. 고친 코드 때문에 `stop_resume_retry_mutations.toml`의 원문 넷과 `tool_phrase_mutations.toml`의 원문 하나가 사라졌다. 앞의 넷은 같은 가드를 겨누게 옮겼고, `--since HEAD`로 돌려 넷 모두 기대대로 빨강이었다. 뒤의 하나는 두 함수에 겹쳐 쓴 자리 목록을 `slots.py`의 `_all_slots` 하나로 모아 원문이 다시 한 번만 있게 했다.

시험을 고친 판이라 두 표의 전체 실행은 PR 직전 리뷰를 반영한 뒤에 한 번 돈다(`tools/mutate.py` 독스트링).

## 커밋 뒤

- 커밋 `f958a1b4`가 pre-commit의 전체 검사를 지났다.
- 인계 훅의 계기(커밋 뒤)가 왔지만 인계하지 않는다. `handoff.md`가 적은 "인계하지 않는 때"에는 들지 않는다. 그래도 사용자가 병합을 묻지 말고 하라고 했는데 클라우드 인계는 그 승인을 새 세션에 넘기지 못해, 새 세션이 다시 물어야 한다. 계기가 온 때 34만이던 세션 컨텍스트는 자동 압축 뒤 약 18만으로 문턱 20만 아래다(`get_session`의 `context_usage`).
- 푸시를 훅이 막았다(`origin/dev`가 1커밋 앞섰다, step-up-login 08). 충돌 없이 합쳤고 `sibling_overlap`은 0이다.
- 구현 뒤에 쓴 시험이 지키는 가드를 `.scratch/answer-eval/probes/judge_mutations.toml`로 겨눈다.
- 변이 표 `judge_mutations.toml`의 열 개가 모두 기대대로 빨강이었다. 첫 판에서 둘이 어긋났다. "늘 기본 지시문을 쓴다"는 단위 시험이 직접 쓴 지시문을 보지 않아 초록이었고 HTTP 시험에 겨눴다. "판정을 부른 바퀴를 적지 않는다"는 바퀴 값을 지우는 모양이라 worker가 같은 답을 끝없이 다시 판정해 600초에 끊겼고, 부르기 전의 저장만 빼는 모양으로 바꿨다.
- 티켓을 `done`으로 바꿨다. 빈 두 칸(`-m llm`)은 티켓의 메모가 까닭을 적는다. 운영자가 올릴 때 손댈 것은 없어 PR 제목에 느낌표를 붙이지 않고 `upgrade/` 원고도 없다.
