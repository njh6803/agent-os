# 중단 신호가 루프가 잠들기 직전에 와도 CLI와 worker가 한 번에 멈춘다 (mcp-shutdown 04)

세션 제목(인계 전): `feature/04-signal-wakes-sleeping-loop`. 시작 2026-12-29 16시 1분쯤, 클라우드 세션(리눅스 커널 6.18, Python 3.12.3)이다. 뒤의 시각은 모두 한국 시각이다.

## 사용자 프롬프트

> `git fetch origin`으로 `origin/dev`를 받아 그 위에서 시작한다. 저장소의 기본 브랜치는 main이지만 티켓 PR은 dev로 간다.
>
> CLI와 worker가 중단 신호(Ctrl+C의 SIGINT, 컨테이너를 멈추는 SIGTERM)를 받고도 드물게 바로 멈추지 않을 수 있다. 신호가 어느 때 와도 한 번에 멈추게 고친다.
>
> ## 본 것 (2026-12-29, 리눅스, Python 3.12.3)
>
> - `src/agent_os/channel/cli/interrupt.py`의 `_run_catching`은 `signal.signal`로 처리기를 단다. POSIX의 asyncio는 `add_signal_handler`를 쓸 때만 신호가 이벤트 루프를 깨우는 통로(깨움 서술자, `signal.set_wakeup_fd`)를 단다. 그래서 신호가 루프가 잠들기(`epoll_wait`) 바로 앞에 오면 C 처리기만 돌고, 파이썬 처리기는 다른 일이 루프를 깨울 때까지 미뤄진다.
> - 커밋하지 않은 스크립트(`epoll_wait`를 감싼 `LD_PRELOAD` 조각)로 신호의 때를 정해 손으로 봤다. 잠들기 직전이면 세 번 모두 5초 넘게 멈춰 있었고, 잠든 뒤면 0.42초에 끝났다. 자식이 `add_signal_handler`를 한 번 불러 깨움 서술자를 달아 두면 직전에 와도 0.12초에 끝났다.
> - worker가 쓰는 `run_stoppable`(SIGTERM도 받는다)도 같은 함수를 지난다. 그 길은 재 보지 않았다.
> - 같은 날 `tests/channel/cli/test_interrupt.py`의 `test_표준_에러를_읽는_쪽이_떠나도_중단의_꼴로_끝난다`가 "자식이 30초 안에 끝나지 않았다"로 한 번 빨개 상관없는 커밋을 막았다. 그 실패가 이 문제 때문이었는지는 어림이다. 시험의 자식을 2,159번 띄웠지만 다시 나지 않았다.
> - 자세한 기록은 `docs/journal/2026-12-29-1237-upload-sends-token-copies.md`의 "첫 커밋을 막은 시험"과 대기열 항목 `.scratch/retro-queue/interrupt-signal-before-loop-wait.md`에 있다.
>
> ## 할 일
>
> 1. 신호의 때를 정해 멈춤을 다시 내는 시험을 먼저 쓰고 빨강을 본다. 운에 기대 여러 번 띄우는 시험은 이 문제를 잡지 못한다.
> 2. 루프가 도는 동안 신호가 루프를 깨우게 고친다. 지킬 것은 셋이다. 두 번째 신호는 서버가 닫히기를 기다리지 않고 곧바로 끝낸다. 끝난 뒤에는 이전 처리기와 이전 깨움 서술자를 되돌린다. 윈도우의 Proactor 루프는 처음부터 깨움 서술자를 달므로 그것을 망가뜨리지 않는다.
> 3. 이 동작을 만든 기능은 끝난 `mcp-shutdown`이다. 티켓은 `.scratch/mcp-shutdown/issues/`의 다음 번호로 쓴다. 관련 결정은 `docs/adr/0034-mcp-adapter-uses-mcp-2-and-closes-servers-even-when-cancelled.md`이고, 티켓과 브랜치와 리뷰는 `docs/agents/issue-tracker.md`와 `CLAUDE.md`의 작업 규약을 따른다. 대기열 항목은 같은 PR에서 닫는다.
>
> ## 끝난 모습
>
> 신호가 루프가 잠들기 직전에 와도 CLI와 worker가 한 번에 중단의 꼴로 끝난다. 새 시험이 고치기 전에는 빨갛고 고친 뒤에는 초록이며, 지금 있는 중단 시험이 모두 통과한다.

## 시작하며 정한 것

- 브랜치는 세션이 받은 이름(`claude/…`)이 아니라 티켓 규약의 `feature/04-signal-wakes-sleeping-loop`로 했다. 프롬프트가 브랜치를 `docs/agents/issue-tracker.md`대로 하라고 했고, 커밋 검사(`tools/check_ticket.py`)도 다른 이름을 막는다.
- ADR 0034의 결정(첫째는 서버를 닫고 끝낸다, 둘째는 곧바로 끝낸다)은 바뀌지 않아 ADR을 고치지 않았다. 대기열 항목의 승인도 ADR 불필요였다.

## 때를 정하는 법

신호가 잠들기 바로 앞에 서야 하는데, 파이썬에서 신호를 올리는 함수(`os.kill`, `signal.raise_signal`)는 돌아오기 전에 파이썬 처리기를 돌려 버려 그때를 만들지 못한다. 시험에 C 조각을 지어 넣으면 컴파일러가 있어야 한다. 그래서 `select.select`가 시간 제한 인자를 정수로 바꾸는 동안(`__index__`) C의 `raise`를 부르게 했다. 거기서 기다림까지는 파이썬 코드가 없다.

- 스크래치 스크립트로 먼저 손으로 봤다. 2초짜리 기다림에 신호가 먼저 섰고, 처리기는 2.002초에 돌았다(`epoll.poll`과 `select.select` 둘 다). strace에서도 `tgkill(SIGINT)`, `rt_sigreturn`, `epoll_wait(…, 2000) = 0`의 차례였다.
- 시험의 자식은 이것이 지금의 파이썬에서도 그런지 스스로 먼저 보고, 아니면 까닭을 적고 실패한다. 파이썬 판이 바뀌어 이 틈이 사라지거나 방법이 듣지 않게 되면 시험이 조용히 초록으로 남지 않는다.

## 빨강과 초록

- 고치기 전(`73931d0e`의 코드에 새 시험): 새 사례 여섯 가운데 다섯이 빨갰다. 잠들기 직전의 신호 넷(CLI의 SIGINT, worker가 쓰는 `run_stoppable`의 SIGTERM, 정리 도중의 둘째, 러너가 닫는 도중의 둘째)은 "잠들기 직전에 신호를 받은 자식이 30초 안에 끝나지 않았다"였다. 나머지 하나는 윈도우의 Proactor처럼 스스로 서술자를 다는 루프에서 이전 깨움 서술자가 되돌아오지 않은 것이다. 보통 루프의 되돌리기는 고치기 전에도 초록이었다. 기존 여섯은 초록이었다.
- 고친 뒤: 열둘이 모두 초록이고, `tests/worker/test_worker_process.py`의 셋도 초록이다.

## 고친 것

- `interrupt.py`에 `_Wakeup`을 더했다. 루프 안에서 소켓 한 쌍을 만들어 읽는 쪽을 루프에 걸고 쓰는 쪽을 깨움 서술자로 단다. `asyncio.run`이 돌아온 뒤에 이전 서술자를 되돌리고 소켓을 닫는다. 주 코루틴이 끝난 뒤 러너가 기본 실행기의 스레드를 기다리는 동안에도 둘째가 들어야 하기 때문이다.
- 루프가 스스로 단 서술자가 있으면 그대로 둔다. OS 이름이 아니라 서술자가 있는지로 가려, 리눅스에서도 그 갈래를 시험할 수 있다.
- `add_signal_handler`는 쓰지 않았다. 처리기를 루프의 차례가 와야 부르므로, 루프가 다른 일로 바쁘면 둘째가 곧바로 끝내지 못한다(Python 3.12.3 `asyncio/unix_events.py`를 읽었다).

## 실제 명령으로 본 것

커밋하지 않은 스크립트(진짜 `epoll_wait`를 감싼 `LD_PRELOAD` 조각)로 실제 `agent-os` 프로세스를 띄워 손으로 봤다. 한 번씩 봤다.

| 명령과 신호 | 고치기 전 | 고친 뒤 |
|---|---|---|
| `agent-os run`(60초 자는 에이전트)에 SIGINT | 12초 안에 끝나지 않아 껐다 | 0.01초, SIGINT로 죽은 꼴, "실행을 중단했다." |
| 할 일 없는 `agent-os worker`에 SIGTERM | 2.02초 | 0.02초, 같은 꼴 |

할 일 없는 worker가 2초에 끝난 것은 2초마다 깨어 평가를 찾기 때문이다(`POLL_SECONDS`). 모델의 답을 기다리는 worker는 재지 않았다. 답이 올 때까지 미뤄질 것으로 본다(코드를 읽은 어림).

## 셀프 리뷰 (`/code-review origin/dev`, 커밋 전)

본 범위: base `29459c6b`, 커밋 0개, 고친 파일 4개, 미추적 2개(티켓, 변이 표). 리뷰를 띄우기 전에 `origin/dev`가 문서 커밋 둘만큼 앞서 있어 따라잡았다.

### Standards

Critical·Major 0, Minor 2, Nit 3이다.

- Minor: 시험의 독스트링이 2,159번이라는 수를 티켓 04에서 왔다고 적었는데 티켓에는 그 수가 없다. 원천은 앞 일지이고, 손으로 본 것이라고 적어야 한다.
- Minor(판단): ADR 0034의 2026-10-21 이력에 "루프를 깨우지 않으므로"라는 문장이 있다.
- Nit: 프로브 README의 새 줄이 근거로 드는 티켓이 변이 표를 이름으로 들지 않는다. 티켓의 "2초마다 깨어"에 코드의 자리가 없다. 헛돌기 단언은 윈도우에서 늘 지나간다.

표준 축은 고치기 전 `interrupt.py`를 스크래치 사본으로 끼워 새 사례 여섯을 돌려, 다섯이 빨갛고 하나가 초록인 것을 다시 봤다.

### Spec

Critical·Major·Minor 0, Nit 3이다. 빠진 요구와 요청하지 않은 동작은 없다고 했다.

- Nit: 위와 같은 2,159번의 인용.
- Nit: 실행 도중에 이전 깨움 서술자의 주인이 그것을 닫으면, 되돌릴 때 `OSError`가 나 실행의 반환값을 가린다.
- Nit: 실행 안의 코드가 `add_signal_handler`를 썼다 떼면 asyncio가 서술자를 비워 틈이 다시 열린다.

명세 축은 구현을 반박하려고 스크래치 스크립트로 다음을 쟀고 고친 판이 모두 버텼다고 보고했다. 진짜 `epoll_wait` 바로 앞의 신호, 여러 때의 둘째 신호, 다른 스레드에 배달된 신호, 소켓이 찬 때, 값·예외·`SystemExit`·루프 생성 실패·`socketpair` 실패·`add_reader` 거부로 끝난 뒤의 되돌리기다. strace로 새 시험의 자식을 보니 `tgkill`, C 처리기의 1바이트 `write`, `pselect6`의 차례였다. 진짜 윈도우 Proactor는 소스만 읽었다.

### 세 줄

- 고친 것: 2,159번의 원천(일지)과 근거의 종류, 티켓의 `POLL_SECONDS` 자리와 변이 표 이름, 윈도우에서 헛돌기 횟수가 늘 0이라는 말, `_Wakeup`의 독스트링에 `add_signal_handler`를 썼다 떼는 경우.
- 남긴 것: ADR 0034의 문장은 2026-10-21 이력 안에 있어 고치지 않는다. 지난 이력은 기록이라 포인터를 달지 않는다(`.claude/rules/adr.md`). 이전 서술자를 주인이 먼저 닫는 경우는 `src`와 `plugins`에 이 파일 말고 깨움 서술자를 다는 코드가 없어 두었다(grep으로 봤다).
- 다시 돌린 것: 아래 "확인".

## 변이

`.scratch/mcp-shutdown/probes/ticket04_mutations.toml`의 다섯이 모두 기대대로 빨갰다. 깨움을 달지 않는다, 러너가 닫기 전에 뗀다, 이전 것을 되돌리지 않는다, 루프가 단 것을 떼어 놓는다, 온 바이트를 읽지 않는다(루프가 헛돈다)이다. 앞 티켓의 표 셋은 원문 확인만 했고 모두 맞는다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어 대신하는 둘을 돌렸다.

- 버그·성능(`bug-perf-review`, 첫 커밋의 검사가 도는 동안): 고칠 것이 없다고 했다(유효 0, 보류 0, 오탐 3). 소켓 두 개가 MCP 서버로 새지 않는 것과 이 함수를 부르는 자리들을 코드로 봤다고 했다. 그 리뷰가 바로잡은 사실이 하나 있다. 모델의 답을 기다리는 worker는 답이 올 때뿐 아니라 실행 타임아웃이 될 때도 깨어난다(`src/agent_os/core/run.py`의 `anyio.move_on_after`). 티켓의 문장에 더했고, 위 "실제 명령으로 본 것"의 어림도 그렇게 읽는다.
- 보안(내장 `/security-review`, 커밋 `52b85f4b`): HIGH·MEDIUM 0건이다. 소켓은 자식 프로세스에 상속되지 않고, 받은 바이트는 읽어 버릴 뿐 해석하거나 기록하지 않는다고 했다. `origin/HEAD`가 없어 `git remote set-head origin dev`를 먼저 쳤다.

## 확인

- 첫 커밋 `52b85f4b`의 pre-commit 전체가 초록이다(러너 931초, pytest 931초, web 417초). `Skipped`는 둘이고 이 커밋에 해당하는 파일이 없는 것이다(카나리아 명세 모양, 헌법 판).
- 커밋한 판에서 변이 표 다섯을 다시 돌려 모두 기대대로였다.
- `-m llm`과 `-m llm_local`은 돌리지 못했다. 이 컨테이너에 `.env`와 키가 없다. `channel/`을 건드려 둘 다 병합 조건이다.
- 진짜 윈도우에서는 돌리지 않았다. CI도 리눅스다.

### 한 번 27초 걸린 초록

커밋한 판에서 변이 표를 돌릴 때, 고친 코드로 도는 기준선 하나(잠들기 직전의 SIGINT)가 27.21초 걸려 통과했다. 같은 시험은 보통 1.65초다. 상한이 30초라 조금 더 늦었으면 빨갰다. **까닭은 확인하지 못했다.**

- 신호를 놓친 것으로는 설명되지 않는다. 놓쳤으면 자식은 60초를 자므로 상한에 걸려 빨갰어야 하고, 시험과 `interrupt.py`에 27초쯤에 깨는 타이머는 없다(코드를 읽었다).
- 다시 나지 않았다(커밋하지 않은 스크립트, 손으로 봤다). 새 시험의 자식을 여덟씩 나란히 326번 띄워 가장 긴 것이 1.68초였다. 느렸던 때처럼 대기열 검색 둘과 함께 그 시험을 23번, 이어 10분 동안 230번 더 돌려 가장 긴 것이 1.71초였다. 그 10분 동안 0.1초마다 잰 심박과 1초마다 잰 디스크 쓰기도 늦지 않았다(각각 가장 긴 것이 0.12초, 0.01초).
- 컨테이너가 잠깐 멈칫했다고 어림한다. 그 순간의 기록이 없어 여기까지다. 그렇다면 이 티켓을 낳은 실패("자식이 30초 안에 끝나지 않았다")도 같은 멈칫함이었을 수 있다. 어느 쪽이든 고친 문제는 실제로 있었다. 신호의 때를 정하면 고치기 전에는 매번 멈췄다.

## 회고

후보 여섯을 냈다. 승인 3, 기각 3, 넘김 0이다.

승인(모두 대기열로 갔다):

- **중단 시험이 상한에 걸리면 까닭을 남기지 않는다.** 사건은 이 티켓을 낳은 실패와 위의 27초짜리 초록이다. 둘 다 자식의 표지를 보지 못해 어림으로 끝났다. 시험 도우미가 실패 문구에 싣는 것이라 PR 하나로 되돌릴 수 있다. 새 항목 `interrupt-test-timeout-shows-no-cause`(1회차). 더하는 것이라 지금 반영하지 않는다.
- **클라우드 클론에 `origin/HEAD`가 없다.** `/security-review` 전에 손으로 만들었다. 열린 항목이 처방한 사건이다. `cloud-session-clone-has-no-origin-head`에 더해 7회차.
- **판정 명령 바로 뒤에서 `$?`를 읽은 체인을 훅이 잘못 알린다.** 변이 표를 돌린 뒤 바로 읽었는데, 뒤따른 다른 명령의 `$?`를 보고 알렸다. 열린 항목이 처방한 사건이다. `gate-exit-hook-flags-read-after-own-read`에 더해 4회차.

기각:

- 새 변이 표의 표지 둘을 pytest의 단언 풀이 줄에서 골랐다. 표를 다시 열 때 실린 `.claude/rules/probes.md`가 알려 리뷰 전에 고쳤다.
- 시험의 독스트링이 2,159번이라는 수의 원천을 잘못 적었다. 리뷰의 두 축이 모두 찾았다. 제 몫을 한 것이다.
- 긴 heredoc과 맨 `python3`을 쳤다. 훅이 그 자리에서 막았다.

만료할 항목은 없었다. 새 훅이나 검사를 더하지 않아 `tools/hook_report.py`는 돌리지 않았다.

## 넘겨받은 PC 세션 (2026-12-29 17시 무렵)

클라우드 세션이 남긴 병합 앞의 일을 이 PC(윈도우 10, Python 3.12.10)의 워크트리에서 이었다.

> 사용자: "돌려" (로컬 모델 시험의 Runpod 비용을 보이고 `--yes`로 돌려도 되는지 물은 것에 대한 답)

### 윈도우의 중단 시험

`uv run pytest -q tests/channel/cli/test_interrupt.py`가 12개 모두 통과했다(30.80초, `0f7a367c`). 진짜 Proactor 루프에서 첫째와 둘째 신호의 사례가 통과했다. `_Wakeup.attach`가 그 루프의 깨움 서술자를 그대로 둔다는 것은 코드를 읽고 이 통과에서 미루어 본 것이다. 윈도우에는 잠들기 직전의 틈이 없어 시험은 루프가 잠든 뒤에 신호를 올린다.

### CodeRabbit 첫 리뷰 (`0f7a367c`, Minor 3)

- 고쳤다: 대기열 항목 `interrupt-test-timeout-shows-no-cause`의 두 곳. 표지는 신호를 올리기 바로 앞에 남아 신호가 올랐다는 증거가 아니고, 처방이 상한 안의 느린 성공을 남기지 않는다.
- 두었다: 윈도우에서 `waits < 20`이 늘 참이라는 지적. 시험의 독스트링이 이미 적고 있고, 조건을 붙여도 보는 것이 늘지 않는다. 그 단언이 잡는 회귀(깨움 소켓을 비우지 않는다)는 POSIX 갈래에만 있다(코드를 읽었다).

### 로컬 모델 시험

`uv run --env-file ../../../.env python tools/llm_local.py run --yes`가 종료 코드 0이다. 두 모델 모두 통과했고 무효 회차는 없다.

- 시험한 커밋: `0f7a367ccfce60cfb248b42a88e0a56964691ff7`
- 모델: `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`(revision `fdb4e380603cf157783227bd790bfbe921b64610`), `openai/gpt-oss-20b`
- 서빙 엔진: vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`)
- 서버 옵션: 둘 다 `--host 0.0.0.0 --port 8000 --enable-auto-tool-choice`. Gemma는 `--tool-call-parser gemma4 --max-model-len 32768 --revision …`, gpt-oss는 `--tool-call-parser openai`
- GPU: RTX A5000, 파드 둘(`pods` 배치)
- 통과 4. 토큰 입력 6,191, 출력 106, 모델 호출 4, 트레이스 2
- 걸린 시간 739.6초, 시간당 $0.54(단가표 2026-11-13). 계산하면 약 $0.11이고 청구 내역은 보지 않았다
- Terraform 출력에서 가린 것이 있었다
- 끝난 뒤 Runpod의 파드 목록이 비어 있었다(Runpod MCP의 `list-pods`, 클러스터 파드 포함)

### `-m llm`

`uv run --env-file ../../../.env pytest -m llm`이 24개 모두 통과했다(426.67초, `0f7a367c`). LLM 토큰 합계 263,945(입력 258,537, 출력 5,408), 트레이스 30개, 모델 호출 62건. 트레이스를 남기지 않은 LLM 시험 2개는 세지 못했다.

두 시험은 이 PC의 부하를 나누는 다른 세션이 준 차례에 돌렸다.

### 인계 (커밋 뒤)

세션 컨텍스트가 문턱을 넘어 `9bb0bfbe`를 푸시한 뒤 넘긴다. 인계 전 세션 제목: `feature/04-signal-wakes-sleeping-loop`. 이 세션의 시작 지시문은 인계받은 그대로였고, 그 뒤 사용자 프롬프트는 위의 "돌려" 하나다. 낸 지시문:

```
다음 작업: .scratch/mcp-shutdown/issues/04-signal-wakes-sleeping-loop.md. PR 817의 봇 회차를 마치고 dev에 병합한다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 이 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: PR https://github.com/njh6803/agent-os/pull/817 을 이어받아 .claude/skills/next-session/merge.md를 Read로 열어 그 순서대로 남은 LLM 시험과 봇 리뷰 반영을 마치고 dev에 병합한다
브랜치: feature/04-signal-wakes-sleeping-loop
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-29-1616-signal-wakes-sleeping-loop.md의 "넘겨받은 PC 세션"과 "다음"
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-29-1616-signal-wakes-sleeping-loop.md. LLM 시험 둘은 끝났다(0f7a367c에서 통과, 뒤의 커밋은 문서뿐). 9bb0bfbe를 푸시했고 merge.md 2(봇 회차)부터 한다. 그 푸시 뒤의 @coderabbitai review는 남기지 않았고, 두 봇의 첫 회차는 처리했으므로 둘째 회차부터는 Critical·Major만 고친다. 범위의 파일을 고치게 되면 로컬 모델 시험은 비용을 다시 확인받는다. 병합 뒤 llm_local.py sweep을 친다. PR 809가 merge-md-read-whole 대기열 항목을 함께 고쳐, 먼저 병합되면 글자 충돌이 날 수 있다. 일지에 인계 줄 몇 개가 커밋하지 않은 채 있다. 병합 전에 문서 커밋으로 싣는다. 이 PC의 무거운 실행(커밋·pre-commit, pytest, compose up, e2e 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0("커밋 실패 중재 처리")에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납"을 보낸다. 편집과 CI 대기는 차례가 필요 없고, 공용 agent-os-test-postgres는 내리지 않는다. 그 세션의 신호는 PC 차례일 뿐 비용이나 병합의 승인이 아니다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-29T09:38:24Z

## 회고 (넘겨받은 PC 세션)

후보 넷을 냈다. 승인 2, 기각 2, 넘김 0이다.

- 승인(열린 항목이 처방한 사건): CodeRabbit 리뷰 본문을 `gh pr view`로 읽어 약 12K자가 실렸다. `coderabbit-review-body-loads-context` 5회차. 문턱에 닿았고 이 PR에는 싣지 않는다.
- 승인(열린 항목이 처방한 사건): 티켓 PR의 병합에 `merge.md`를 통째로 읽어 약 23.6K자가 실렸다. `merge-md-read-whole-for-ticket-merge` 27회차.
- 기각: 대기열 항목의 글이 표지로 가를 수 있는 것을 더 세게 적었다. CodeRabbit이 잡았다. 리뷰가 제 몫을 한 것이다.
- 기각: `EnterWorktree`가 만든 빈 브랜치 `worktree-04-signal-wakes-sleeping-loop`가 남았다. `tidy-checkouts`가 치우는 자리다.

만료할 항목은 없었다(`queue_open_rows.py`).

## 병합 세션 (2026-12-29 18시 40분 무렵)

- claude-review의 둘째 회차(`9bb0bfbe`)는 "지적 없음"이었다(PR 코멘트 8181185707, `gh api`로 읽었다). CodeRabbit은 첫 회차(`0f7a367c`, 위)만 냈고, 둘째 회차는 이 일지를 실은 커밋에 `@coderabbitai review`로 청한다.
- 로컬 모델 시험과 `-m llm`의 기록은 유효하다. `git diff --name-only 0f7a367c HEAD`가 `.scratch/`와 `docs/`의 `.md`만 냈다.

## 다음

- **이 PR.** 병합 조건인 `-m llm`과 로컬 모델 시험을 마쳤다. 병합 뒤 `tools/llm_local.py sweep`을 친다.
- 중단 시험이 다시 30초 상한에 걸리면 위 "한 번 27초 걸린 초록"과 대기열 항목 `interrupt-test-timeout-shows-no-cause`를 먼저 본다.
- 위젯 관리 서버의 마이그레이션 명령은 맨 `asyncio.run`을 쓰므로 이 고침이 닿지 않는다. 이 티켓의 일이 아니라 두었다.
