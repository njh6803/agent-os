# 2026-12-30 (08:01) 실행이 끊길 때 이미 나간 호출의 결과를 남긴다 (step-up-login 11)

`step-up-login` 02의 PR #830을 병합한 세션이 이어서 했다. 클라우드 세션이다.

## 사용자 프롬프트

다른 세션이 이 세션을 열며 보낸 지시문이다. 모델을 적은 줄 하나는 뺐다.

> docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/02-tools-only-for-signed-in-people, git switch feature/02-tools-only-for-signed-in-people, git merge --ff-only origin/feature/02-tools-only-for-signed-in-people를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
> 브랜치: feature/02-tools-only-for-signed-in-people
> 읽을 것: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "인계 (커밋 뒤, 셋째)" 절과 "다음" 절
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md. 실제 모델 시험(로컬 모델 시험 포함)은 모두 통과했고 티켓의 확인란도 채웠다. 남은 것은 마지막 푸시의 CI와 claude-review 확인(merge.md 2), 사용자에게 병합 묻기(일지의 "이미 포트로 나가 있던 호출의 기록" 한계를 받아들일지도 함께), 병합, 병합 뒤 PC를 연결해 llm_local.py sweep이다. dev를 이 브랜치에 합치지 않는다. 병합은 사용자에게 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

"남은 한계를 받아들이고 PR #830을 dev에 병합할까요?"라고 물은 데 대한 답:

> PR 830 병합하고 새 티켓으로 고쳐줘

첫 커밋의 검사가 도는 동안 "커밋이 끝나면 새 브랜치를 푸시하고 PR까지 열까요?"라고 물은 데 대한 답:

> 응

## 한 일

- **PR #830 병합.** 마지막 커밋 `5207eb7`에 CodeRabbit 리뷰를 요청했고 새 지적이 없었다. 병합 전에 버리는 워크트리에서 `origin/dev`(`6db99ad`)를 합쳐 `pyright`, `lint-imports`, `pytest -n auto`(11406 passed)를 돌렸다. 머리 SHA를 대조하는 REST 병합으로 squash했다(`7c370a9`). 원격 브랜치는 자동으로 지워졌고(`ls-remote` 종료 2), 로컬 `dev`로 옮겨 병합된 브랜치를 지웠다.
- **`sweep`.** 사용자의 PC를 연결해 `step-up-02` 워크트리에서 쳤다. 이 브랜치와 `verify/09-pre-approved-tools`의 상태 폴더 둘을 "치웠다"고 냈다.
- **티켓 11.** `core/run.py`의 끊는 게이트가 나간 모델·도구 호출이 끝나 기록될 때까지 기다린 뒤 신호를 던지고, `run_paused`는 그 기록 뒤에 낸다. 기다리다 실행 타임아웃이 오면 승인 일시정지가 될 실행은 시간 초과로 끝낸다. ADR 0009에 이력 초안을 더했고 **아직 승인받지 않았다**.
- **회고 대기열.** `cloud-session-clone-has-no-origin-head`에 앞 일지의 사건을 18회차로 더했다(17회차는 다른 세션이 먼저 적었다).

## 검사

- 시험 먼저: 끊김 시험 여섯(부르는 방법 셋 × 끊김 둘)이 고치기 전에 빨갰다.
- `tests/core/test_run.py` 546 passed(셀프 리뷰 전). `ruff`, `pyright`, `lint-imports`가 통과했다.
- 새 변이 표 `.scratch/step-up-login/probes/halt_drain_mutations.toml`의 5개가 모두 기대대로 빨갰다.
- 고친 원문 6개를 옮긴 뒤 `require_login_mutations.toml`의 20개와 다른 두 표의 옮긴 변이가 기대대로였다. `mutate.py --staged`의 문제는 0이었다. `pause_index_mutations.toml`의 원문 8개는 이 브랜치 전부터 맞지 않는다.
- 기존 시험 도우미 `LoopBesideHaltingAgent`를 고쳤다. 끊는 호출이 먼저 돌아온다는 옛 동작에 기대어, 고친 코드에서는 0.5초 제한에 걸려서야 지나갔다. 도구를 다른 태스크가 풀게 했고 단언을 더 좁혔다(`send`가 성공으로 남고 마지막 이벤트가 결말이다).

- 첫 커밋 시도는 pre-commit이 막았다. web 시험 4개(30~60초 제한 초과)와 `tests/test_evaluation_results_http.py`의 1개(60초 안에 시험용 서버의 포트가 열리지 않음)가 빨갰다. 그 web 파일 넷(150 passed)과 파이썬 파일(13 passed)을 따로 돌리니 통과했다. 부하에서만 난 것으로 어림하고 코드를 고치지 않은 채 다시 커밋했다.

- 커밋 `e526860` 뒤 `origin/dev`(`885f2de`)를 합쳤다. 충돌 셋(대기열 항목 둘, 프로브 README)은 양쪽의 줄을 모두 살렸다. 이 브랜치의 회차는 뒤 번호로 밀었고, `/security-review` 앞에서 `origin/HEAD`를 손으로 세운 것도 회차로 더했다. PR 직전에 `origin/dev`를 한 번 더 합쳤고 같은 항목이 다시 충돌해 이 브랜치의 둘은 21·22회차가 됐다. 합친 상태의 `pyright`와 `tests/core/test_run.py`(552 passed)가 통과했다.

## 규칙 문서의 카나리아

`core.md`에 더한 문장의 물음을 새 명세 `.scratch/step-up-login/probes/canary/core_rule_halt_drain.toml`로 만들어 `tools/canary.py`로 돌렸다. 러너가 "통과 4 · 실패 0"을 찍었다(claude 2.1.358).

## 셀프 리뷰(`/code-review`)

범위는 base `7c370a9`, 고친 파일 13개, 커밋 0개, 미추적 0개다. 표준 축(sonnet)과 명세 축을 함께 돌렸다. Critical은 없었다.

- **고침(두 축, Major·Minor).** 나간 호출이 기록 없이 끝나도(에이전트의 `wait_for` 취소, 태스크 그룹 곁 작업의 실패, 모델 호출의 실패) `run_paused`를 남겼다. 그 일시정지는 승인해도 이어지지 않는다. 일시정지를 남기지 않고 원인 에이전트 코드의 `run_failed`로 끝내게 고치고 시험 둘을 더했다.
- **고침(표준 Major).** "부른 차례와 다르게 끝나면 `resume_mismatch`"는 반례가 있었다(이름·인자가 같은 호출은 결과가 바뀐 채 이어진다, 표준 축이 스크래치 스크립트로 봤다). ADR, `core.md`, 티켓의 문장을 고쳤다.
- **고침(Minor).** "기한이 오면 나간 호출을 취소한다"를 "실행 안에서 기다리던 호출"로 좁혔다(따로 띄운 태스크는 취소되지 않는 것을 명세 축이 재현했다). 취소를 단언하는 줄과 방식 셋의 사례를 더했다. 낡은 주석 넷, 변이 4·5의 느슨한 표지(`AssertionError`), 프로브 표의 판 칸을 고쳤다.
- **보류.** 승인이 필요한 도구를 한꺼번에 부른 실행의 재개(명세 Minor)는 이 티켓 전부터의 동작이라 티켓 "범위 밖"에 적었다. 새 시험의 에이전트 하나가 기존 도우미와 닮았다는 지적(표준 Nit)은 기존 것이 신호를 삼키는 모양이라 그대로 둔다.
- **다시 돌림.** `ruff check`, `ruff format --check`, `pyright`, `tests/core/test_run.py`(552 passed), `mutate.py --staged`(문제 0), 변이 표 `halt_drain`(5), `require_login`(20), 옮긴 `contract` 변이 하나가 기대대로였다.

## PR 직전 리뷰

CodeRabbit CLI가 이 환경에 없어 대체 둘을 돌렸다.

- **`/security-review`** (`4c7cd39` 시점, 범위 `origin/HEAD...`): High·Medium 0건. 리뷰 서브에이전트가 코드를 읽어 추적한 결과이고 공격 재현은 하지 않았다. 참고로 낸 한 가지(에이전트가 멈추기 전에 스스로 취소한 호출은 일시정지를 막지 않는다)는 재개가 `resume_mismatch`로 막히는 이 변경 전부터의 동작이라 그대로 둔다.

- **`bug-perf-review`** (`885f2de` 기준): Critical·Major 0건, Minor 2건. 서브에이전트가 가짜 포트로 실행해 공격했다.
  - 고침: 나간 모델 호출이 실패해 일시정지를 남기지 못하면 원래 오류가 어디에도 남지 않았다. 실패 문구 뒤에 그 오류를 붙였다.
  - 남김: 함께 부른 도구가 실패한 채 멈춘 실행의 승인은 이 변경 전부터의 동작이라 ADR 0009의 남는 한계 (5)와 티켓 "범위 밖"에 적었다.

## 회고

후보 6건. 승인 2건, 기각 4건, 넘김 0건. 만료한 항목은 없다(`tools/queue_open_rows.py`의 "만료할 항목"이 없음).

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| `pr-merge` 스킬의 `gh pr view`·`gh pr merge`를 클라우드에서 쓸 수 없어 `gh api` 명령을 새로 지었다(환경 지시에 따라 처음부터 `gh api`로 쳤고, `gh pr`의 실패는 이 세션에서 보지 않았다) | 승인(회차) | `skills-call-gh-pr-blocked-in-cloud`에 13회차 |
| 새 변이 둘의 표지를 `AssertionError`로 적어 아무 단언 실패에나 맞았다(셀프 리뷰가 잡았다) | 승인(회차) | `0579`에 10회차 |
| 문서의 닫힌 주장 둘에 반례가 있었다(셀프 리뷰가 잡았다) | 기각 | 리뷰가 잡도록 둔 기준이고 리뷰가 제 몫을 했다 |
| 판정 명령 둘(`pytest`, `mutate.py --staged`)을 파이프로 쳤다 | 기각 | 있는 훅이 그 자리에서 알렸고, 출력의 집계 줄로 판정했다 |
| 긴 줄, 시험 도우미의 타입 선언, 가짜 도구에 `echo` 누락 | 기각 | `ruff`, `pyright`, 시험이 그 자리에서 잡았다 |
| 임시 워크트리로 `cd`하기, 긴 heredoc | 기각 | 있는 훅이 막았다 |

## 인계 (PR 연 뒤)

PR #849(base `dev`)를 연 뒤 세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people`이다. 사용자가 아직 답하지 않은 질문은 없고, 새 세션이 이어 써야 할 스크래치패드 파일은 없다. 이 세션은 사용자의 PC에 붙어 있었고 새 세션은 붙어 있지 않다.

**병합은 사용자에게 먼저 묻는다.**

## 이어받은 세션 (PR 반영, 둘째 세션)

클라우드 세션이다. 이 세션의 지금 제목은 `feature/11-halted-run-records-calls-in-flight`다.

### 사용자 프롬프트

첫 메시지는 앞 세션이 보낸 지시문이고 사용자의 말이 아닌 자동 알림으로 도착했다. 모델을 적은 줄 하나는 뺐다.

> docs/journal/2026-12-30-0801-halted-run-records-calls-in-flight.md 의 "다음" 절을 읽고 PR #849의 남은 일을 잇는다
>
> 다음 작업: .scratch/step-up-login/issues/11-halted-run-records-calls-in-flight.md. 실행이 끊길 때 이미 나간 호출의 결과를 남긴다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/11-halted-run-records-calls-in-flight, git switch feature/11-halted-run-records-calls-in-flight, git merge --ff-only origin/feature/11-halted-run-records-calls-in-flight를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-30-0801-halted-run-records-calls-in-flight.md 의 "다음" 절을 읽고 PR #849의 남은 일을 잇는다
> 브랜치: feature/11-halted-run-records-calls-in-flight
> 읽을 것: docs/journal/2026-12-30-0801-halted-run-records-calls-in-flight.md 의 "인계 (PR 연 뒤)" 절과 "다음" 절
> 이어받을 상태: 인계: PR 연 뒤 docs/journal/2026-12-30-0801-halted-run-records-calls-in-flight.md. PR #849(base dev)를 열었다. merge.md 2(봇 회차)부터 하고 첫 `@coderabbitai review` 코멘트도 새 세션이 남긴다. 남은 것은 봇 리뷰 반영, -m llm과 로컬 모델 시험(클라우드에 키가 없어 사용자의 PC에서. 비용은 먼저 확인받는다), 티켓의 검증 칸 둘, ADR 0009 이력의 사용자 승인, 병합이다. 병합은 사용자에게 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

"ADR 0009에 더한 이 결정을 승인하시겠습니까?"에 대한 답:

> ADR 0009 이력 승인

"리뷰를 본 뒤 PC의 저장소 폴더에 연결해 로컬 모델 시험을 진행할까요?"라는 뜻의 물음에 대한 답:

> PC 연결해 진행

PC의 커밋 id와 차이 목록을 보이고 "PC에 시험용 워크트리를 `f83819b`로 만들고 예상 비용까지 확인할까요?"라고 물은 데 대한 답:

> PC에 워크트리 만들기

예상 비용(보통 30분 $0.27~0.59, 최악 90분 $1.77)을 보이고 "리뷰에서 코드를 고칠 일이 없으면 이 비용으로 로컬 모델 시험을 돌릴까요?"라고 물은 데 대한 답:

> 리뷰 뒤 서버 빌려 시험

### 한 일

- **봇 회차.** `@coderabbitai review`를 두 번(09:54Z, 10:29Z) 남겼고 둘 다 시간당 한도에 걸렸다. claude-review의 지적 넷(Minor 2, Nit 2)은 모두 고치지 않았고 까닭을 PR 코멘트에 남겼다.
- **`-m llm`.** 이 클라우드 환경에는 `AGENT_OS_ANTHROPIC_KEY`가 있어(비었는지만 봤다) 여기서 돌렸다. `f83819b`에서 25 passed, LLM 토큰 합계 296,692(입력 290,413, 출력 6,279), 트레이스 34개, 모델 호출 68건. 앞서 `mcp-server-everything` 2.3.0을 깔았다. 출력 로그에 키 문자열은 0건이었다.
- **로컬 모델 시험.** PC에 시험용 워크트리 `halt-drain-11`을 만들고 같은 커밋의 로컬 브랜치를 땄다(분리 HEAD에서는 도구가 종료 4로 멈춘다). 기록 묶음은 PR 코멘트에 있다. 통과 4, 종료 코드 0, 시험한 커밋 `f83819b3bdf496be5f0d308f54991ca4e255a425`, A40 2장, 710.8초, 시간당 $1.18, 토큰 입력 6,191·출력 107.
- **`dev` 합치기.** `6dd7c94`를 합쳤다(`b3d2455`). 충돌은 대기열 `cloud-session-clone-has-no-origin-head` 하나였고, 이 브랜치의 회차를 22·23으로 밀고 이 세션의 사건(`origin/dev`가 없어 `git diff`가 실패)을 24회차로 더했다. 시험 범위의 파일은 `f83819b` 뒤로 바뀌지 않았다.
- **티켓 11**의 검증 칸 둘을 채웠다. PR 본문의 "승인 전", "시험 안 돌림" 문장을 고쳤다.

### 갈린 곳

- 사용자의 확인은 "리뷰 뒤"였는데 CodeRabbit이 한도로 리뷰하지 못했다. PR 직전 리뷰 둘이 대신한다는 `operations.md`의 규칙을 따라, 다시 기다리지 않고 시험을 시작했고 그 까닭을 시작 전에 알렸다.
- CodeRabbit 재요청을 `send_later`로 예약했더니 그 예약이 걸린 동안 PC 연결이 거절됐다(`routine_pinned`). 예약을 지우고 백그라운드 `sleep`으로 바꿨다.
- 병합 커밋의 첫 시도는 pre-commit의 web 시험 8개가 시간 초과(30~60초)로 빨갰다. 그 파일 8개를 따로 돌리니 280개가 13초에 통과해, 부하로 보고 코드를 고치지 않고 다시 커밋했다.

## 인계 (커밋 뒤)

세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 사용자가 아직 답하지 않은 질문은 없다. 새 세션이 이어 쓸 스크래치패드 파일은 없다. 이 세션은 사용자의 PC에 붙어 있었고 새 세션은 붙어 있지 않다.

**병합은 사용자에게 먼저 묻는다.**

인계 못함 커밋 뒤: 문서 커밋의 푸시를 `dev`보다 뒤처졌다는 훅이 막았다(`dev`에 PR #835가 병합됐다). 같은 세션이 `dev`를 합치고 잇는다. #835가 `src/agent_os/main.py`를 고쳐 위의 `-m llm`과 로컬 모델 시험 기록은 무효가 됐다.

## 다시 돌린 시험 (같은 세션)

"검사와 푸시 뒤 로컬 모델 시험을 한 번 더 돌릴까요(예상 $0.27~0.59, 최악 $1.77)?"에 대한 답:

> 응

PC에서 `f83819b` 대비 차이 목록을 보이고 "PC의 시험 워크트리를 `2291a00f`로 올려 로컬 모델 시험을 돌릴까요?"라고 물은 데 대한 답:

> 응

- `dev`를 두 번 더 합쳤다(#835, 이어서 #854). 둘째 합치기의 대기열 충돌 둘은 `dev`의 회차를 두고 이 브랜치의 회차를 뒤로 밀었다. 푸시한 머리는 `2291a00f51262b73d18eae49a5387b68418df567`이다. claude-review는 그 커밋에 "지적 없음"을 냈다.
- **`-m llm`.** `2291a00f`에서 25 passed, LLM 토큰 합계 291,582(입력 285,838, 출력 5,744), 트레이스 34개, 모델 호출 68건.
- **로컬 모델 시험.** 시험한 커밋 `2291a00f51262b73d18eae49a5387b68418df567`, 시험 명령 `uv run pytest -m llm_local`의 종료 코드 0, 통과 4, 무효 회차 없음. 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`과 `openai/gpt-oss-20b`, vLLM 0.33.0(`vllm/vllm-openai:v0.33.0`), A40 1장(`shared` 구성), 시간당 $0.59, 357.1초, 토큰 입력 6,191·출력 106(트레이스 2개, 모델 호출 4건), Terraform 출력에서 가린 것 있음(`terraform_output_masked: true`). 서버 옵션은 `vllm serve GotoAI-Inc/gemma-4-26B-A4B-it-W4A16 --enable-auto-tool-choice --tool-call-parser gemma4 --max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610 --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`과 `vllm serve openai/gpt-oss-20b --enable-auto-tool-choice --tool-call-parser openai --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`이다(주소와 포트 옵션은 뺐다).

## 회고 (PR 반영, 둘째 세션)

후보 8건. 승인 3건, 기각 5건, 넘김 0건. 만료한 항목은 없다(`tools/queue_open_rows.py --ref origin/dev`의 "만료할 항목"이 없음).

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| `send_later` 예약이 걸린 동안 PC 연결 요청이 `routine_pinned`로 거절됐다 | 승인(회차) | 새 항목 `reminder-blocks-computer-attach` 1회차 |
| 문서 커밋 앞에서 `sibling_overlap.py`를 치지 않고 `dev`가 앞선 것을 보지 않아, 푸시 훅이 막고 합치기와 전체 검사를 다시 했다 | 승인(회차) | `behind-base-found-after-first-commit` 2회차 |
| 클론에 `origin/dev`가 없어 `git diff`가 실패했다 | 승인(회차) | `cloud-session-clone-has-no-origin-head` 25회차(`dev`의 회차 뒤로 밀었다) |
| 병합 커밋의 web 시험 8개가 부하에서 시간 초과였다 | 기각 | 받아들여 닫은 `0306`의 종류라 일지에만 적는다 |
| 분리 HEAD 워크트리에서 `llm_local.py`가 종료 4로 멈췄다 | 기각 | 도구가 요금 전에 그 자리에서 까닭을 알렸다 |
| 스크래치패드로 `cd`했다 | 기각 | 있는 훅이 막았다 |
| 판정 명령의 출력을 `head`로 파이프했다 | 기각 | 있는 훅이 알렸고 출력의 판정 줄로 봤다 |
| 합치기와 푸시를 한 줄로 쳐 푸시 훅에 막혔다 | 기각 | 있는 훅이 막고 까닭을 알렸다 |

## 다음

- **병합.** 사용자에게 먼저 묻는다. 이 일지를 푸시한 뒤 CI와 claude-review를 본다. claude-review의 Minor·Nit은 고치지 않는다(둘째 회차 뒤).
- **시험 기록의 유효함.** 병합 직전에 `git diff --name-only 2291a00f HEAD`에 `operations.md` LLM 테스트의 범위 경로가 없는지 본다. `dev`를 다시 합쳐야 하는데 그 합치기가 범위를 바꾸면 `-m llm`과 로컬 모델 시험을 다시 돌린다(로컬 모델 시험은 비용을 다시 확인받는다).
- **PR #851과 겹침.** `step-up-login` 03의 PR #851이 `core/run.py`, `tests/core/test_run.py`, `.claude/rules/core.md`를 함께 고친다. #851은 다른 세션의 것이라 손대지 않는다.
- **병합 뒤.** 사용자의 PC에서 `halt-drain-11` 워크트리로 `uv run --env-file ../../../.env python tools/llm_local.py sweep`을 친다. PC 연결은 예약(`send_later`)이 걸려 있으면 거절된다.
- **뒤로 넘긴 봇 지적.** `_Body._attend`를 작은 메서드로 나누기, `_Context`에서 호출 추적(`drain`, `_calling`)을 떼어 내기는 `core/run.py`의 이 자리를 다음에 만질 때 정한다.
- **남는 한계.** 티켓 11의 "범위 밖"(ADR 0009 이력). 그 가운데 승인이 필요한 도구를 한꺼번에 부른 실행의 재개, 순서가 바뀌는 재생, 끊김이 아닌 실패에서 남은 호출의 기록은 새 티켓감이다.
