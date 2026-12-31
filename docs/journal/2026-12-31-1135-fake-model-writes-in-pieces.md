# 시험용 가짜 모델이 글을 조금씩 쓴다 (answer-streaming 01) · 2026-12-31

클라우드 세션의 새 클론 `/home/user/agent-os`에서 했다. 브랜치 `feature/01-fake-model-writes-in-pieces`, 기준 `origin/dev` `c6dd2c07`(#888, 이 기능의 티켓 나눔). 워크트리는 만들지 않았다. 파일 이름의 시각은 컨테이너의 시각(UTC)이다.

## 사용자 프롬프트

첫 메시지는 사람이 친 말이 아니라 다른 클라우드 세션이 `create_session`으로 이 세션을 열며 보낸 지시문이다. 모델을 적은 한 줄은 옮기지 않았다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-streaming/issues/01-fake-model-writes-in-pieces.md
>
> 다음 작업: .scratch/answer-streaming/issues/01-fake-model-writes-in-pieces.md. 시험용 가짜 모델이 글을 조금씩 쓰게 바꾸고, 지금 시험이 그대로 통과하게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1.
> 시작 프롬프트: /implement .scratch/answer-streaming/issues/01-fake-model-writes-in-pieces.md
> 브랜치: feature/01-fake-model-writes-in-pieces
> 읽을 것: docs/journal/2026-12-31-0909-answer-streaming-tickets.md의 "다음". 나란히 도는 티켓은 .scratch/answer-streaming/issues/05-reveal-and-hide-unfinished-markdown.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 한 일

- 공용 가짜 모델 `tests/fake_chat_model.py`를 만들었다. `FakeChatModel`이 대본(글, `AIMessage`, `Reply`)을 차례로 내고, 한꺼번에(`ainvoke`)와 조금씩(`astream`) 두 방식을 받는다. `Reply`는 나눌 자리, 끝맺는 모양(`Ending`), 문(`Gate`), 정한 예외(`Failure`)를 정한다. 기다리기와 훅은 두 방식이 모두 지나는 `before_reply` 하나를 덮어쓴다(`GatedModel`, `SleepyModel`, `HookedModel`).
- 라이브러리의 가짜 모델과 그것을 이은 클래스를 모두 새것으로 바꿨다. `tests/`의 파이썬 파일에서 라이브러리 가짜의 이름은 0곳이다. `JudgeModel`(`tests/evaluation_support.py`)은 `BaseChatModel`을 바로 이은 것이고 판정 모델은 02 뒤에도 한꺼번에 받아 그대로 뒀다.
- 시험은 `tests/test_fake_chat_model.py`다. 먼저 써서 모듈이 없는 빨강을 본 뒤 구현했고, `tools/mutate.py` 변이 8개(문과 예외를 건너뛰기, 답하기 전 할 일 빼기, 잠을 한 방식에만 두기, 끝난 이유와 토큰 수와 도구 호출과 받은 메시지 빼기)가 모두 빨갰다.
- 제품 코드(`src/`, `plugins/`)는 고치지 않았다.

## 단언과 고친 자리

시험이 단언하는 것은 바꾸지 않았다. 가짜 모델의 토큰 수나 모델 이름이 없던 것에 기댄 단언은 없었다(새 가짜도 둘을 지어내지 않는다). 다른 까닭으로 손댄 자리는 둘이다.

- `test_앞서_받은_모델의_예외를_뒤에_받은_ToolError_다음에_다시_던지면_모델_호출이다`: 라이브러리의 가짜가 도구를 붙이지 못해 `NotImplementedError`를 내는 것에 기댔다. 새 가짜는 붙이기를 받아, 이 시험만 `UnbindableModel`에 그 예외를 주었다. 단언은 그대로다.
- `test_지정이_비면_도구_없이_돈다`: 고치지 않았다. 다만 바꾸기 전에는 같은 까닭으로 실행이 실패하고 있었고, 단언이 실패 여부를 보지 않아 초록이었다. 지금은 실행이 끝까지 간다.

붙이기에 기댄 시험이 이 둘뿐인 것은, `c6dd2c07`의 임시 워크트리에서 기본 `bind_tools`를 지난 시험을 적는 pytest 플러그인(커밋하지 않았다)을 걸고 `tests/channel`, `tests/core`, `tests/test_*.py`의 2,834개를 돌려 봤다.

## 시험의 수

`uv run pytest --collect-only -q`로 셌다. 바꾸기 전(`c6dd2c07`) 11,817개, 바꾼 뒤 11,871개다(빠지는 LLM 시험 32개는 앞뒤가 같다). 늘어난 54개는 모두 `tests/test_fake_chat_model.py`다.

## 셀프 리뷰 (`/code-review`)

본 범위는 base `c6dd2c07`, 파일 22개, 커밋 0, 미추적 0이다(새 파일은 `git add -N`으로 diff에 들게 했다).

### Standards

Critical 0, Major 0, Minor 6, Nit 1, 냄새 3.

1. Minor. `Reply`의 참·거짓 칸 둘이 갈래를 고른다(`CODING_STANDARDS.md`의 불리언 칸 규칙). `Ending` 열거 하나로 바꿨다.
2. Minor. 프로브 `core/stop_points.py`가 지운 이름을 불렀다. 고치고 다시 돌렸다(17회차 모두 측정, 어긋남 0, README의 기록과 같다). 그 파일의 `Entered`도 `_agenerate` 대신 `before_reply`를 덮어쓰게 했다.
3. Minor. 잠자는 모델 시험의 시간 여유가 0.05초였다. 0.5초로 늘렸다.
4. Minor. 독스트링이 "끝난 이유 없는 응답은 끊긴 응답"이라고 지금 일처럼 적었다. 02 뒤의 일로 고쳤다.
5. Minor. 조각이 없는 답에 깨진 도구 호출을 적으면 받아들였다. 거절한다.
6. Minor. 덜 온 인자와 블록 목록인 글은 두 방식이 달랐다. 블록 목록은 거절하고, 덜 온 인자는 라이브러리가 고쳐 읽는 것을 독스트링에 적고 시험으로 고정했다.
7. Nit. "바꾸기 전의 가짜도 다른 스레드에서"에 반례가 있었다. "라이브러리의 가짜 모델도"로 좁혔다.
- 냄새. 시험이 합치는 식을 베낀 것은 지웠고, 행동이 드러나지 않는 시험 이름 하나를 고쳤다. `GatedModel`의 `gate`·`waiting`이 `Gate`와 같은 모양인 것은 남겼다. 지금 시험들이 그 이름으로 부른다.

### Spec

Critical 0, Major 0, Minor 4. 빠진 요구와 범위 밖은 없다고 했다.

1. Minor. 프로브가 깨진다(Standards 2와 같다). 고쳤다.
2. Minor. 가짜가 인자를 `json.dumps`로 내어, 02의 "글 안의 줄바꿈은 받고, 빈 글은 인자 없는 호출"을 낼 길이 없다. 01의 요구가 아니라 02 티켓에 메모로 넘겼다.
3. Minor. 번호가 겹친 도구 호출을 낼 길이 없다. 2와 같은 메모에 넘겼다.
4. Minor. 독스트링 두 문장이 넓다(Standards 4, 7과 같다). 고쳤다.

리뷰 앞에 본 것 하나. `before_reply` 뒤의 `await asyncio.sleep(0)`에 겹쳐 부른 호출의 차례가 거기에 기댄다고 적었는데, 그 줄을 빼고 1,594개를 돌려 모두 초록이라 주장을 지웠다(`tools/mutate.py`).

## 결정

- 새 가짜는 지금 대본과 같은 모양(`messages=iter([...])`)을 받는다. 만드는 자리의 대부분이 이름만 바뀐다.
- 모델 이름과 토큰 수는 지어내지 않고 끝난 이유만 붙인다. 그래서 단언을 고칠 일이 없었다.

## 커밋

- 첫 시도는 pre-commit의 `web-verify`에서 빨갰다. `apps/widget-admin-ui/components/pages/NewLoginServerPage.test.tsx`의 초점 단언 하나가 실패했고, Vitest가 "The chromium page crashed while running tests" 오류 하나를 함께 냈다. 같은 실행의 pytest와 pyright, import-linter는 통과했다(커밋의 출력).
- 이 브랜치는 `web/`을 고치지 않았다. 그 시험 파일만 `pnpm -C web exec vitest run`으로 돌리니 27개가 모두 통과해, 코드를 고치지 않고 한 번 더 커밋했다.
- 둘째 시도 `bf20ca30`은 통과했다. 같은 시험이 다시 빨갛지 않았다(pre-commit의 `web-verify`와 `pytest`가 `Passed`다).
- 이은 클래스마다의 두 방식 시험 가운데 `UnbindableModel`은 따로 더하지 않았다. 그 실패는 도구를 붙이는 자리라 두 방식보다 앞에 난다(코드를 읽었다). 붙이기 실패의 시험은 `tests/core/test_run.py`에 있던 것이다.
- `커밋 뒤`의 인계 계기가 왔으나 넘기지 않았다. `get_session`의 `lineage`가 `depth` 8, `limit` 8이다(`handoff.md` "클라우드 세션이 인계할 때" 1).
