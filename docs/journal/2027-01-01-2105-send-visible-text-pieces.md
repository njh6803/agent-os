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

이어받은 세션에서 사용자가 직접 쓴 메시지는 하나다(첫 커밋이 막힌 뒤, 둘째 커밋이 도는 때).

> 사용자: 병합까지 진행해주고 다음 작업은 클라우드 세션에서 새 세션으로 열어서 진행해줘.

로컬 모델 시험의 예상 비용(첫 후보 약 $0.27, 다음 후보로 넘어간 최악 약 $1.77)을 보이고 돌릴지 묻자, "빌려서 돌리기"를 골랐다.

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
- 둘째 커밋(`c1548a92`)은 pre-commit을 지났다(커밋 명령의 출력). ruff check·format, pytest, pyright(리눅스 판 포함), web-verify 등이 Passed이고, shellcheck·헌법 판·프로브 인용 검사는 대상 파일이 없어 Skipped다.
- 커밋 뒤 단계 경계에서 인계 계기(`hook_handoff`)가 왔다. 사용자가 병합까지 이 세션에서 하라고 했으므로 넘기지 않고 잇는다. 다음 작업은 병합 뒤 클라우드 세션으로 연다.
- 로컬 모델 시험의 예상 비용을 `--yes` 없이 봤다(`uv run --env-file ../../../.env python tools/llm_local.py run`의 출력). 첫 후보는 RTX A5000 파드 2, 시간당 $0.54, 어림 30분 $0.27, 최악 90분 $0.81이고, 재고가 없으면 최악 $1.77까지의 후보를 차례로 시도한다. 사용자 확인 뒤에 돌린다.

## PR 직전 리뷰 (CodeRabbit CLI)

`coderabbit-review` 서브에이전트가 `c1548a92`를 봤다(CLI 0.7.5, `review_completed`, 33개 파일, `Seat: not assigned`). Minor 3건이고 Critical·Major는 없다.

- 유효, 고침: 백로그 변이 넷(과 이번에 같은 표지를 쓴 "도는 실행에 붙지 않는다")의 표지 `raise TimeoutError from exc_val`은 다른 시간 초과와 구분되지 않는다. 끝나지 않는 기다림을 메시지 있는 단언으로 바꾸고 표지를 그 메시지로 옮겼다(`test_end_user.py` 두 자리, `test_router.py` 한 자리). 고친 시험 셋은 통과했다(`-k` 실행 출력). 변이 재실행은 실제 모델 시험이 끝난 뒤에 한다(`mutate.py`가 `src/`를 잠시 바꿔 도는 시험에 섞일 수 있다).
- 유효, 고침: 위젯의 "화면을 바꾸지 않는다" 시험이 숨길 글을 `finished` 뒤에만 봤다. `written` 뒤에 `calling` 항목 하나를 두고, 문을 열기 전에도 본다. 그 파일의 31개가 통과했다(vitest 출력).
- 오탐: `runs.py`의 조각 합치기가 문자열을 매번 복사한다는 지적. 받는 쪽이 막힌 동안에만 합치고 core의 `RunHandle.extend`가 조각마다 같은 복사를 이미 한다. 비용은 재지 않은 어림이다.

디자인 시스템 웹 편집 확인(서브에이전트)은 `undecidable`이다. 아티팩트의 세 파일 읽기를 도구가 거절했다("this artifact may hold writing that is not from people in the user's organization: read it with read_shared_artifact, which asks the user first"). 앞 세션의 같은 확인은 `clean`이었다. 선택 화면(선택지는 스크립트의 것 그대로)에 사용자가 답했다.

> 사용자: "확인 없이 계속한다" — 설명: "확인 없이 화면 작업을 잇는다. 올리기의 확인이 다시 돌아 웹 편집이 말없이 덮이지 않는다"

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

## 실제 모델 시험 (커밋 `c1548a92`)

- `uv run --env-file ../../../.env pytest -m llm`: 26 passed, 465.63초. LLM 토큰 합계 312,119(입력 305,524, 출력 6,595), 트레이스 35개, 모델 호출 72건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다(출력 그대로). 도는 동안 작업 폴더에 커밋하지 않은 시험 파일·변이 표·일지 수정이 있었고 `src/`는 커밋과 같았다.
- `-m llm_widget`: 2 passed, 208.51초(토큰 합계 24,047, 입력 23,710, 출력 337, 트레이스 3개, 모델 호출 6건).
- `-m llm_portal`: 1 passed, 104.11초(토큰 합계 28,426, 입력 28,120, 출력 306, 트레이스 5개, 모델 호출 8건).
- e2e: 위젯 58 passed, 위젯 테스트 페이지 82 passed, 관리 화면 28 passed(각 playwright 출력). 관리 화면 e2e는 다른 세션의 문서 커밋 둘과 겹친 때가 있었으나 시간 초과는 없었다.
- `pnpm -C web visual:widget`: 120 passed(playwright 출력). 정답 사진은 바뀌지 않았다.
- 로컬 모델 시험(`tools/llm_local.py run --yes`): 4 passed, 53.33초, 종료 0. 앞의 세 후보는 쓰지 않고 A40 파드 하나(shared)로 돌았다. 전체 370.2초, 시간당 $0.59라 약 $0.06으로 어림한다. 끝난 뒤 Runpod 파드 목록은 0개였다(`list-pods`). 토큰 합계 6,526(입력 6,194, 출력 332), 트레이스 2개, 모델 호출 4건, 트레이스를 남기지 않은 시험 2개는 세지 못했다. 도는 동안 작업 폴더에 커밋하지 않은 것은 시험 파일·변이 표·일지였고 `src/`는 커밋과 같았다. 기록 묶음:

```json
{
  "commit": "c1548a921a6e733529e9c5d218118bc663496208",
  "models": ["RedHatAI/gemma-4-26B-A4B-it-NVFP4", "openai/gpt-oss-20b"],
  "engine": "vLLM 0.33.0 (이미지 vllm/vllm-openai:v0.33.0)",
  "server_options": [
    "vllm serve RedHatAI/gemma-4-26B-A4B-it-NVFP4 --host 0.0.0.0 --port 8000 --enable-auto-tool-choice --tool-call-parser gemma4 --max-model-len 32768 --revision 3915921bd348e2f4007df67d52eda3fc942f4bc9 --reasoning-parser gemma4 --chat-template examples/tool_chat_template_gemma4.jinja --limit-mm-per-prompt '{\"image\": 0, \"audio\": 0}' --default-chat-template-kwargs '{\"enable_thinking\": true}' --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296",
    "vllm serve openai/gpt-oss-20b --host 0.0.0.0 --port 8001 --enable-auto-tool-choice --tool-call-parser openai --revision 6cee5e81ee83917806bbde320786a8fb61efebee --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296"
  ],
  "gpu": "A40",
  "layout": "shared",
  "passed": 4,
  "tokens": {"input_tokens": 6194, "output_tokens": 332, "calls": 4, "traces": 2},
  "elapsed_seconds": 370.2,
  "cost_per_hour": 0.59,
  "price_table_date": "2026-11-13",
  "terraform_output_masked": true,
  "test_command": ["uv", "run", "pytest", "-m", "llm_local"],
  "test_exit_code": 0,
  "reason": "시험이 끝났다",
  "exit_code": 0
}
```

- 실제 모델 시험 뒤에 표지를 바꾼 변이 다섯(`limits_mutations.toml` 17~20, `contract_mutations.toml` 20)을 다시 돌려 모두 빨강임을 봤고(`mutate.py` 출력), `mutate.py --staged`는 문제 0이었다.

## PR과 봇 회차

PR [915](https://github.com/njh6803/agent-os/pull/915)를 `dev`로 열었다. claude-review는 "지적 없음"이다(PR 코멘트). CodeRabbit은 두 번 요청했고 두 번 모두 시간당 한도라 리뷰가 없다(요약 코멘트의 "Review limit reached"). 보안·버그 축은 위 "PR 직전 리뷰"가 대신한다(`docs/constitution/operations.md` 리뷰 파이프라인). 첫 CI는 required 검사가 모두 통과했다(`llm`은 base가 dev라 건너뜀, `wait_ci` 출력).

## 회고

낸 후보 10, 승인 5(기존 항목에 회차 3, 새 항목 2), 기각 5, 넘김 0. 만료할 항목은 없다(`tools/queue_open_rows.py` 출력).

| 후보 | 판정과 근거 | 간 자리 |
|---|---|---|
| `wait_ci`가 커밋 범위 없는 한도 구간을 읽지 못해 종료 4 (두 번) | 승인, 열린 항목이 이미 처방한 사건 | `wait-ci-limit-block-without-commit-range`에 두 줄, 25회차 |
| 변이 표지를 `raise TimeoutError from exc_val`로 골라 PR 직전 리뷰가 잡음 | 승인, 지침(`probes.md`)을 어겨 리뷰가 잡은 사건 | `mutation-marker-exception-name-only`에 한 줄, 3회차 |
| 리팩터링이 앞 표의 원문 아홉을 깨뜨려 첫 커밋이 막힘 | 승인, 열린 항목의 사건 | `mutation-table-checked-late`에 한 줄, 21회차 |
| 디자인 시스템 웹 편집 확인이 아티팩트 읽기를 거절당해 사람에게 물음 | 승인(고침), 원인은 확인 안 함 | 새 항목 `design-check-read-refused-for-outside-writing`, 1회차 |
| 회고의 만료 확인이 약 13K자를 싣는다 | 승인(더하는 것이라 5회차에 반영) | 새 항목 `retro-expiry-run-prints-whole-summary`, 1회차 |
| 사용자가 이 세션에서 병합하라고 한 뒤에도 인계 계기가 다시 옴 | 기각, 사용자의 말이 훅보다 앞서 처리됐고 실수나 손상이 없다 | 일지에만 |
| 잘못 초록인 시험과 HTTP로 상태를 만들지 못한 일 | 기각, 변이 검사가 잡았다 | 일지에만("고친 것") |
| 카나리아 명세 이름이 사전 검사에 걸림 | 기각, 검사가 알렸다 | 일지에만 |
| `python -c`의 줄바꿈 오류와 선택 화면 훅의 첫 차단 | 기각, 기존 검사·훅이 알렸고 다시 한 번 한 비용뿐 | 일지에만 |
| PC 차례 규칙을 모르던 다른 세션과 e2e가 겹침 | 기각, 이 저장소의 하네스 밖이고 중재 세션이 처리했다 | 일지에만 |

## 다음

- 병합 뒤 `uv run --env-file ../../../.env python tools/llm_local.py sweep`을 치고 중재 세션에 병합을 알린다.
- answer-streaming 06(위젯이 쓰는 글을 화면에 보인다)과 07(운영자 채널의 조각과 다시 연결)이 이 PR 병합으로 막힌 것이 없어진다. 나란히 여는 묶음이다. 09는 다른 세션이 열어 둔 PR 913이 맡고 있다.
- 사용자의 지시로 다음 작업은 클라우드 세션의 새 세션으로 연다. 클라우드 세션은 병합을 사용자에게 먼저 묻는다. 07의 병합 조건인 로컬 모델 시험은 키가 사용자의 PC에만 있어 PC의 세션이 마무리한다.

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
