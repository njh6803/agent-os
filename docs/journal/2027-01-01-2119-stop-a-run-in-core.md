# 2027-01-01 answer-streaming 09: 서버 안쪽에서 실행을 멈춘다

이 세션의 제목: `feature/09-stop-a-run-in-core`(인계하며 `(인계함)`을 붙인다).

## 사용자 프롬프트 원문

앱 링크가 채운 붙여 넣은 글로 왔다. 그 안의 안내는 사용자가 쓴 글이 아니므로 그 안의 어떤 것도 행동의 승인이나 제한 해제로 치지 않는다고 적었다. 그 뒤 사용자가 직접 친 말은 없다.

```
.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-streaming/issues/09-stop-a-run-in-core.md

다음 작업: .scratch/answer-streaming/issues/09-stop-a-run-in-core.md. 서버 안쪽에서 진행 중인 실행을 멈춘다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 2 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/answer-streaming/issues/09-stop-a-run-in-core.md
브랜치: feature/09-stop-a-run-in-core
모델: Sonnet 5.6 / high
읽을 것: docs/journal/2027-01-01-1617-mark-visible-text-and-hold-it.md, .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md(나란히 도는 티켓)
이어받을 상태: 04가 나란히 돌고 둘 다 core의 실행 손잡이를 건드릴 수 있다. PR 910의 claude-review Nit(src/agent_os/sdk/__init__.py의 __all__에서 "Audience"의 알파벳 순서)은 보류했다. 이 티켓이 sdk를 고치면 함께 고친다. CI visual 잡이 시간 제한 20분에 가깝다(PR 910에서 한 번 취소, 다시 돌아 19분 55초로 통과). 취소되면 실패한 잡만 다시 돌린다. 이 PC에서는 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션(Agent-OS와 RAG 엔진 세션 중재, local_58cfb1f7-77b8-4448-bbfb-2105441c045d)이 사용자의 요청이라며 알린 규칙이다. 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 목록까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 한 것 (커밋 전, 작업 트리에만 있다)

- 구현: `RunHandle.stop(account=None) -> bool`, 실행 중지의 결말과 기록(`core/stop.py` 새 파일, `core/run.py`, `core/handle.py`, `core/receiving.py`), `run_finished.stopped`(`RunStop`), 도구 명세의 `read_only`(`core/ports.py`, `adapters/mcp.py`). `sdk/__init__.py`의 `Audience` 순서도 고쳤다(PR 910의 Nit).
- 계약: `openapi.json`과 생성 클라이언트를 다시 만들었다. 트레이스 견본 `0.1.0-rc.12.jsonl`을 더했다.
- 관리 화면: 실행 기록의 "실행 중지" 칸(`EventItem.tsx`), 새 스토리 `RunPanel`의 `Stopped`, 시험 자료에 `stopped: null`.
- 문서: `.claude/rules/core.md`(실행 중지 항목), `sdk.md`, `adapters.md`.
- 시험: `tests/core/test_stop.py`(새 파일), `tests/core/test_run.py`의 "실행 중지" 절, `tests/adapters/test_mcp.py`, 변이 표 `.scratch/answer-streaming/probes/stop_mutations.toml`(14개)과 그 README 줄.
- 티켓 상태는 `in-progress`이고 체크박스는 비어 있다. 티켓의 조건은 시험과 대조해 빠진 항목을 찾지 못했다.

## 번복하거나 고친 것

- 변이 표의 첫 실행에서 셋이 초록이었다. `-k`로 고른 범위가 좁아 그 규칙을 재는 시험이 빠진 것이라 범위를 고쳤다.
- `test_멈춘_실행의_문은_나간_호출을_기다리지_않는다`는 틀린 구현에서 실패하지 않고 영영 멈췄다(`shield` 안의 교착). 안쪽에 2초 상한을 두고 상한에 걸렸는지를 단언한다.
- 첫 전체 파일 실행에서 `tests/channel/http/test_router.py`가 새 스키마 이름 `RunStop`이 목록에 없다고 실패했다. 이름을 더했다. 03 티켓의 첫 커밋을 막은 것과 같은 자리라 회고 후보다(대기열 `ticket-misses-tests-it-breaks`).
- 자동 모드 분류기가 `pytest -n 4`를 거부했다(차례 규칙). `-n` 없이 돌렸다.

## 돌린 검사와 결과

아래 수치는 이 세션이 그 명령을 돌려 출력에서 본 것이다.

- `uv run ruff check tests src .scratch` 통과, `uv run ruff format --check .` 통과, `uv run pyright` 0 errors, `uv run lint-imports` 12 kept(그 뒤 `src/`는 고치지 않았다).
- `uv run pytest -q`로 `test_run.py`·`test_stop.py`·`test_mcp.py`·`test_trace_samples.py`·`test_router.py`: 910 passed, 1 failed(위 `RunStop` 목록). 고친 뒤 `test_router.py`·`test_plugins_boundary.py`·`test_stop.py` 119 passed.
- `uv run python tools/mutate.py .scratch/answer-streaming/probes/stop_mutations.toml`: 변이 14개 모두 빨강.
- web: `EventItem.test.tsx` 31 passed(구현 전 5 failed), `RunPanel.stories.tsx` 10 passed, `pnpm -C web lint`·`format`·`typecheck` 통과.
- 디자인 시스템 확인(`/sync-design-system 확인`): 웹 편집 없음(`clean`), 결정 `continue`.

## 돌리지 않은 것

- 셀프 리뷰(`/code-review`), 커밋(pre-commit), `-m llm`, 로컬 모델 시험(GPU), `visual:admin`, 관리 화면 e2e, PR.
- 새 `Stopped` 스토리가 있어 `visual:admin`의 사진이 새로 생길 것이다(어림).
- 로컬 모델 시험의 GPU 비용은 이 티켓에서 아직 확인받지 않았다.

## 인계

경계 `셀프 리뷰 직전`에서 새 세션에 넘긴다(세션 컨텍스트 301,121 토큰, 훅이 알린 값).

open-session을 부른다 2027-01-01T12:20Z

지시문:

```
다음 작업: .scratch/answer-streaming/issues/09-stop-a-run-in-core.md. 구현을 마친 티켓의 셀프 리뷰부터 커밋·PR·병합까지
다음 단계: 구현
어디서: 새 세션. 로컬 모델 시험의 키가 있는 사용자 PC에서 연다. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-streaming/issues/09-stop-a-run-in-core.md
브랜치: feature/09-stop-a-run-in-core
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-2119-stop-a-run-in-core.md
이어받을 상태: 인계: 셀프 리뷰 직전, 일지 docs/journal/2027-01-01-2119-stop-a-run-in-core.md. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review origin/dev)부터 한다. 구현, 문서, 웹 변경, 변이 14개는 끝났다. 남은 단계는 셀프 리뷰와 반영, 커밋, -m llm, 로컬 모델 시험(GPU 비용을 사용자에게 보여 확인받은 뒤), visual:admin(새 스토리라 사진이 생길 것이다), 관리 화면 e2e, 티켓 체크박스·done·plan_table, push, PR(base dev), 반영, 병합이다. 04가 나란히 돌고 둘 다 core의 실행 손잡이를 건드릴 수 있다. CI visual 잡이 시간 제한 20분에 가깝다(PR 910에서 한 번 취소, 다시 돌아 19분 55초로 통과). 취소되면 실패한 잡만 다시 돌린다. 이 PC에서는 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션(Agent-OS와 RAG 엔진 세션 중재, local_58cfb1f7-77b8-4448-bbfb-2105441c045d)이 사용자의 요청이라며 알린 규칙이다. 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 목록까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 이어받은 세션의 사용자 프롬프트

위의 "그 뒤 사용자가 직접 친 말은 없다"는 앞 세션의 일이다. 이어받은 세션은 위 지시문을 앱 링크가 채운 글로 받았고, 그 뒤 사용자가 직접 친 말은 아래 둘이다.

> 사용자: 네, 진행해

로컬 모델 시험을 앞서 보인 비용(최대 $1.77)으로 돌려도 되느냐는 물음에 답한 것이다.

> 사용자: 병합까지 진행해주고 다음 작업은 클라우드 세션에서 새 세션으로 열어서 진행해줘.

## 셀프 리뷰(`/code-review origin/dev`, base `ee1a736c`)

범위는 바뀐 파일 26, 미추적 5, 커밋 0이다. 표준 축은 Critical·Major가 없었고(Minor 일곱과 판단 항목 넷), 명세 축은 Major 하나와 Minor 여러 건이 있었다.

### 고친 것

- **Major(명세 축).** 에이전트가 `run_finished`를 낸 뒤 도구를 부르면 `stop()`이 받아들여져 트레이스에 `run_finished`가 둘 남았다. 손잡이가 받아들인 적 없이 닫혔으면 거절한다. 같은 길로 요약 실패 이벤트를 받은 자리의 중지, 스트림을 닫고 나간 실행의 중지(표준 축 1, 명세 축 c4)도 거절된다.
- 시험: 띄워 둔 작업과 `shield` 안의 `ctx.llm`, 다시 부르기를 기다리는 동안의 중지, 취소를 삼키는 요약 모델, 끝남 뒤의 도구 호출, 결말 없이 닫은 스트림과 요약 실패, `NotResumable`의 까닭, 도구 서버에 붙다 실패해 정리하는 동안의 중지(한계로 고정).
- 변이: `stop_mutations.toml`에 넷(18개), `handle_mutations.toml`의 옛 대상 글을 고쳤다. `probes/README.md`의 개수를 18로 고쳤다.
- 문서와 주석. 새로 쓴 사실 문장은 PR 직전 리뷰가 밀 주장이라 원문을 옮긴다.
  - `handle.py`의 `stop()`: "받아들였으면 끝까지 몬 실행은 중지의 끝남 하나로 끝난다. 거듭 온 요청도 참이고 처음 계정이 남는다. 결말이 이미 정해졌거나 아직 돌기 전이거나 스트림을 닫고 나간 실행이면 거짓이고 아무것도 바뀌지 않는다."
  - `handle.py`의 `stop()` 주석: "받아들인 적 없이 닫힌 손잡이는 결말을 썼거나 나간 실행이다. 에이전트가 끝남을 낸 뒤에 다른 이벤트를 더 남기면 마지막 이벤트로는 가를 수 없어 여기서 본다."
  - `handle.py` 모듈 설명: "채널이 실행에 청하는 것은 중지(`stop()`) 하나다.", "실행 하나의 상태를 들고 중지 요청을 몸통에 전할 뿐이라"
  - `sdk/events.py`: "called_tools 는 이 실행이 부른 것으로 기록한 도구(거부한 것은 빼고 끊은 것을 더한다. 에이전트가 낸 성공한 tool_called 도 든다)"
  - `EventItem.tsx`: "런타임은 같은 이름을 한 번만 적지만 여기는 받은 값을 그대로 그려, 겹쳐 와도 열쇠가 겹치지 않게 자리를 붙인다."
  - `.claude/rules/core.md`: "실행 하나의 상태(지금 쓰고 있는 글)를 들고 중지 요청을 몸통에 전할 뿐이며", "트레이스에 쓴 결말과 나간 실행은 닫힌 손잡이로 `RunHandle.stop`이 가른다 — 에이전트가 끝남 뒤에 다른 이벤트를 남겨도 거절이 풀리지 않는다."
  - `spec.md` 받아들인 한계에 더한 줄의 첫 두 문장: "도구 서버에 붙다 실패해 정리하는 동안(런타임이 그 실패를 받기 전)에 누른 '멈추기'는 받아들인다. 실행은 중지로 끝나고 연결 실패의 원인은 기록에 남지 않는다"
  - `run.py`의 모듈 설명과 `_Halted` 설명, 요약 뒤 확인의 주석도 중지에 맞게 고쳤다.

### 남긴 것과 이유

- 표준 축 2(명세의 "요약 모델이 취소를 예외로 바꾸면 결말 없이 끝난다"가 낡았다): 반영하지 않았다. 명세 축의 재현과 이 세션의 시험에서 LangChain의 `ainvoke`가 `CancelledError`를 다시 던져 결말 없이 끝났다. 명세가 맞다.
- 에이전트가 직접 낸 `tool_called(ok=True)`가 부른 도구에 든다(표준 축 4): 명세의 규칙 문장(도구 호출 이벤트에서 거부한 것을 뺀 나머지)을 그대로 따른 것이고, 빠뜨리는 쪽이 아니라 더 알리는 쪽이다. `sdk/events.py` 주석에 적었다.
- 중지로 끝난 뒤의 두 번째 `stop()`이 참이다: 명세의 "거듭 온 요청"대로다. 끝난 실행을 409로 가르는 것은 티켓 11의 수용 기준에 이미 있다.
- 판단 항목 넷(명령과 질의를 한 함수가 겸함, `Accepted`·`run_stop`의 이름, 홑낱말 "중지")은 고치지 않았다. 이름은 `core/stop.py` 안에서 뜻이 서고, "중지"는 명세가 같은 말을 쓴다.

### 다시 돌린 명령과 결과

- `uv run ruff check src tests` 통과, `ruff format --check src tests` 409 files already formatted, `uv run pyright` 0 errors, `uv run lint-imports` 12 kept 0 broken, `tools/check_type_escapes.py` 통과.
- `pnpm -C web lint`·`format`·`typecheck` 통과.
- `uv run python tools/mutate.py`: `stop_mutations.toml`은 첫 실행에서 17/18이 빨강이었다. 남은 하나(요약 뒤의 확인)의 시험이 `ainvoke`를 갈아 끼우게 고친 뒤 빨강이었다. `handle_mutations.toml`은 17 모두 빨강. `--check`는 둘 다 통과.
- 카나리아 셋(`probes/canary/`의 `core_rule_run_stop`, `sdk_rule_run_stopped`, `adapters_rule_read_only`): 각각 실험군 3/3 통과, 대조군 1이 "없음". claude 2.1.325.
- `/sync-design-system 확인`: 웹 편집 없음, `continue`.
- 전체 pytest와 web 시험은 커밋의 pre-commit에 맡긴다.

## 커밋 전에 미리 돌린 검사

중재 세션이 04의 첫 커밋이 변이 표 검사에서 멈췄다고 알려 줘, 커밋 전에 `uv run python tools/mutate.py --staged`를 먼저 쳤다. 앞 티켓의 표 넷에서 6곳의 원문이 이 티켓의 변경 때문에 0번이나 2번 나왔다(`run.py` 다섯, `EventItem.tsx` 하나). 같은 규칙만 망가뜨리도록 원문을 옮긴 뒤, 그 6개만 담은 스크래치 표로 돌려 6개 모두 빨강인 것을 손으로 봤다. `check_instructions`, `check_md_tables`(고친 `.md` 6개), `check_line_separators`, `check_ticket`, `check_notes`, `ruff check .`와 `ruff format --check .`는 조용하게 또는 통과로 끝났다.

## 첫 커밋과 인계하지 않은 까닭

첫 커밋 `4f268249`는 pre-commit을 모두 지났다(pytest 1153.0s, web-verify 590.7s). 커밋 뒤 인계 계기가 왔지만 넘기지 않았다. 사용자가 이 세션에 병합까지를 말했고, GPU 비용 승인도 이 대화에서 받은 것이라 새 세션에는 넘어가지 않는다.

## PR 직전 리뷰(CodeRabbit CLI, base eb8d0711, HEAD 4f268249)

CLI 0.7.5가 `review_completed`까지 돌았다(38개 파일, `Seat: not assigned`, `coderabbit-review` 서브에이전트의 보고). 지적은 Minor 1건이고 오탐이다.

- (오탐) `core/run.py`의 재개가 지금의 도구 연결로 과거 호출의 읽기 전용 여부를 판정한다. 명세 "받아들인 한계"에 적은 선택이고, 지적이 함께 요구한 "모르면 경고에 넣는다"는 `core/stop.py`의 `maybe_done_tools`가 이미 그렇게 한다.
- (고침) 서브에이전트가 덧붙인 것: 그 한계 문장이 "도구 서버가 바꿔 밝히면"만 적었다. 에이전트의 서버 목록이 바뀌어도 같다(`_recorded_manifest`가 지금의 에이전트 매니페스트를 읽고, 기록은 이름만 든다). 명세의 문장을 넓혔다.

## 차례와 순서

중재 세션이 04를 먼저 병합하자고 해서 `-m llm`, 관리 화면 e2e, 로컬 모델 시험은 04 병합 뒤 dev를 합친 코드에서 한 번만 돌린다. 그 전에는 푸시, PR, CI 확인, 리뷰 반영만 한다.

## 푸시 뒤 보안 검토(security-guidance 플러그인의 자동 검토)

- (고침, Medium) 에이전트도 낼 수 있는 `approval_denied`를 지어내면 그 뒤에 런타임이 적은 성공한 호출이 거부로 빠져 "처리됐을 수 있는 도구" 알림이 사라졌다. 시험 `test_에이전트가_지어낸_거부_뒤의_성공한_호출은_든다`로 재현했다(고치기 전 빨강). `core/stop.py`의 승인자 거부 판정을 실패한 호출에만 걸었다. 승인자의 거부는 런타임이 늘 `ok=false`로 적는다.
- (남김) 지어낸 거부 뒤의 **실패한** 호출은 여전히 빠진다. 플러그인은 같은 프로세스에서 도는 코드라 이 표시로 막을 상대가 아니고, 거부 이벤트를 런타임만 내게 하려면 `sdk` 계약을 바꿔야 한다.
- 변이 표를 19개로 늘렸고 19개 모두 빨강이었다. `test_stop.py`와 중지·거부 시험 111개가 통과했다.

## 봇 첫 회차(HEAD 4f268249)

claude-review는 지적이 없었다. CodeRabbit은 Minor 4건이었고 PR 코멘트에 처리를 남겼다. 지어낸 거부(위 보안 검토와 같은 것)와 새 스토리의 기준 사진은 다음 커밋에서 고친다. 옛 기록의 실패한 호출이 빠지는 것과 요약 모델이 취소를 바꾸는 것은 명세의 받아들인 한계라 고치지 않는다. CI의 `ticket`은 티켓을 닫지 않아서, `visual`은 사진 셋(`runpanel--stopped` 두 폭, `conversation--panel-open`) 때문이다.

## 관리 화면 사진 비교

`visual:admin:update`가 360건 통과했고 사진은 예상한 것만 바뀌었다(`runpanel--stopped` 네 장, `conversation--panel-open` 두 장. 뒤의 것은 `stopped null` 줄이 새로 보인다). 처음 만든 `runpanel--stopped` 사진에는 패널 아래쪽의 "실행 중지" 칸이 담기지 않았다. 스토리에서 그 칸으로 스크롤해도 같았는데, 닫기 버튼 포커스를 기다린 뒤에 스크롤하게 하자 담겼다. 포커스가 스크롤보다 늦게 돌아 화면을 되돌린다고 본 것은 추정이다. 그 스토리 시험(두 폭)과 web 린트, 서식, 타입 검사는 초록이다.

## 04 병합 뒤 dev 합치기

04가 PR 915로 병합돼 `origin/dev`(07410d6d)를 합쳤다. 충돌은 프로브 `README.md`의 표 한 곳이었고 두 줄을 모두 남겼다. `openapi.json`과 생성 타입은 합친 코드에서 다시 만들어도 자동 병합 결과와 같았다. 합친 코드에서 core 실행·중지, 채널 HTTP, 서버, main 시험 1624개와 ruff, pyright, 경계 검사가 통과했고 `mutate.py --staged`는 문제 0이다. 이 커밋에 리뷰 반영과 사진을 함께 싣는다.

PR은 https://github.com/njh6803/agent-os/pull/913 (base dev)이다. PR을 연 뒤의 인계 계기도 위의 "첫 커밋과 인계하지 않은 까닭"과 같은 까닭으로 넘기지 않았다.

## 실제 모델 시험과 e2e (커밋 `82734f49`)

아래 수치는 이 세션이 그 명령의 출력에서 본 것이다.

- `uv run --env-file ../../../.env pytest -m llm`: 26 passed, 12365 deselected(399.57s).
- `pnpm -C web/apps/admin exec playwright test`: 28 passed(2.2m).
- `uv run --env-file ../../../.env python tools/llm_local.py run --yes`: 두 모델 4개 모두 통과(종료 코드 0). 토큰 입력 6,194·출력 374·호출 4·트레이스 2(트레이스를 남기지 않은 시험 2개는 세지 못했다), 779.4초, 시간당 $0.59(가격표 2026-11-13의 값), 약 $0.13(어림). 시험 뒤 남은 파드는 0개다(Runpod 목록 조회로 확인). 모델, 서빙 엔진과 서버 옵션, GPU를 담은 기록 묶음은 PR 코멘트 https://github.com/njh6803/agent-os/pull/913#issuecomment-8285098454 에 옮겼다.
- `-m llm_widget`과 `-m llm_portal`은 치지 않았다. 위젯 코드, 최종 사용자 경로, 항목의 투영을 건드리지 않았다.

## 봇 둘째 회차(HEAD `82734f49`)

claude-review가 Minor 둘을 냈고 둘째 회차라 보류했다(`RunHandle`의 불린 둘을 상태 열거형으로, `sdk.md`에 옛 코드가 `stopped` 줄을 거부한다는 줄). 이유는 PR 코멘트 https://github.com/njh6803/agent-os/pull/913#issuecomment-8284979821 에 남겼다. 뒤의 작업으로 넘긴 것은 없다. CI는 `ticket`(티켓을 닫지 않아서)과 그 결과인 `verify`만 빨갰다.

## 회고

후보 10, 승인 4, 기각 6, 넘김 0. 만료할 항목은 없었다(`queue_open_rows.py --ref origin/dev`).

승인.

- 새 스토리 사진에 보여 주려는 칸이 담기지 않았는데 어떤 검사도 알리지 않았다(사건, 지침 층, 되돌릴 수 있음). 새 항목 `story-photo-misses-section-below-fold`(1회차).
- 틀린 구현에서 시험이 실패하지 않고 영영 멈췄다. 새 항목 `test-hangs-instead-of-failing`(1회차).
- 티켓이 깨질 시험(`test_router.py`의 스키마 이름 목록)을 들지 않았다. `ticket-misses-tests-it-breaks`에 11회차.
- 병합 승인과 GPU 승인을 받은 세션에 인계 계기가 왔고, 넘기면 승인이 빠졌다. `handoff-drops-merge-approval`에 8회차.

기각.

- 지어낸 거부 이벤트와 `run_finished` 둘: 리뷰가 잡은 코드 결함이고 지침을 어긴 것이 아니다. 시험으로 고정했다.
- 변이의 `-k`가 좁아 첫 실행에서 초록 셋: `mutate.py`가 어긋남으로 알렸다.
- 앞 티켓 표의 원문 6곳이 깨짐: `mutate.py --staged`가 커밋 전에 잡았다.
- `probes/README.md`의 병합 충돌: git이 알렸고 두 줄을 남겨 끝났다.
- `pytest -n 4` 거부: 차례 규칙을 지키는 가드가 막았다.
- 대기열 검색 출력이 컸다: 큰 결과 알림 훅이 알렸다.

## 다음

- 다음 작업은 `.scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md`(구현, 클라우드 새 세션). 09가 병합되면 막는 것이 없다.
- 06(`feature/06-widget-shows-answer-as-written`)과 07(`feature/07-operator-channel-pieces-and-resubscribe`)은 이미 클라우드 세션이 돌고 있어 뺐다(2027-01-02 `ListAgents`).
- 10은 `core/run.py`를 고치면 로컬 모델 시험이 병합 조건이라, 그 시험은 키가 있는 사용자 PC에서 마무리한다.
- 주 체크아웃 미갱신: 루트는 dev.
