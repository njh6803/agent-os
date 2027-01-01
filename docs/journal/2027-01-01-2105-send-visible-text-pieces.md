# 2027-01-01 answer-streaming 04: 위젯이 쓰는 서버 주소로 글이 조금씩 나간다

티켓 [04](../../.scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md)의 구현 세션이다. 브랜치 `feature/04-end-user-channel-sends-pieces`는 origin/dev `ee1a736c`에서 땄다.

## 사용자 프롬프트 (원문)

세션은 next-session 지시문(앱 링크가 채운 붙여 넣은 글)으로 열렸고, 그 밖에 사용자가 직접 쓴 메시지는 없다.

```
.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 인자: .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md

다음 작업: .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md. 위젯이 쓰는 서버 주소로 글이 조금씩 나간다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md
브랜치: feature/04-end-user-channel-sends-pieces
모델: Sonnet 5.6 / high
읽을 것: docs/journal/2027-01-01-1617-mark-visible-text-and-hold-it.md, .scratch/answer-streaming/issues/09-stop-a-run-in-core.md(나란히 도는 티켓)
이어받을 상태: CI visual 잡이 시간 제한 20분에 가깝다(PR 910에서 한 번 취소, 다시 돌아 19분 55초로 통과). 취소되면 실패한 잡만 다시 돌린다. 이 PC에서는 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션(Agent-OS와 RAG 엔진 세션 중재, local_58cfb1f7-77b8-4448-bbfb-2105441c045d)이 사용자의 요청이라며 알린 규칙이다. 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 목록까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

이어받은 세션의 첫 메시지(역시 앱 링크가 채운 붙여 넣은 글)는 다음과 같다. 그 밖에 직접 쓴 메시지는 없다.

```
.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md

다음 작업: .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md. 위젯이 쓰는 서버 주소로 글이 조금씩 나간다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md
브랜치: feature/04-end-user-channel-sends-pieces
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-2105-send-visible-text-pieces.md, .scratch/answer-streaming/issues/09-stop-a-run-in-core.md(나란히 도는 티켓)
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다(일지는 docs/journal/2027-01-01-2105-send-visible-text-pieces.md). CI visual 잡이 시간 제한 20분에 가깝다(PR 910에서 한 번 취소, 다시 돌아 19분 55초로 통과). 취소되면 실패한 잡만 다시 돌린다. 이 PC에서는 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션(Agent-OS와 RAG 엔진 세션 중재, local_58cfb1f7-77b8-4448-bbfb-2105441c045d)이 사용자의 요청이라며 알린 규칙이다. 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 목록까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 셀프 리뷰 (`/code-review`, 이어받은 세션)

범위: base `ee1a736c`, 파일 23개, 커밋 0개, 미추적 4개. 표준 축은 Critical·Major 없이 Minor·Nit 11개쯤이었고 가장 큰 것은 `http.md`의 틀린 설명이었다. 명세 축은 동작이 틀린 곳은 없다고 했고 5개를 냈다. 가장 큰 것은 잘못 초록인 시험이었다. 옛 판정 11개는 모두 유지됐고 범위 넘침은 없었다.

**고친 것**

- `Backlog.offer`가 "넣을 수 있는지 묻기"와 "넣기"를 한 번에 했다. `accepts`(묻기)와 `put`(넣기)으로 갈랐다.
- `_Subscription.live`를 `backlog`로 바꿨다.
- 옛 말이 남은 독스트링과 주석(`end_user.py`, `items.py`, `test_end_user.py`, `test_router.py`, `test_main.py`)을 고쳤다.
- 막힌 받는 쪽의 순서 시험이 잘못 초록이었다. 조각 30개짜리로 고친 첫 판은 "이벤트를 넘어 합침" 변이(5번)에 여전히 초록이었다. 표시한 호출을 여러 번 하고 `written`마다 그 앞의 조각이 그 글인지 보는 판으로 바꾼 뒤 빨개졌다. 그 아래 `_drain`의 틀린 주석도 고쳤다.
- 결정·이어 가기 응답이 조각을 싣는지 보는 시험이 없었다. `test_결정과_이어_가기의_응답도_조각을_싣는다`를 더했다.
- `http.md`의 조각을 yield하는 방식 설명, `channel.md`의 "글이 비었으면"(공백뿐이면이 맞다), `Live.offer` 표기, 운영자 채널 조각은 티켓 07이라는 말, `so_far`를 받는 쪽 문장을 고쳤다.
- 프로브 `README.md`에 `send_mutations.toml` 줄을 더했다.

**남긴 것**

- `Runs.join`이 `tuple[Backlog, str]`을 돌려준다(Nit). 부르는 곳이 하나라 타입을 새로 만들지 않았다.
- `RunStream._first`의 타입이 `Indexed | Writing`이다(Nit). `anext`의 반환 타입이라 그대로 둔다.
- `Backlog.end()`와 `close()`의 이름이 비슷하다(Nit).
- 명세 축의 두 차이는 결함이 아니라고 했다. `Backlog.__anext__`는 쌓인 것이 있으면 이벤트 루프에 양보하지 않고(뒤의 SSE 송신이 양보한다), 옛 흐름은 기다리는 받는 쪽에 바로 건넨 1건이 1,000칸 밖이었는데 지금은 안에 센다.

**다시 돌린 명령과 결과**

- 변이 표: 13개 모두 기대대로(5번은 처음 초록, 시험을 고친 뒤 빨강).
- `uv run pytest -q tests/channel/http tests/test_server.py`: 589 passed(5번을 고치기 전의 판).
- `ruff check`·`format --check`, `pyright`(0 errors), `lint-imports`(12 kept), `tools/check_instructions.py`: 통과.
- 카나리아 둘(claude 2.1.325): 각각 통과 4, 실패 0.
- 나머지(전체 pytest·web)는 커밋의 pre-commit에 맡긴다.

## 커밋

- 첫 커밋은 pre-commit의 변이 표 검사(`mutate.py --staged`)에서 실패했다(커밋 명령의 출력). 이번 리팩터링이 앞 티켓의 표 네 곳(`contract_mutations.toml`, `limits_mutations.toml`, `timeout_mutations.toml`, `step-up-login/require_login_mutations.toml`)이 가리키던 원문 아홉 개를 바꿨다.
- 같은 뜻이 되게 원문만 고쳤다. 백로그 상한은 `Backlog.accepts` 의 비교로, "넘친 줄을 끝내지 않고 버림"은 `Live.offer` 의 `else` 갈래를 `continue` 로 바꾸는 변이로 옮겼다.
- 손댄 표의 변이에는 `expect_output` 이 필요해 여섯 개에 적었다(`mutate.py` 의 출력에서 문구를 골랐다). 다섯은 시간 초과라 같은 저장소의 `timeout_mutations.toml` 이 이미 쓰는 `raise TimeoutError from exc_val` 을 썼는데, 이 문구는 다른 기다림이 넘쳐도 찍힌다.
- 바꾼 아홉 개를 `mutate.py` 로 다시 돌려 모두 빨강임을 봤다.

## 한 일

- 채널: 실시간 전달의 받는 쪽마다 줄(`Backlog`)을 스스로 든다. 이벤트 1,000개만 세고, 아직 못 보낸 조각은 맨 끝 하나로 합친다. 구독은 붙는 걸음에 든 글을 읽어 `so_far` 를 보낸다. 조각은 `id` 없는 `data` 한 줄이다.
- 투영: 표시한 호출의 도구 요청 답은 `calling.interim_text`, 도구 없는 답은 `written`.
- `openapi.json`과 api-client 생성물을 다시 만들었고, api-client 는 `id` 없는 `writing` 프레임만 조각으로 읽는다. `widget-ui`의 `applyItem` 은 `written` 을 지금은 그대로 지나간다(위젯이 글을 그리는 것은 명세의 뒷 티켓).
- 규칙: `.claude/rules/channel.md`, `http.md`. 카나리아 명세 둘(`.scratch/answer-streaming/probes/canary/`)은 claude 2.1.325 에서 각각 통과 4, 실패 0.
- 실제 모델 시험 사례 15를 `tests/test_assistant_llm.py`에 더했다(`--collect-only` 15개. 아직 돌리지 않았다).
- 디자인 시스템 웹 편집 확인(서브에이전트): `clean` 이라 `continue`.

## 고친 것

- 막힌 받는 쪽을 HTTP 로 재는 시험은 "앞 조각이 아직 줄에 남은 상태"를 만들지 못했다. 변이 2번(이벤트를 넘어 합침)과 3번(새 글을 앞 조각에 이어 붙임)이 초록이어서 알았다(`tools/mutate.py` 의 출력). 까닭은 FastAPI 가 프레임 몇 개를 먼저 가져가기 때문이라고 어림한다(재지 않았다). `Backlog` 를 직접 검사하는 시험 둘로 바꿨고, 바꾼 뒤 두 변이는 빨갰다.
- `든_글이_비었어도` 시험은 빈 `so_far` 를 빼는 변이에 시간 초과로 빨개졌다. 단언으로 빨개지게 고쳤다.
- 카나리아 명세 파일 이름에 `writing` 이 들어 http 카나리아의 사전 검사에 걸려 `channel_rule_text_pieces.toml` 로 바꿨다.

## 검사 결과 (커밋 전)

- `uv run pytest -q tests/channel/http tests/test_server.py`: 587 passed.
- `ruff check`/`format --check`, `pyright`(0 errors), `lint-imports`(12 kept): 통과.
- `pnpm -C web run typecheck`, `lint`, `format`: 통과. 위젯 시험 네 파일 106 passed, `stream.test.ts` 44 passed.
- 변이 표 `.scratch/answer-streaming/probes/send_mutations.toml`: 11 모두 기대대로(셀프 리뷰에서 13개로 늘었다).

## 남은 것

셀프 리뷰는 마쳤다(위 절). 이어서 커밋(차례를 청한다), `-m llm` · `-m llm_widget` · `-m llm_portal` · 로컬 모델 시험(비용 확인 먼저), 위젯·위젯 테스트 페이지·관리 화면 e2e, 티켓 done 과 `tools/plan_table.py`, PR, CI, 병합, 중재 세션에 병합 알림, 일지·회고·다음 지시문이다.

## 세션 제목

`feature/04-end-user-channel-sends-pieces`

## 인계 (셀프 리뷰 직전)

새 세션에 넘긴 지시문이다.

```
다음 작업: .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md. 위젯이 쓰는 서버 주소로 글이 조금씩 나간다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-streaming/issues/04-end-user-channel-sends-pieces.md
브랜치: feature/04-end-user-channel-sends-pieces
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-2105-send-visible-text-pieces.md, .scratch/answer-streaming/issues/09-stop-a-run-in-core.md(나란히 도는 티켓)
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다(일지는 docs/journal/2027-01-01-2105-send-visible-text-pieces.md). CI visual 잡이 시간 제한 20분에 가깝다(PR 910에서 한 번 취소, 다시 돌아 19분 55초로 통과). 취소되면 실패한 잡만 다시 돌린다. 이 PC에서는 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션(Agent-OS와 RAG 엔진 세션 중재, local_58cfb1f7-77b8-4448-bbfb-2105441c045d)이 사용자의 요청이라며 알린 규칙이다. 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 목록까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2027-01-01T12:07:00Z
