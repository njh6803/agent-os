# 2026-12-27 평가의 출처 적중과 도구 실패와 숫자(answer-eval 03): 구현까지, 셀프 리뷰 앞에서 인계

이 세션의 지금 제목: `feature/03-source-hits-tool-failures-and-numbers`

## 사용자 프롬프트 원문

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md
>
> 다음 작업: .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md. 출처 적중과 도구 실패와 평가의 숫자
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md
> 브랜치: feature/03-source-hits-tool-failures-and-numbers
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-25-0540-evaluation-worker.md의 "다음"
> 이어받을 상태: 무거운 실행(커밋, pytest, 변이, e2e)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 제품 0.1 날짜는 사용자에게 이미 알렸으니 묻지 않는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 결정

- `create_app`에 필수 인자 `evaluation_traces`를 더했다. 실행 하나 읽기가 평가마다의 트레이스 폴더를 열어야 해서다. 그 결과 `main.py`가 바뀌어 **`-m llm`과 `-m llm_local`이 병합 조건**이다. `llm_local`은 `--yes` 없이 먼저 돌려 예상 비용을 사용자에게 보이고 확인받는다.
- 시도마다 읽은 것은 새 열 없이 `evidence_result`(JSONB)에 `reading.py`의 `AttemptReading`으로 적는다. 02가 적은 `{search, found}`도 읽힌다. 마이그레이션이 없다.
- 도구 실패는 검색 결과의 글이 아니라 기록(`ToolCalled.rule`, 바로 앞의 `ApprovalDenied`)으로 가른다(`retrieval.search_failed`).
- 출처 줄 끝은 명세대로 마침표만 견딘다(`[.]*`). 프로브 `answer_and_judge.py`는 `[.,;]*`라 다르다.
- `unexpected`(기대와 다름)는 문서 근거 검사가 있는 항목에서 답이 있고 도구 실패가 아닌데 검색 적중과 출처 적중 가운데 하나라도 맞지 않은 것이다.
- 실행 기록이 없으면 404가 아니라 `events: null`인 200이다.

## 지금 상태

- 구현과 시험 작성을 마쳤다. 커밋은 없다.
- 통과: `ruff check`, `ruff format --check`, `pyright`(0 errors), `lint-imports`(12 kept). `openapi.json`과 api-client를 다시 만들었다.
- **빨강**: `uv run python tools/check_instructions.py`가 `src/agent_os/evaluation/summary.py:73`의 `passes`를 낸다(세 값 반환 `bool | None`은 `enum.Enum`으로, `CODING_STANDARDS.md`). 부르는 자리는 `summary.py`의 `_types`와 `run_admin.py`의 `items`다.
- **아직 안 돌렸다**: pytest, `pnpm -C web verify`, 셀프 리뷰.
- 시험을 구현보다 먼저 썼지만 빨강을 실행으로 확인하지 않았다. 새 시험은 그때 없던 모듈·필드·경로를 부른다.
- 티켓의 Status는 `in-progress`이고 수용 기준 칸은 아직 안 채웠다.
- 시험의 가짜 검색 서버에 `--scripted-results`를 더했다.

## 이 세션이 고치거나 다시 한 것

- `.claude/rules/evaluation.md`의 머리(frontmatter) 고침이 한 번 거부되어, 머리 전체를 담아 다시 보냈다.
- 스크립트가 `tests/fake_evaluations.py`를 쓰다 `OSError`가 한 번 났다. 파일은 그대로였고 다시 돌려 지났다.
- pytest 슬롯을 요청했지만 신호가 오기 전에 인계해 요청을 거둔다. 새 세션이 다시 요청한다.

## 인계 지시문

```
다음 작업: .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md. 출처 적중과 도구 실패와 평가의 숫자
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md
브랜치: feature/03-source-hits-tool-failures-and-numbers
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-27-1645-evaluation-source-hits.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-27-1645-evaluation-source-hits.md. 리뷰 반영 때 tools/check_instructions.py의 빨강 한 건(summary.py의 passes를 Enum으로)을 함께 고친다. pytest와 pnpm verify는 아직 한 번도 안 돌렸다. 무거운 실행(커밋, pytest, 변이, e2e)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 제품 0.1 날짜는 사용자에게 이미 알렸으니 묻지 않는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T07:46:57Z

## 이어받은 세션: 셀프 리뷰(2026-12-27 1650경)

> 사용자: (next-session 지시문을 붙여 넣었다. 위 "인계 지시문"과 같은 글이다.)

셀프 리뷰 두 축(base `d2f6cab2`, 수정 25개, 커밋 0개, 미추적 7개). Critical과 Major는 없었다.

- 고친 것: 번호 목록(`1.`·`1)`)을 붙인 출처 줄을 지어낸 출처로 세던 것(명세 축, 고치기 전에 `cited`를 불러 재현했다). `passes`를 `CheckOutcome` Enum으로(`check_outcome`). `SourceVerdict`를 `SourceOutcome`으로(용어집의 '판정'은 사람과 모델이 적는 것). `EvaluationAdmin.run`을 `read_run`으로. 404 시험이 문구까지 단언. `asyncio.to_thread`를 저장소 관례인 `anyio.to_thread.run_sync`로. `_types`의 안 쓰는 `rounds` 제거. 시험 도우미 `metered`를 `evaluation_support.py`로. 새 시험 파일을 `admin.md`·`worker.md`의 `paths`에. 문서 문장 넷(`source_lines.py` 독스트링 둘, `search_failed` 독스트링, `admin.md`의 "빈 200").
- 남긴 것: 검색 횟수 분포를 모든 자리가 돌기 전에는 비운다(명세의 "앞쪽 유형의 숫자만 나와 잘못 읽게 된다"가 분포에도 걸린다). `tool_failures`는 답이 있는 자리만 센다(명세 "도구 실패는 답이 있으므로 여기 들지 않고 따로 적는다"). 판단 항목 Nit(`Checks`의 데이터 뭉치와 이름, `reading_of`의 자리, worker 중단 흉내의 monkeypatch, `read_evaluation`의 `try` 범위).
- PR 직전 리뷰에 밀 주장(이번에 새로 쓴 문장):
  - `source_lines.py` 모듈 독스트링: "여기는 명세를 따라 그 프로브와 다르게 읽는 자리가 있다. 줄 끝은 마침표만 견디고(프로브는 `[.,;]*`), 번호 목록 기호를 견디고, 긴 줄과 빈 제목을 거르며, 모양만으로 알아볼 수 없는 출처 줄을 따로 다룬다."
  - `_pattern` 독스트링: "줄 앞의 목록 기호(번호 목록의 `1.`·`1)`도)와 줄 끝의 마침표는 견딘다."
  - `search_failed` 독스트링: "승인 거부 뒤 처음 오는 도구 호출은 승인한 사람이 거부한 것이다."
  - `admin.md`: "관리 경로 가운데 실행 하나 읽기만 연다", "`events`가 `null`인 200이다."

- 카나리아(`tools/canary.py`, claude 2.1.325) 셋이 통과 4였다. 명세는 `.scratch/answer-eval/probes/canary/`의 `evaluation_rule_layer`·`admin_rule_evaluation_run_routes`·`worker_rule`이다. 앞의 둘은 새로 쓴 문장을 함께 묻게 질문을 넓혔다. `admin.md`를 원천으로 든 다른 명세(대화 목록, 백업, 평가 세트 경로 등)는 그 문장이 바뀌지 않아 돌리지 않았다.

리뷰 반영 뒤에 돌린 시험은 평가와 관리 API, 채널, 권한의 파일이고 1 failed, 934 passed였다. 실패는 응답에 `unexpected` 수가 생겨 옛 기대값이 틀린 것이라, 기대값을 고치고 `tests/test_evaluations_http.py`만 다시 돌려 16 passed였다.

변이 표(`.scratch/answer-eval/probes/source_hits_mutations.toml`, 7개)를 쓰다가 빈 자리를 하나 찾았다. 기대한 문서를 출처로 적었지만 검색 결과에 기대한 구절이 없었던 답을 "맞지 않음"으로 세는지 보는 시험이 없어, `tests/evaluation/test_summary.py`에 `check_outcome` 시험을 더했다. 표는 `--check`로 원문만 확인했고, 시험과 변이는 슬롯을 받은 뒤에 돌린다.

슬롯을 받아 돌린 변이 7개가 모두 빨개졌다. 3번은 pytest가 첫 실패에서 멈춰 고른 표지(`[12) ]`)가 아닌 `[1. ]` 사례가 먼저 실패해, 표지를 고쳐 그것만 다시 돌렸다.

첫 커밋 시도는 둘로 막혔다. 변이 4번의 표지가 호출 한 토막 모양이라 `--staged`가 막았고(대기열 579의 검사), `At index 0 diff:`를 앞에 붙여 고친 뒤 4번만 다시 돌렸다. 전체 pytest 10,855개 가운데 `tests/widget_admin/test_operator_login.py`의 제한 시간 시험 하나(`login_timeout=0.3`)가 실패했는데, 첫 요청이 대역에 닿은 기록이 없었다. 이번 변경이 건드리지 않은 코드이고, 그 파일만 다시 돌려 25개가 통과했다.

둘째 시도가 통과해 `60680d66`이 됐다(19:26, pre-commit 전체). 시작 전에 origin/dev의 문서 커밋 하나(`5633fc89`)를 빨리 감기로 가져왔다.

### 이 세션이 번복하거나 고친 것

- 변이 표의 표지 둘(3번, 4번)을 처음 고른 것과 바꿨다.
- 앞 세션의 시험에 빈 자리(출처 적중인데 검색 적중이 아닌 답)가 있어 `check_outcome` 시험을 더했다.

### 남은 회고 후보

- `tests/widget_admin/test_operator_login.py`의 제한 시간 시험이 `login_timeout=0.3`이라 전체 검사의 부하에서 한 번 실패했다. 대기열에 같은 모양(`.claude/rules/tests.md`의 시간 단언, 대기열 332·306)이 있는지 보고 회차를 센다.

## 인계(커밋 뒤, 2026-12-27)

세션 컨텍스트가 문턱을 넘어 `커밋 뒤` 경계에서 넘긴다. 넘기기 전 이 세션의 제목은 `feature/03-source-hits-tool-failures-and-numbers`였다.

```
다음 작업: .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md. 출처 적중과 도구 실패와 평가의 숫자
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md
브랜치: feature/03-source-hits-tool-failures-and-numbers
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-27-1645-evaluation-source-hits.md
이어받을 상태: 인계: 커밋 뒤. 구현과 셀프 리뷰 반영, 변이까지 커밋 60680d66에 들었고 아직 푸시하지 않았으며 PR도 없다. 남은 단계는 티켓의 수용 기준 칸과 Status done, plan_table 커밋, PR 직전 리뷰(일지의 "PR 직전 리뷰에 밀 주장"), 병합 조건 시험, PR, CI와 리뷰 반영, 병합, 뒷정리다. 일지의 이 인계 절은 커밋하지 않은 채라 이어서 쓰고 커밋한다. 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 제품 0.1 날짜는 사용자에게 이미 알렸으니 묻지 않는다. 일지는 docs/journal/2026-12-27-1645-evaluation-source-hits.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T10:39:50Z

인계 못함 커밋 뒤: 열기가 `page=` 뒤에 멈췄다. 오류는 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다 … 지시문 입력창 가까이에 '환경:' 버튼이 4개다. 어느 것이 새 세션의 것인지 가를 수 없다"이고 보내지 않았다. 제목을 되돌리고 이 세션에서 잇는다. 새 세션 화면에 남은 지시문은 보내면 같은 브랜치의 세션이 둘이 되니 사용자에게 보내지 말라고 알린다. 회고 때 볼 것: `open_session.ps1`의 환경 버튼 판정(rag-engine에 `chore/open-session-folder-checkbox` 세션이 비슷한 것을 고치고 있다).

## PR 직전 리뷰(2026-12-27)

`coderabbit-review` 서브에이전트가 `5633fc89..60680d66`을 봤다. CLI 0.7.5(`Plan: Free`, `Seat: not assigned`)가 끝까지 돌아 `review_completed`를 냈고 지적은 2건이었다. 둘 다 오탐이다. "가변 자리를 되풀이하면 느려진다"는 지적은 `content.py`가 같은 자리를 두 번 적지 못하게 거절해 성립하지 않고(서브에이전트가 실행해 확인), "답 없는 시도에도 적중을 적는다"는 지적은 `read_attempt`가 답이 없으면 조각만 채우고 `summarize`도 답 있는 자리만 세서 성립하지 않는다.

서브에이전트가 손으로 대 보다 Minor 셋을 더 찾았고 셋 다 문장이 틀린 것이라 고쳤다.

- `search_failed` 독스트링: "승인 거부 뒤 처음 오는 도구 호출은 승인한 사람이 거부한 것이다" → "그 결정이 답한 호출이라 서버에 가지 않았다". 상한 넘음이나 운영자 `deny`가 승인자의 거부보다 먼저 거부할 수 있다(`core/run.py`의 `_call`을 읽었다).
- `_pattern` 독스트링: "주지 않으면 그 자리에 무엇이 와도 맞는다" → 갱신일 자리는 날짜 꼴만 맞는다.
- `MAX_LINE_LENGTH` 주석과 명세의 "제곱으로 늘어": 자리를 가르는 글자가 없는 모양에 숫자만 이어지는 줄은 길이가 두 배면 일곱에서 여덟 배가 걸렸다(직접 다시 쟀다. 명령은 `.scratch/answer-eval/probes/README.md`의 "손으로 본 것"). 명세에 그 경우를 더했다.

남긴 것: 그 느려짐은 코드로 막지 않았다. 답에 숫자 수백 자가 이어지는 줄이 있어야 해서 날 가능성이 낮다고 본다(어림). 서브에이전트가 낸 막는 법(제목을 주지 않은 식에서 위치 묶음 빼기)은 해 보지 않았다.

티켓의 수용 기준 칸 19개를 표시하고 `Status: done`으로 바꿨다. `.py`의 주석과 독스트링이 바뀌어 이 커밋은 pre-commit 전체를 돈다.

로컬 모델 시험의 예상 비용(`--yes` 없이 쳐 본 것, 아무것도 띄우지 않았다): RTX A5000 파드 2개면 어림 30분 $0.27, 최악 90분 $0.81. 재고가 없으면 RTX 3090, A40 순으로 시도하고 가장 비싼 경우 최악 $1.77이다. 사용자 확인을 받은 뒤에 `--yes`로 돌린다.

회고 후보: `tools/llm_local.py run`은 `--yes` 없이 예상 비용만 볼 때도 안에서 `pytest --collect-only`를 부른다. 무거운 실행의 차례를 맞추는 동안 그것을 모르고 쳐(19:52) 다른 세션의 전체 커밋과 겹쳤다(중재 세션이 알렸고 여유 메모리 4GB였다고 했다).

> 사용자: 응

(위 "로컬 모델 시험을 위해 Runpod 서버를 빌려도 될까요(어림 $0.27, 최악 $1.77)?"에 대한 답이다. 이번 한 번의 실행에 대한 확인이고, 다시 띄우면 다시 묻는다.)

## 병합 조건 시험(2026-12-27)

둘째 커밋 `7ffdf7ce`는 pre-commit 전체를 통과했다(카나리아 명세 모양과 헌법 판 검사만 해당 파일이 없어 Skipped, web-verify 554.7초, pytest 857.5초). 그 전에 커밋 메시지 파일을 새로 쓰지 못한 채 커밋을 한 번 시작해 바로 멈췄다(만들어진 커밋 없음).

`uv run --env-file ../../../.env pytest -m llm`(커밋 `7ffdf7ce`): 24 passed, 6분 37초. `LLM 토큰 합계 271,058(입력 265,727, 출력 5,331). 트레이스 30개, 모델 호출 64건.` 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다고 찍혔다.

`tools/llm_local.py run --yes`(커밋 `7ffdf7cebf59d7684e99b199c92d992c6a16500a`): 4 passed, 종료 코드 0. 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`·`openai/gpt-oss-20b`, 엔진 vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`), GPU A40 공유 1대, 걸린 시간 369.4초, 단가 시간당 $0.59(단가표 2026-11-13). `LLM 토큰 합계 6,328(입력 6,191, 출력 137). 트레이스 2개, 모델 호출 4건.` RTX A5000·RTX 3090·A40 두 대 조합은 재고 부족(400)으로 뜨지 않았다. A40 두 대 시도에서 첫 서버만 만들어졌는데(`wnz84qxj77ob1f`), 끝난 뒤 Runpod의 파드 목록이 비어 있어 남지 않았다.

`pnpm -C web/apps/admin exec playwright test`(커밋 `7ffdf7ce`): 21 passed, 1.6분. 서버 라우트와 api-client를 고쳐서 돌렸다.

## PR과 봇 리뷰(2026-12-27)

PR [#794](https://github.com/njh6803/agent-os/pull/794)를 base `dev`로 열었다. 헤드 `c260480`에서 CI의 검사는 모두 SUCCESS이거나 SKIPPED였다(`llm`은 SKIPPED). claude-review는 "지적 없음"이었다. CodeRabbit은 OSS 무료 리뷰 한도("Next included review available in 21 minutes", 2026-12-27T12:55Z)에 걸려 첫 리뷰가 없었다. `tools/wait_ci.py`는 종료 4("리뷰가 요청되지 않았다")로 끝났다. 코드는 바꾸지 않았고, 이 일지와 회고 항목의 푸시 뒤에 `@coderabbitai review`를 다시 남긴다. 로컬 모델 시험 기록은 뒤의 커밋이 문서만이라 유효하다.

`c7e345e2`를 올리고 다시 요청하자 CodeRabbit의 첫 리뷰가 왔다(Major 1, Minor 2). claude-review 둘째 회차는 Minor 1, Nit 2였다.

- **Major, 고침.** 자리를 가르는 글자가 없는 출처 줄 모양에 긴 숫자 줄이 오면 정규식 백트래킹이 2,000자에 수십 초가 걸리고, worker가 그것을 동기로 판독한다. 명세는 이 한계를 적어 두고 넘어갔었다. 판독기를 "닿을 수 있는 위치의 집합"으로 바꿨다. 옛 판과 무작위 60,000회(출처 줄을 알아본 회차 34,802회)를 대조해 답이 같았다(스크래치 스크립트, 옛 판은 `c7e345e2`의 `source_lines.py`).
- **Minor, 고침.** 변이 표지가 매개변수 ID뿐이던 자리에 단언의 문구를 더했다.
- **Minor, 동작 유지.** 답 없이 끝난 실행의 도구 실패는 "실패"에만 센다. 명세 문장을 분명히 하고 시험 하나로 고정했다.
- claude-review의 Minor·Nit 셋은 보류하고 이유를 PR 코멘트에 적었다. 로컬 모델 시험의 범위(`adapters`, `core`, `channel`, `main.py`)는 건드리지 않아 기록은 유효하다.

반영 뒤 검사: 새 시간 시험은 옛 판독기에서 18.3초로 빨강이었고 새 판독기에서 통과했다. 평가 시험 149 passed, pyright 0, ruff·lint-imports 통과, 변이 7 모두 빨강(표지 확인).

`7a2514a8`의 재리뷰는 CodeRabbit의 무료 한도에 걸려 돌지 못했다. 반영한 지적의 스레드 둘(Major, 변이 표지)에 답글을 달았고, CodeRabbit이 그 커밋의 파일을 열어 확인한 뒤 둘 다 해결 처리했다. claude-review는 그 커밋에 "지적 없음"이었다. Major 답글의 단서(전체 시간은 조각 수와 줄 수에도 따른다)는 명세 문장을 좁혀 반영했다. 첫 리뷰 본문에만 있던 참고 지적(대기열 0565의 회차 표기)은 놓쳤다가 이 커밋에서 고쳤다.

## 회고

후보 여섯, 승인 4 · 기각 2 · 넘김 0.

- **승인.** 커밋 메시지 파일이 거절된 채 `git commit -F`가 옛 파일로 시작됐다. 막는 훅 후보라 세는 항목이다(더하는 것, 손상 없음). `commit-message-file-older-than-head`, 1회차.
- **승인(고침, 이 세션에서는 반영하지 않음).** 인계 열기가 '환경:' 버튼 4개를 가르지 못했다. `open-session-env-button-not-found`, 8회차. 이 PR의 범위 밖이다.
- **승인(회차).** 예상 비용을 보려던 `llm_local.py run`이 `pytest --collect-only`를 불러 다른 세션의 전체 커밋과 겹쳤다. `run-checks-out-of-memory-with-parallel-sessions`, 12회차.
- **승인(회차).** 명세의 "제곱으로 늘어"가 쉼표 줄에서 잰 결과를 모든 줄로 넓혀 적었고 PR 직전 리뷰가 잡았다. `0565`, 10회차(179의 17회차). 사실은 이 PR에서 고쳤다.
- **기각.** `tests/widget_admin/test_operator_login.py`의 `login_timeout=0.3` 시험이 전체 검사 부하에서 한 번 실패했다. 닫힌 306이 받아들인 종류라 일지에만 적는다.
- **기각.** 커밋의 인용 대조 경고 2건(도구 출력과 내 질문의 인용)은 막지 않는 알림이 제 몫을 했다.

## 다음

PR [#794](https://github.com/njh6803/agent-os/pull/794)를 병합한다. 병합 뒤 `tools/llm_local.py sweep`. 그 뒤 `answer-eval`에서 막힘이 없는 티켓은 04(단독 배포 compose와 모델 넷), 06(도구·글귀 검사와 반복), 08(멈춤·다시 돌리기), 13(평가 지우기)이다(05는 04가 먼저다). 지시문은 이 넷을 나란히 여는 묶음으로 내되, 내기 직전에 이미 도는 세션을 뺀다.

PR 봇이 낸 것 가운데 뒤로 넘긴 일: 06이 검사 칸을 더할 때 `EvaluationItemRow`와 `EvaluationRun`의 검사 칸을 공용 모델로 모을지 본다. 화면 티켓이 응답을 읽기 전에 `EvaluationRun.item_id`(`item.id`와 같은 값)를 뺄지 정한다.
