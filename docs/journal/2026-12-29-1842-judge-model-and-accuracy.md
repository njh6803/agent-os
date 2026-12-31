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

## PR 직전 리뷰

CodeRabbit CLI가 이 환경에 없어(`which coderabbit cr`이 비었다) 내장 `/security-review`와 `bug-perf-review`를 돌렸다.

- `/security-review`: `origin/HEAD`가 없어 한 번 실패했다(대기열 `cloud-session-clone-has-no-origin-head`). `git remote set-head origin dev`를 친 뒤 다시 돌렸다. 찾는 일을 맡긴 서브에이전트가 보고 기준(확신 80% 초과)을 넘는 새 취약점이 없다고 냈고, 거를 지적이 없어 거르는 서브에이전트는 띄우지 않았다. 고친 것도 남긴 것도 없다. 본 영역: 라우트와 권한 표(바뀜 없음), 꺼진 판정 모델의 재확인, 주입과 응답 읽기, 예외 문구와 로그에 실리는 값, `web/`의 생성 타입, 하드코딩 비밀.
- `bug-perf-review`(범위 `origin/dev`와의 merge-base `b6611595`, 37개 파일): Critical과 Major 없음, 유효 Minor 1건, 건수 밖의 유지보수 지적 1건, 오탐 4건.
  - 고쳤다(Minor, 성능). 평가 목록이 판의 요약 대신 판의 항목 전체를 읽었다. 이 브랜치가 정답률을 넣으며 만든 것이다(dev는 `list_versions`의 수만 읽었다). 요약으로 되돌리고, 판정 기준이 있고 자리가 다 찬 판만 항목을 읽는다. 시험을 따로 더하지 않았다(결과는 같고 조회만 가볍다).
  - 고쳤다. 이 브랜치가 넣고 아무도 부르지 않던 `_check_agent`를 지웠다.
  - 밀어 본 문장 넷은 모두 맞다고 나왔다.
  - 오탐으로 둔 것(리뷰어의 판정과 같이 본다): 판정 안 된 자리의 끝없는 반복(부르기 전에 바퀴를 적는다), 판정 도중 예외의 반복(다시 집을 때 까닭을 적고 닫는다), 판정만 받는 자리의 시도 다시 읽기(기존 읽기와 같은 모양, 재지 않았다), 중단된 평가의 "판정 없음" 수(응답의 주석이 적은 동작).
- 고친 뒤 `tests/evaluation`과 `tests/test_evaluation*.py` 277개, ruff 둘, pyright, lint-imports, `mutate.py --staged` 통과.
- 리뷰 반영의 첫 커밋은 web-verify에서 시험 1개가 빨개 막혔다: `apps/widget-admin-ui/components/pages/NewLoginServerPage.test.tsx`의 "접힌 유지 시간 칸이 거절되면…"이 초점 단언에서 실패했다. 이 브랜치의 web 변경은 `api-client`의 생성 타입뿐이고, 그 파일을 홀로 돌리면 27개가 모두 통과했다. 여러 검사를 함께 띄운 부하에서 한 번 흔들린 것으로 본다(재현하지 않았다).
- 열린 PR #830이 `worker/runner.py`, `test_router.py`, `test_evaluation_results_http.py`를 함께 고친다. 나중에 병합하는 쪽이 글자 충돌을 푼다.

## PR 뒤

- PR #831(base `dev`)을 열었다. 인계 훅의 계기(PR 연 뒤)가 다시 왔지만 위 "커밋 뒤"의 까닭으로 넘기지 않는다. 사용자가 병합을 묻지 말고 하라고 승인했다.
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`) 21개가 모두 통과했다.
- 로컬 모델 시험은 돌리지 않는다. 바꾼 `src/`가 `admin/`, `evaluation/`, `worker/`라 `docs/constitution/operations.md` LLM 테스트의 범위에 들지 않는다.
- 바꾼 시험 가운데 고친 줄이 있어(`tests/evaluation_support.py`, controls, sets), 변이 표 `source_hits`, `tool_phrase`, `stop_resume_retry`의 전체를 별도 워크트리에서 돌린다. `test_router.py`는 컴포넌트 이름 네 줄을 더하기만 해, 그 파일을 쓰는 표는 돌리지 않는다.
- 변이 표의 전체 실행: `source_hits` 7개와 `tool_phrase` 7개는 모두 기대대로였다. `stop_resume_retry` 25개 가운데 "끝나지 않은 평가도 다시 돌린다" 하나가 어긋났다. 빨강은 났고, 이 브랜치가 바꾼 거절 문구를 표의 `expect_output`이 옛 말로 들고 있었다. 새 문구로 고쳐 `--since HEAD`로 다시 돌렸고 기대대로였다.
- CodeRabbit의 PR 리뷰는 무료 한도(Review limit reached)에 걸려 없었다. 대신하는 것은 PR 본문에 적은 PR 직전 리뷰다. claude-review는 `efe00155`와 `7df196c7`에서 모두 지적이 없었다.
- 그 고침의 첫 커밋은 `tests/widget_admin/test_database_check.py`의 시간 시험("판 기록 표가 잠겨 있으면…") 하나가 부하에서 빨개 막혔다. 이 브랜치가 건드리지 않은 시험이고 그 파일을 따로 돌리면 모두 통과했다. 받아들인 종류라(대기열 0306) 다시 커밋한다.

## 회고

후보 8개: 승인 4(회차 3, 새 항목 1), 넘김 0, 기각 4. 만료할 항목은 없었다.

승인:

- 클라우드 인계가 사용자의 병합 승인을 새 세션에 싣지 못해 인계하지 않았다. 대기열 `handoff-drops-merge-approval` 4회차(열린 항목이 이미 처방한 사건).
- 클론에 `origin/HEAD`가 없어 `/security-review`가 실패했다. 대기열 `cloud-session-clone-has-no-origin-head` 13회차(같음).
- 낡은 변이 표 원문 때문에 커밋 한 바퀴가 끝에서 막혔다. 대기열 `precommit-cheap-checks-after-slow` 16회차(같음).
- 아무도 부르지 않는 비공개 메서드를 검사가 잡지 못해 PR 직전 리뷰에서 지웠다. 새 항목 `unused-private-method-passes-checks` 1회차(사건 있음, 층은 검사, PR 하나로 되돌림. 더하는 것이라 대기열에 둔다).

기각:

- 판정 명령을 파이프로 친 것: `PreToolUse` 훅이 그 자리에서 알렸다.
- 큰 결과를 통째로 읽은 것: 훅이 알렸다.
- "커밋하지 않은 변경이 있다"는 Stop 훅이 커밋 검사를 기다리는 동안 여러 번 온 것: 이 저장소의 훅이 아니라 클라우드 환경의 것이다.
- 컴포넌트 목록 시험을 커밋 때에야 본 것: 이미 있는 검사(pre-commit)가 막았다.

일지에만:

- `NewLoginServerPage.test.tsx`의 초점 단언이 부하에서 한 번 빨갰다. 부하에서만 빨간 시간 시험은 받아들인 종류라(대기열 0306) 회차를 더하지 않는다.
- 판정 변이의 첫 판이 600초에 끊긴 것: 변이의 모양이 끝없는 반복을 만들었고 도구의 시간 제한이 끊었다.

## 다음

- PR #831의 CI와 봇 리뷰를 반영하고 병합한다(`next-session` `merge.md`). 열린 PR #830이 먼저 병합되면 `origin/dev`를 합쳐 충돌을 푼다.
- 병합 뒤 다음 티켓은 answer-eval 11(`11-human-verdict-routes`), 12(`12-settings-changed-while-running`), 24(`24-write-fifty-expected-answers`)가 막힘이 풀린다. 09는 다른 세션이 하고 있다. 사용자 요청대로 새 세션으로 연다.
- `-m llm`(`tests/test_evaluation_llm.py` 포함)은 이 환경에서 돌리지 못했다. main으로 가는 출시 PR의 CI가 처음 돌린다. 그 전에 보려면 키가 있는 PC에서 `uv run --env-file .env pytest -m llm`을 친다.
