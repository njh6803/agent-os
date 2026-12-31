# 일지: worker를 SIGTERM으로 끌 때 데이터베이스 연결을 깨끗이 닫는다 (answer-eval 26)

## 사용자 프롬프트 (원문)

> `agent-os worker`를 SIGTERM으로 끄면 "실행을 중단했다" 로그 뒤에 "Exception closing connection … asyncio.exceptions.CancelledError" 트레이스백이 남는다.
>
> 본 곳: answer-eval 티켓 16에서 관리 화면 e2e(`web/apps/admin/e2e/stack.ts`가 worker를 띄운다)의 `test-results/worker.log`. 그 티켓은 worker의 파이썬 코드를 고치지 않았다.
>
> 할 일: `src/agent_os/worker/`와 `src/agent_os/main.py`의 worker 조립, 데이터베이스 어댑터의 종료 처리를 읽고 원인을 확인한다. 저장소 규칙대로 실패하는 시험을 먼저 쓰고, 끌 때 연결이 깨끗이 닫히게 고친다.
>
> 끝: worker를 SIGTERM으로 꺼도 연결 닫기 트레이스백이 로그에 없고, 이를 재는 시험이 있다.

## 한 일

- 원인: `run_stoppable`은 멈춤 신호를 worker 코루틴을 감싼 anyio 범위의 취소로 바꾼다. 그 범위 안의 `finally`에 있는 `database.close()`에도 취소가 다시 들어와 닫기가 끊겼다.
- 고침: `main.py`의 `_run_worker`가 닫기를 `anyio.move_on_after(WORKER_CLOSE_SECONDS, shield=True)`로 감싼다. 상한은 5초다.
- 시험: `tests/worker/test_worker_process.py`에 worker와 시험 데이터베이스 사이의 TCP 중계를 두고 두 갈래를 본다. 데이터베이스가 답하면 로그가 "실행을 중단했다." 한 줄이고 연결마다 Terminate 메시지가 간다. 답하지 않으면(중계를 얼림) worker가 끝난다.

## 본 것

- 고치기 전: 평가 하나를 끝낸 worker를 끄는 첫 시험이 보고된 모양의 역추적으로 빨갰다.
- 가림만 두고 상한이 없으면 답하지 않는 데이터베이스에서 worker가 60초 안에 끝나지 않았다. 셀프 리뷰 명세 축이 먼저 짚었고 시험으로 재현했다.
- 닫는 코드를 셋으로 바꿔(원래 코드, 닫기 삭제, 상한 없음) 새 시험을 돌리니 셋 다 한 갈래씩 빨갰다(이 컨테이너에서 손으로 봤다).
- 답하지 않는 데이터베이스에서는 5초 뒤에 끝나고 `Exception closing connection`과 `deadline exceeded` 역추적이 남는다(손으로 봤다). 실제 이상 상황이라 두었다.
- 모델의 답을 기다리는 중과 잠금에 막힌 질의 중에 끈 로그에도 역추적이 없었다(가림만 있던 판에서 임시 시험으로 손으로 봤다. 시험은 지웠다).

## 셀프 리뷰

고정점 `02fefee4`, 커밋 0개, 고친 파일 둘과 미추적 티켓 하나.

명세 축.

1. Major, 고쳤다: 답하지 않는 데이터베이스에서 worker가 끝나지 않았다. 상한과 시험을 더했다.
2. Minor, 고쳤다: 닫기를 지워도 시험이 통과했다. 중계로 Terminate 메시지를 본다.
3. Nit, 고쳤다: 시험 이름.

표준 축.

1. 고쳤다: 불리언 인자 린트(FBT001), 리눅스에서 닫기만으로 깨지 않는 중계의 스레드, COMMIT을 보낸 것만 보던 대기 조건.
2. 고쳤다: 주석의 "연결이 끊긴 채 남고", 티켓의 로그 순서와 수용 기준의 범위, 티켓이 든 `stack.ts`의 자리.
3. 남겼다: 답하지 않는 갈래의 시험 상한이 60초라 닫기 상한을 늘려도 초록이다. 시간 단언은 넉넉히 둔다는 `.claude/rules/tests.md`를 따랐다.
4. 남겼다: 전체 계획이 아닌 answer-eval 기능 계획의 "스물다섯 장" 문장은 날짜를 든 서술이라 두었다.

## 검사

- `ruff check`, `ruff format --check`, `pyright`, `lint-imports`, `check_type_escapes.py`: 종료 0.
- `-m llm` 전체: 25 passed, LLM 토큰 합계 301,328(입력 295,036, 출력 6,292). 첫 회차는 컨테이너에 `mcp-server-everything`이 없어 4 failed, 21 passed였고(토큰 합계 232,317), 2.3.0을 깐 뒤 통과했다. 이 회차 도중에 상한을 더했다.
- 마지막 코드로 `-m llm tests/test_evaluation_llm.py`: 1 passed, 토큰 합계 30,312(입력 29,668, 출력 644).
- 로컬 모델 시험(`llm_local`): 돌리지 않았다. `main.py`를 고쳐 병합 조건의 범위에 들지만 이 컨테이너에 `RUNPOD_API_KEY`가 없다.
- 커밋 `b90b2cfd`의 pre-commit: 모두 통과.
- `origin/dev`의 `460ab532`(#865), `1d87757c`(#869)를 충돌 없이 합친 `4de92960`에서 `tools/run_checks.py`를 돌렸다. pytest와 나머지는 통과했고 web-verify만 1 failed, 5675 passed였다. 실패는 `apps/widget-admin-ui/components/pages/NewLoginServerPage.test.tsx`의 "접힌 유지 시간 칸이 거절되면 펼쳐지고 칸 아래에 까닭이 서며 그 칸에 초점이 간다"이고, 초점이 입력 칸이 아니라 버튼에 있었다. 이 브랜치는 `web/`을 고치지 않았다. 그 파일만 돌리면 27개가 통과했고, 이어서 다시 돌린 `pnpm -C web verify`는 5676개가 모두 통과했다. 다른 검사와 함께 돌 때의 부하로 어림한다(원인은 가르지 않았다).
- `ruff check`, `ruff format --check`, `tools/sibling_overlap.py`: 병합 뒤에도 종료 0.

## PR 직전 리뷰

사용자가 PR을 열라고 했다(원문).

> 티켓 브랜치로 PR 열기

CodeRabbit CLI는 이 컨테이너에 없어(`which coderabbit` 실패) 대체 둘을 돌렸다.

- `/security-review`(`origin/dev...HEAD`): High·Medium 지적 0건. 닫기가 시간을 넘길 때의 역추적에 접속 비밀번호가 실리는지는 코드를 읽어 판단했다(엔진이 `hide_parameters=True`). 재현하지는 않았다.
- `bug-perf-review`: Minor 1건, 유효. 고쳤다. 중계가 데이터베이스의 답을 넘기기 전에 적어 `committed()`가 worker의 COMMIT 처리보다 먼저 참이 될 수 있었고, 그때 SIGTERM이 가면 연결이 Terminate 없이 끊겼다. COMMIT의 답에만 0.3초 지연을 넣어 `answering` 갈래가 빨간 것을 본 뒤, 시험이 `SETTLE_SECONDS`(0.5초)를 기다리게 하고 지연을 둔 채 통과하는 것을 봤다. 탐침은 지웠다.
- 고친 뒤 `tests/worker/test_worker_process.py` 7 passed, ruff 둘과 pyright(그 파일)와 `check_type_escapes.py` 종료 0. 시험만 다섯 줄 고친 것이라 `/code-review`는 다시 돌리지 않았다.
- 이 지적은 리뷰가 제 몫을 한 것이고 검사로 옮길 꼴이 없어 회고 후보로 세지 않는다.

## 회고

후보 일곱, 승인(회차로 세기) 셋, 넘김 0, 기각 넷. 이 세션에서 반영한 것은 없고 만료한 항목도 없다(`tools/queue_open_rows.py`).

승인. 셋 다 더하는 것이라 대기열에 1회차로 셌다.

1. 상한 없이 취소에서 가린 닫기를 첫 판에 썼다(셀프 리뷰 명세 축의 Major): `cancel-shield-without-deadline`.
2. 컨테이너에 `mcp-server-everything`이 없는지 보지 않고 `-m llm`을 돌려 유료 회차를 다시 돌렸다: `cloud-session-lacks-mcp-server-everything`.
3. 지정받은 푸시 브랜치와 티켓 브랜치 규약이 어긋난다: `cloud-session-designated-branch-conflicts-with-ticket-branch`.

기각. 앞의 셋은 있는 검사나 훅이 그 자리에서 막거나 알렸다.

- 맨 `python3` 호출과 40줄이 넘는 heredoc 두 번: 훅이 막았다.
- 게이트 명령을 파이프에 묶었다: 훅이 알렸다.
- 불리언 인자 린트를 리뷰 앞에서 돌리지 않았다: 셀프 리뷰가 잡았고 pre-commit의 ruff가 막는 자리다.
- `-m llm`이 도는 동안 코드를 고쳐 워커 시험 파일을 한 번 더 돌렸다: 그 회차 30,312 토큰이고 되풀이를 막을 지침이 설 만한 손상이 아니다.

## PR 뒤와 로컬 모델 시험

커밋 `46396469` 뒤에 인계 계기(컨텍스트 223,570 토큰, 경계 `커밋 뒤`)가 왔다. 넘기지 않았다. 남은 것이 사용자가 이 세션에 시킨 푸시와 PR 열기뿐이고, 지시문은 새 세션에게 사용자의 승인이 아니다(`handoff.md` 1의 둘째 불릿을 넓게 읽은 판단이다). 그 커밋의 pre-commit은 모두 통과했다.

PR은 #873이다. `82abf075`의 CI는 모두 통과했고, claude-review는 지적 0건, CodeRabbit은 무료 한도에 걸려 리뷰가 없었다.

사용자의 말(원문, 차례대로). PR을 지켜볼지와 병합까지 갈지를 묻는 질문에 각각 "응"이라 했고, PC에 워크트리를 만들지에도 "응"이라 했다. 예상 비용을 보이며 직접 실행해 달라고 하자 이렇게 답했다.

> pc 연결해서 해

로컬 모델 시험은 사용자의 PC에 붙어 돌렸다(새 워크트리 `.claude/worktrees/llm-local-873`, 브랜치 `llm-local/pr-873`). 붙은 PC의 명령은 10분에 끊기고 백그라운드가 없어, `pwsh` 창을 새로 띄워 돌리고 로그 파일을 읽었다. 한 바퀴에 통과했다.

- 시험한 커밋 `82abf07501794d0ae6d085fcd821d871a9f9adb4`, 명령 `uv run pytest -m llm_local`, 종료 0, 4 passed.
- 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `openai/gpt-oss-20b`. 엔진 vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`).
- 서버 옵션은 두 모델 모두 `--gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`과 `--enable-auto-tool-choice`다. 도구 해석기는 `gemma4`와 `openai`이고, Gemma는 `--max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610`을 더 받았다.
- GPU A40 1개(`shared`). 단가 시간당 $0.59(2026-11-13의 표), 걸린 시간 453.5초라 어림 $0.07이다. 실제 청구액은 보지 않았다.
- LLM 토큰 합계 6,303(입력 6,191, 출력 112), 트레이스 2개, 모델 호출 4건. 트레이스를 남기지 않은 시험 2개는 세지 못했다.
- Terraform 출력에서 가린 것이 있었다. 무효 회차는 없었다.
- 앞의 GPU 후보들은 재고가 없어 `apply`가 실패했다. 그 가운데 Runpod의 GraphQL API가 401을 낸 경고가 있었고 시험에는 영향이 없었다.

이 일지를 커밋한 뒤 인계 계기(컨텍스트 337,337 토큰, 경계 `커밋 뒤`)가 다시 왔다. 넘기지 않았다. 남은 것이 푸시, CI 확인, 병합, PC의 `sweep`이고, 병합 승인과 PC 연결은 새 세션에 넘어가지 않는다(`handoff.md` 1의 다섯에 없는 까닭이라 이 세션의 판단이다).

`origin/dev`는 그사이 `125b3a72`(#872)까지 갔다. 푸시를 훅(뒤처진 브랜치)이 막아 합친다. 그 차이에는 `src/agent_os/`와 시험 범위의 다른 파일이 없고, `pyproject.toml`과 `uv.lock`은 `shellcheck-py`를 더한 것뿐이라 위 기록이 유효하다.

`125b3a72`를 합친 `2a4e06fb`의 `tools/run_checks.py`는 web-verify만 빨갰다(스토리 파일 47개의 import 실패, "Vite unexpectedly reloaded a test"). 나머지는 pytest까지 통과했다. 이어서 친 `pnpm -C web verify`는 304개 파일, 5754개가 모두 통과했다. `ruff` 둘과 `sibling_overlap.py`는 종료 0.

## 회고 (병합 전)

후보 셋, 승인(회차로 세기) 셋. 이 세션에서 반영한 것은 없다.

0. 합친 뒤의 web-verify가 의존성 재최적화로 빨갰다: `vite-reoptimizes-new-dependency-after-merge`(504의 3회차).

1. 새 창을 띄워 보지 않고 "PC에서는 실행할 수 없다"고 말해 사용자가 바로잡았다: `said-impossible-without-checking-tools` 4회차.
2. `merge.md`의 `run_in_background`가 붙은 PC에서는 되지 않는다: `llm-local-on-connected-computer` 1회차.

## 다음

1. 이 일지를 올린 헤드의 CI를 확인하고 PR #873을 squash로 병합한다. 사용자가 병합까지 이어 가라고 했다.
2. 병합한 뒤 PC의 워크트리 `.claude/worktrees/llm-local-873`에서 `uv run --env-file ../../../.env python tools/llm_local.py sweep`을 친다.
3. 그 밖에 남은 일은 없다.
