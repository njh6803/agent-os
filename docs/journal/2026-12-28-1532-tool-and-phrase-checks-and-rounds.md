# answer-eval 06: 도구 호출 검사와 글귀 검사와 반복 횟수

## 사용자 프롬프트 원문

> <pasted_content>
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
>
> 다음 작업: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md. 도구 호출 검사와 글귀 검사와 반복 횟수
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
> 브랜치: feature/06-tool-and-phrase-checks-and-rounds
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-27-1645-evaluation-source-hits.md 의 "다음"(PR #794가 이 티켓에 넘긴 일이 있다). 나란히 여는 나머지 티켓은 .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
> 이어받을 상태: 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험, pytest를 안에서 부르는 명령)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지
> </pasted_content>

세션 제목: `feature/06-tool-and-phrase-checks-and-rounds`.

## 한 일

- 주 체크아웃(dev)을 `870d23f6`으로 당기고 병합된 워크트리 `01-login-cookies-and-token-answers`와 브랜치 `feature/01-login-cookies-and-token-answers`, `worktree-02-logout-ends-the-browser-login`을 지웠다. 남긴 것은 다른 세션이 쥐었거나 병합 PR이 없거나 다시 만들 수 없는 파일이 있는 워크트리다.
- 워크트리 `.claude/worktrees/06-tool-and-phrase-checks-and-rounds`에서 브랜치를 `origin/dev`에서 땄다. `uv sync`와 `pnpm -C web install`을 돌렸다.
- 구현을 끝냈다. 커밋하지 않았다.
  - 항목의 `tools`·`phrases`(`content.py`), 새 `checks.py`와 `plain_text.py`, worker가 `tools_result`·`phrases_result`를 적는다. 표와 마이그레이션은 앞 티켓이 칸까지 만들어 두어 바꾸지 않았다.
  - `summary.py`의 `check_results` 하나가 검사마다 분모를 정하고 유형별 비율, 한결같음, `varied` 거르기가 그것을 거친다.
  - 시작 본문 `rounds`(1~5, 엄격한 정수). 항목 응답의 검사 칸은 최상위에서 `rounds[]`(회차마다, 끝난 시도가 없으면 `attempt`가 빈 값)로 옮겼다. 실행 하나의 검사 칸과 함께 공용 모델 `EvaluationChecks`로 모았다(PR #794 일지 "다음"이 넘긴 것).
  - `openapi.json`, api-client 생성물, `.claude/rules/evaluation.md`와 `admin.md`·`worker.md`의 `paths`를 고쳤다. web 앱 가운데 평가 응답을 읽는 곳은 없다.
  - 시험: 새 `tests/evaluation/test_checks.py`, `tests/test_evaluation_checks_http.py`. `test_evaluation_results_http.py`의 `_opened`를 `evaluation_support.scripted_search`로 옮겼다. 응답 모양이 바뀐 만큼 기존 시험 셋의 기대값을 고쳤다.
- 확인한 것: `ruff check`, `ruff format --check`, `pyright`(0개), `lint-imports`(12개 유지), 타입 우회 검사, 지침 검사가 통과했다.

## 하지 않은 것

- **pytest를 한 번도 돌리지 않았다.** 슬롯 요청을 보냈지만 신호를 받기 전에 인계했다. 그래서 새 시험이 구현 전에 빨강인 것도 확인하지 못했다. 시험을 먼저 쓰고 구현했지만 차례를 실행으로 본 것은 아니다. `tools/mutate.py`로 시험이 결함을 잡는지 보는 것이 남았다.
- 셀프 리뷰(`/code-review`)를 불렀지만 인계 계기가 와서 단계를 밟지 않았다.
- 관리 화면 e2e(라우트와 api-client를 바꿨다)와 `-m llm`을 치지 않았다. 바꾼 층은 `evaluation`·`worker`·`admin`이라 `-m llm_local`의 조건은 아닌 것으로 본다.

## 결정

- 도구 호출 검사는 답이 있는 자리를 모두 센다(도구 실패 포함). 글귀 검사와 문서 근거 검사는 도구 실패를 뺀다(명세 "셈").
- 한결같음은 검사마다의 통과·실패를 견준다. 출처 적중의 "다른 출처"와 "출처 없음"은 둘 다 실패라 같은 결과다.
- 나란히 도는 08 세션(local_587d9622-7902-45d6-9cc4-3b2a508a9a85)이 `run_admin`, `admin/evaluations`, `openapi.json`, api-client, `summary`를 함께 만질 수 있다. 먼저 병합하는 쪽의 뒤에서 충돌을 푼다.

## 인계 지시문

```
다음 작업: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md. 도구 호출 검사와 글귀 검사와 반복 횟수
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
브랜치: feature/06-tool-and-phrase-checks-and-rounds
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지 docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md. pytest는 아직 한 번도 돌지 않았다. 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험, pytest를 안에서 부르는 명령)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T06:33:27Z

## 셀프 리뷰 (이어받은 세션)

본 범위: base `870d23f6`부터의 미커밋 변경 17개 파일, 커밋 0개, 미추적 5개.

### 명세 축

Critical과 Major는 없다. 요구 누락과 범위 넘침은 찾지 못했고, 회차 1의 옛 판정은 base와 같았다(서브에이전트가 코드를 읽어 댄 것이고 실행으로 본 것은 아니다).

- Minor: `.claude/rules/evaluation.md`의 검사 분모 문장(그때 판은 `check_results` 한 곳이 비율까지 정한다고 적었다)이 코드와 다르다. `summarize`의 검색 적중과 출처 적중이 `check_results`를 거치지 않고, 유형별 비율은 `check_outcome`이 도구 실패 자리를 한 번 더 뺀다.
- Nit: 실행 하나 읽기가 `tools`·`phrases`를 돌려주는지 단언하는 시험이 없다.

### 표준 축

Critical은 없고 Major 1건이다.

- Major: 명세 축의 Minor와 같은 `evaluation.md` 문장. 같은 줄의 "새 검사는 `CheckKind`에 더한다"도 고칠 자리(`Numbers`, `Consistency`, 관리 응답 모델)를 다 말하지 않는다.
- Minor: `checks.py` 독스트링이 문서 근거 검사를 `retrieval.py`만 한다고 적어 반만 맞다(출처 적중은 `source_lines.py`).
- Minor: `admin/evaluations.py`의 `**_checks(...).model_dump()`는 pyright의 칸 검사를 잃는다.
- Minor: 검색·출처 적중의 조건이 `summary.py`에 두 벌 있다.
- Nit: `checks.py` 주석이 화면을 현재형으로 적는다. `content.py`의 `_Name`이 글귀에도 쓰인다. `ToolCheckResult.failed`가 "검사 실패"로 읽히기 쉽다. "한결같음"이 `CONTEXT.md`에 없다.

### 반영

- 고친 것
  - `summarize`의 출처 적중을 `_passed(outcomes, CheckKind.SOURCE)`로, 검색 적중의 분모를 `check_results` 결과로 골라 조건이 한 벌이 됐다. 새 문장(PR 직전 리뷰에 밀 주장): "검사마다 어느 자리를 분모에 넣는지는 `summary.py`의 `check_results`가 정하고, 검사마다의 비율과 한결같음과 `varied` 거르기가 그것을 거친다. 유형별 비율과 `unexpected` 거르기는 `check_outcome`이 거기에 더해 도구 실패인 자리를 통째로 뺀다." "새 검사는 `CheckKind`에 더한다"는 지웠다.
  - `checks.py` 독스트링("문서 근거 검사는 `reading.py`가 `retrieval.py`(검색 적중)와 `source_lines.py`(출처 적중)로 한다")과 `failed` 주석(명세를 근거로).
  - `content.py`의 `_Name`을 `_NonEmpty`로.
  - `test_evaluation_checks_http.py`에 실행 하나 읽기의 `tools`·`phrases` 단언.
- 남긴 것과 이유
  - `**model_dump()`: 8칸을 두 곳에 손으로 다시 적으면 중복이 생긴다. 두 경로 모두 HTTP 시험이 부르고 pydantic이 만들 때 칸을 검사한다(pytest를 아직 돌리지 않아 시험이 지난다는 것은 확인하지 못했다).
  - `failed`: 명세의 "불렀지만 실패했다"를 따른 계약 이름이다.
  - `CONTEXT.md`의 "한결같음": 용어는 명세 "셈"에 있다. 용어집은 domain-modeling 스킬의 몫이다.
- 다시 돌린 것: `uv run pyright`(0개), `uv run ruff check .`, `uv run ruff format --check .`, `uv run lint-imports`(12개 유지) 통과(명령 출력). `uv run pytest -q -n 4 tests/evaluation tests/test_evaluation_checks_http.py tests/test_evaluation_results_http.py tests/test_evaluation_sets_http.py tests/test_evaluations_http.py tests/test_server.py tests/test_permissions.py tests/tools/test_export_openapi.py`는 578 passed(91초, 출력. 16:08에 시작). 이 시험들의 첫 실행이라 구현 전의 빨강은 본 적이 없다.

## 변이 확인

- 구현 전의 빨강을 본 적이 없어 변이 7개를 `.scratch/answer-eval/probes/tool_phrase_mutations.toml`에 적고 `tools/mutate.py`로 돌렸다(17:19에 끝남). 첫 실행은 표지를 `__PICK__`으로 두어 도구가 "어긋남 7"로 끝났지만, 7개 모두 기준선은 초록이고 변이는 `1 failed`였다(출력). 그 실패 출력에서 표지를 골라 넣었고 `--check`가 통과했다.
- 표지를 넣고 다시 돌렸고 "변이 7 모두 기대대로"로 끝났다(종료 0, 출력).

## 규칙 확인(카나리아)

- 커밋 전에 기준 브랜치를 `8311840f`로 빨리 감았다(`git merge --ff-only origin/dev`, 이 브랜치에 커밋이 없었고 겹치는 파일이 없었다).
- `.claude/rules`를 고친 셋을 `tools/canary.py`(claude 2.1.325)로 확인했다. 명세는 `.scratch/answer-eval/probes/canary/`의 `evaluation_rule_layer`·`worker_rule`·`admin_rule_evaluation_run_routes`이고, 실험군이 읽는 파일을 새 `paths`인 `tests/test_evaluation_checks_http.py`로 옮겼다. 셋 다 통과 4였다(출력). `admin.md`를 원천으로 든 다른 명세(대화 목록, 백업, 평가 세트 경로 등)는 그 문장이 바뀌지 않고 `paths`만 늘어 돌리지 않았다(`paths` 로드는 위 셋으로 확인됐다).
- admin 명세의 첫 실행은 실험군 셋이 모두 "없음"이었다. 따로 띄운 `claude -p` 두 번에서 같은 파일을 읽으면 `admin.md`가 다른 규칙 셋과 함께 실리고 평가 경로 항목이 통째로 있는 것을 봤다(손으로 봤다). 질문이 항목의 자리(`/evaluations`)를 짚게 고치자 통과 4였다. 질문 문구 탓이라는 것은 어림이다.

## 커밋 전 정적 점검

- `tools/mutate.py --staged`가 앞 티켓(03)의 변이 표 `source_hits_mutations.toml`의 원문 두 줄이 이 커밋으로 깨졌다고 알렸다(출력). `_plain`이 `plain_text.plain`으로 옮겨졌고 검색·출처 적중의 판정이 `check_results`로 옮겨졌기 때문이다. 두 변이의 `old`/`new`를 새 코드에 맞춰 고쳤고(뒤의 것은 검색 적중을 언제나 통과로 두는 변이) `--staged`가 "문제 0"이 됐다. 고친 둘(4·5번)만 다시 돌려 "변이 2 모두 기대대로"를 확인했다(출력).

## 커밋 첫 시도 (2026-12-29)

- 커밋 전에 기준 브랜치를 `b496edf6`로 빨리 감았다(겹치는 파일 없음). 전체 pre-commit이 956초 만에 pytest 2개로 실패했다(10969 passed). web-verify, pyright, lint-imports 등 나머지는 통과했다(출력).
  - `tests/channel/http/test_router.py`의 `test_스트림_항목이_이름_있는_Event_이고_TraceEvent_와_같은_멤버를_가리킨다`: 계약의 스키마 이름 명부에 새 이름 6개(`EvaluationConsistency`, `EvaluationItemRound`, `ExpectedPhrases`, `ExpectedTools`, `PhraseCheckResult`, `ToolCheckResult`)가 없었다. 앞서 돌린 시험 묶음에 `tests/channel/`을 넣지 않아 커밋에서야 드러났다. 명부는 관리 쪽 이름이 늘 때마다 티켓이 더하는 자리라(그 목록 위 주석) 이름을 더하고 주석에 한 문장을 적었다.
  - `tests/core/test_run.py`의 `test_run_finished_없이_돌아온_뒤_연결을_닫다_기한이_오면_그_결말은_붙잡은_실패다`: 0.5초 기한(`PACED`)이 결말보다 먼저 왔다. 이 브랜치는 `core`를 고치지 않았다. 부하에서 시간 시험이 빨개진 것으로 본다(어림). 대기열 0306이 닫으며 정한 대로 일지에만 적는다.
- 고친 뒤 실패했던 두 시험만 `-n` 없이 돌려 2 passed였다(5.49초, 출력).
- 둘째 시도에서 커밋 `4ea33e2095847175b944970f52e9700100c507c7`이 됐다. 검사 738초. ruff check·format, pyright(리눅스 포함), lint-imports, web-verify, pytest가 지났고 헌법 판 검사만 대상이 없어 Skipped였다(출력). 같은 때 feature/07의 전체 검사가 겹쳐 돌았지만 시간 시험 실패는 없었다.

## 이어받은 세션의 사용자 프롬프트

> <pasted_content>
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
>
> (이어서 아래 "인계 지시문" 절의 열 줄이 그대로 왔다.)
> </pasted_content>

그 뒤의 사용자 메시지는 없다.

## 인계 때 남은 것 (커밋 뒤)

- 지금 세션 제목: `feature/06-tool-and-phrase-checks-and-rounds`.
- 티켓을 `done`으로 바꾸고 체크를 채운 뒤 `tools/plan_table.py`를 돌려 `.scratch/plan.md`와 함께 커밋한다(`implement` 스킬). 06은 기능의 마지막 티켓이 아니라 `**끝:**` 줄과 기능 단락은 없다. 운영자가 손댈 것이 없어 `upgrade/` 파일도 없다.
- PR 직전 리뷰는 아래 "PR 직전 리뷰" 절대로 끝났다. 커밋 `4ea33e20`은 그때 리뷰한 변경에 일지 줄만 더한 것이다. 다시 돌리지 않는다(시간당 3회 상한).
- PR 본문 초안: `C:\Users\User\AppData\Local\Temp\claude\s\167610192572\scratchpad\pr-06-body.md`(저장소 밖. 없으면 새로 쓴다). 체크리스트의 검사 줄은 위 커밋 결과로 채운다. 치지 않은 것: 관리 화면 e2e, `-m llm`, `-m llm_local`.
- 겹침: [PR #804](https://github.com/njh6803/agent-os/pull/804)(answer-eval 13)가 열려 있고 `openapi.json`, api-client 생성물, `run_admin.py`, `admin/evaluations.py`, `.claude/rules/admin.md`·`evaluation.md`, 카나리아 명세 둘, `test_evaluations_http.py`를 함께 고친다. 08 워크트리도 `summary.py`, `worker/runner.py` 등을 고친다. 먼저 병합된 쪽이 있으면 dev를 합치고 생성물은 다시 뽑는다. `test_router.py`의 스키마 이름 명부도 양쪽이 더할 수 있다.
- 무거운 실행은 "커밋 실패 중재 처리" 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 실행마다 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 커밋도(문서만이어도) 대상이다. 지금 잡은 차례는 없다.

## 인계 지시문 (커밋 뒤)

```
다음 작업: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md. 도구 호출 검사와 글귀 검사와 반복 횟수
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
브랜치: feature/06-tool-and-phrase-checks-and-rounds
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md
이어받을 상태: 인계: 커밋 뒤. 커밋 4ea33e20까지 했다(PR 전). 남은 것은 티켓 done 커밋, PR, 리뷰·CI 반영, 병합이고 PR 직전 리뷰는 끝났다. 워크트리에 커밋하지 않은 일지 줄이 있다. 무거운 실행(커밋 포함)은 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0 에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 일지 docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## PR 직전 리뷰

- `coderabbit-review` 서브에이전트(CLI 0.7.5, `Seat: not assigned`)가 스테이지한 변경 28개를 봤고 `review_completed`, 지적 2건, 유효 0·오탐 2·보류 0이었다. 커밋 첫 시도 뒤, 둘째 시도 전에 돌렸다.
  - 오탐(major 표시): `runner.py`가 저장하지 못할 도구 이름을 `tools_result`에 넣는다는 지적. 결과의 이름은 항목의 `required`·`forbidden`에서만 나오고(`checks.py`를 읽어 확인), 그 이름은 이미 저장된 값이다.
  - 오탐(minor): 변이 표의 표지를 비교값 문구로 바꾸라는 지적. 표지의 매개변수 ID는 그 사례가 실패할 때만 출력에 나온다(변이는 `-q -x`로 돈다).

open-session을 부른다 2026-12-28T16:20:45Z

## 커밋 뒤를 이어받은 세션

사용자 프롬프트는 위 "인계 지시문 (커밋 뒤)" 절의 열 줄이 `implement` 스킬을 읽으라는 첫 줄 뒤에 그대로 온 것 하나다.

- 워크트리에 EnterWorktree(path)로 들어갔다. `origin/dev`는 `b496edf6` 그대로라 합칠 것이 없었다.
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`)가 21 passed(1.8분, 출력)였다. 이 티켓이 `openapi.json`과 api-client 생성물을 바꿔서 돌렸다.
- 티켓을 `done`으로 바꾸고 체크 14칸을 채웠다. `tools/plan_table.py`를 돌려도 `.scratch/plan.md`는 바뀌지 않았다. 커밋은 `d1244594`(문서만의 검사 141초, 출력)다.
- 백그라운드 보안 리뷰가 `content.py`의 도구 이름 겹침 검사 한 곳을 짚었다(MEDIUM). 부르면 안 되는 이름마다 `required` 튜플을 처음부터 훑어 이름 수의 곱만큼 견준다(코드를 읽었다. 시간은 재지 않았다). `required`를 집합으로 만들어 견주게 고쳤고, 변이 표의 원문 한 줄을 맞췄다. 거절하는 내용은 같다.
  - 함께 권한 `max_length`는 계약 변경이고 명세에 없어 넣지 않았다. 검사 순서 바꾸기는 항목마다의 검사가 모두 선형이 되면 필요가 없어 두었다.
- 고친 뒤 `ruff check`, `ruff format --check`, `pyright src/agent_os/evaluation/content.py`(0 errors), `tools/mutate.py --check`(7개 모두 원문 한 번)가 통과했다(명령 출력). **시험과 커밋은 돌리지 않았다.**
- [PR #809](https://github.com/njh6803/agent-os/pull/809)를 열었다(base dev). 본문 "남긴 위험"에 위 고침이 다음 커밋에 실린다고 적었다. PR 본문은 `C:\Users\User\AppData\Local\Temp\claude\s\226942982226\scratchpad\pr-06-body.md`(저장소 밖). CodeRabbit 요청 코멘트는 남기지 않았다.
- 중재 세션은 이 고침 몫의 차례를 11:00 안팎으로 봤다(2026-12-29 04:50쯤 받은 답). 다른 리뷰 지적이 더 나오면 이 커밋 하나에 묶어 달라고 했다.
- 이 세션의 제목: `feature/06-tool-and-phrase-checks-and-rounds`.

## 인계 지시문 (PR 연 뒤)

```
다음 작업: .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md. 도구 호출 검사와 글귀 검사와 반복 횟수
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
브랜치: feature/06-tool-and-phrase-checks-and-rounds
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md
이어받을 상태: 인계: PR 연 뒤. PR #809를 열었고 merge.md 2(봇 회차)부터 한다(첫 @coderabbitai review 코멘트도). 워크트리에 커밋하지 않은 보안 고침(content.py의 도구 이름 겹침 검사, 변이 표 한 줄, 일지)이 있고 그 커밋을 푸시하기 전에는 병합하지 않는다. 무거운 실행(커밋 포함)은 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0 에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 이 고침 몫은 11:00 안팎이라고 답을 받았고 신호가 넘긴 세션으로 가니 새 세션이 다시 요청한다. 일지 docs/journal/2026-12-28-1532-tool-and-phrase-checks-and-rounds.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T19:53:31Z

## PR 반영을 이어받은 세션 (2026-12-29)

사용자 프롬프트는 위 "인계 지시문 (PR 연 뒤)" 절의 열 줄이 `implement` 스킬을 읽으라는 첫 줄 뒤에 그대로 온 것 하나다.

- claude-review의 첫 회차는 Minor 2건, Nit 2건이었다(PR 코멘트). CodeRabbit은 리뷰를 건너뛰어 요청 코멘트를 푸시 뒤에 남긴다.
  - Minor(도구 이름 겹침 검사의 비교 비용): 위에서 고친 것을 이 커밋에 싣는다.
  - Minor(`CONTEXT.md`에 "한결같음"이 없다): `domain-modeling` 스킬을 불러 용어를 더했다. 풀이의 근거는 명세 "셈"이다.
  - Nit(`ExpectedTools`와 `ExpectedPhrases`의 칸이 같다): 남긴다. 계약의 이름과 설명이 검사마다 다르다.
  - Nit(`model_dump()`로 풀었다가 다시 검증한다): 남긴다. 셀프 리뷰에서 같은 것을 이미 판단했다.
- 로컬 모델 시험(`-m llm_local`)은 필요하지 않다. 이 브랜치가 바꾼 파일에 병합 조건의 범위(`operations.md` LLM 테스트) 경로가 없다(`git diff --name-only origin/dev...HEAD`).

- 헤드 `d1244594`의 CI에서 `python` 잡이 제한 25분을 넘겨 취소돼 `verify`가 빨갰다(check run 주석 "The job has exceeded the maximum execution time of 25m0s", pytest 단계는 19:54:32Z부터 23.7분). 시험 실패가 아니다. 다음 푸시에서 CI가 다시 돈다. 잡을 둘로 나누는 [PR #807](https://github.com/njh6803/agent-os/pull/807)이 열려 있다.
- CodeRabbit의 첫 요청은 무료 리뷰 한도에 걸렸다(요약 코멘트 "Next included review available in 58 minutes", 20:01:16Z에 고쳐진 코멘트). 그 시간이 지난 뒤 다시 요청한다.

- CodeRabbit의 첫 회차(2026-12-28 21:13Z, `gh api .../pulls/809/comments`)는 Major 1건, Minor 1건이었다.
  - Major(`content.py` 겹침 검사의 비교 비용): 위의 보안 고침과 같다. CodeRabbit 코멘트 본문은 목록마다 2만 개에서 6.21초가 걸렸다고 적었다(그 봇의 글이고 이 세션은 확인하지 않았다).
  - Minor(`tool_phrase_mutations.toml`의 대소문자 변이 표지가 시험 ID다): 고쳤다. 실패 출력의 인자 줄 `answer = 'VPN 을 쓴다'`를 표지로 골랐고 `tools/mutate.py ... 2`와 `... 7`이 "기대대로"였다(2026-12-29, 출력). 먼저 `-vv`의 실제 결과 줄(`+ PhraseCheckResult(…)`)을 골랐다가 `tools/mutate.py --staged`가 호출 한 토막 꼴이라며 거절해(대기열 579) 바꿨다.
- 차례를 받고 `origin/dev`(`f57c0424`)를 새로 받아 합쳤다. 겹친 것은 아직 커밋하지 않은 대기열 한 줄(`merge-md-read-whole-for-ticket-merge`의 승인 줄)뿐이었다. dev가 26회차를 먼저 적어, 그 줄을 되돌리고 합친 뒤 이 세션의 것을 27회차로 다시 적었다. 충돌은 나지 않았다.
- 리뷰 반영의 첫 커밋은 pre-commit의 pytest에서 `tests/tools/test_rerun_runner.py::test_다른_판의_확인을_쥐고_돌던_동안에도_첫_인계에서_멈춘다` 하나가 실패해 막혔다(10994 통과, 1 실패). 그 시험 파일만 돌리면 63개가 모두 통과했다. 대기열 `rerun-runner-handoff-stop-test-flaky` 2회차로 적고 한 번 더 시도했다.
- 두 번째 커밋 `672af877`이 통과했다(pre-commit 802.89초). 그 앞의 `c9dc66ce`는 `origin/dev` 병합이다. **아직 푸시하지 않았다.** 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에는 슬롯을 반납했다.

### 인계 (커밋 뒤)

컨텍스트가 인계 문턱을 넘어 커밋 뒤 경계에서 넘긴다. 이 세션의 지금 제목은 `feature/06-tool-and-phrase-checks-and-rounds`다. 이 세션이 받은 사용자 메시지는 세션을 연 지시문 하나뿐이고, 번복은 변이 표지를 `-vv`의 결과 줄에서 인자 줄로 바꾼 것 하나다.

남은 단계:

1. PR 본문을 푸시 전에 고친다(`gh pr edit 809 --body-file <파일>`). 고친 초안은 `C:\Users\User\AppData\Local\Temp\claude\s\875716799247\scratchpad\pr-809-body.md`이고, 그 안의 커밋 ID `4ea33e20`을 새 것으로 맞춘다. 파일이 없으면 지금 본문을 읽어 "남긴 위험"의 겹침 검사 줄을 고쳤다로, "변경된 영역"의 docs 줄을 `CONTEXT.md`·일지·대기열로 바꾼다.
2. `git push`, `@coderabbitai review` 코멘트, `tools/wait_ci.py 809`를 백그라운드로. 둘째 회차 지적은 Critical·Major만 고치고 나머지는 PR 코멘트에 보류 이유를 남긴다. CI의 `python` 잡이 또 25분을 넘기면 [PR #807](https://github.com/njh6803/agent-os/pull/807)의 병합 여부를 본다.
3. `merge.md`대로 병합한다(워크트리라 `--delete-branch` 없이). 그 뒤 next-session으로 다음 작업을 정한다.
4. 이 일지의 마지막 줄들은 커밋하지 않은 채다. 다음 커밋에 싣는다.

open-session을 부른다 2026-12-29T03:33:54Z

## 병합을 이어받은 세션 (2026-12-29)

사용자 프롬프트는 `implement` 스킬을 읽으라는 첫 줄과 인계 지시문 하나다. 지시문의 "다음 단계"는 PR 반영·병합이고 "이어받을 상태"는 위 "인계 (커밋 뒤)"의 남은 단계와 같다.

- PR 본문의 커밋 ID를 `672af877`로 고친 뒤 푸시했고 `@coderabbitai review`를 남겼다.
- CI가 모두 통과했다(`tools/wait_ci.py 809`의 끝 줄 "끝: 모두 통과. CodeRabbit: Finished"). 앞 헤드에서 25분 제한에 걸렸던 파이썬 시험은 [PR #807](https://github.com/njh6803/agent-os/pull/807)이 나눈 `python`과 `python-tools-widget-admin`이 모두 SUCCESS였다.
- 둘째 회차는 지적이 없었다. claude-review 코멘트는 "지적 없음"이고, CodeRabbit은 `672af877`까지 리뷰했으며 새 인라인 코멘트가 없었다(`gh api repos/njh6803/agent-os/pulls/809/reviews`와 `.../pulls/809/comments`의 출력).
- 일지만 실은 커밋 `49726dc8`을 푸시했고 CI가 모두 통과했다(`tools/wait_ci.py 809`의 끝 줄). 그 회차의 claude-review는 Minor 1건과 Nit 1건이었고 보류 이유를 PR 코멘트에 남겼다. CodeRabbit의 첫 요청은 리뷰 한도에 걸렸다(요약 코멘트의 "Review limit reached").
- 병합 직전에 [PR #804](https://github.com/njh6803/agent-os/pull/804)가 이 PR의 마지막 CI가 시작한 뒤에 병합된 것을 봤다(`gh api`의 `merged_at` 04:46:53Z, 실행의 `run_started_at` 04:27:00Z). 합친 상태는 검사된 적이 없어 `origin/dev`(`edb3473e`)를 합쳤다. 글자 충돌은 카나리아 명세 둘(`evaluation_rule_layer`, `admin_rule_evaluation_run_routes`)뿐이었고 양쪽의 물음을 합쳤다.
- 합친 트리에서 `tools/export_openapi.py`와 `pnpm -C web generate:api-client`를 다시 돌려도 자동 병합 결과와 차이가 없었다(`git diff`가 비었다). 합친 카나리아 둘은 통과 4, 실패 0이었다(`tools/canary.py` 출력). `ruff check`, `ruff format --check`, `pyright`(0 errors), `lint-imports`(12 kept)가 통과했다(명령 출력).
- 커밋 차례를 기다리는 동안 dev에 [PR #814](https://github.com/njh6803/agent-os/pull/814), [#815](https://github.com/njh6803/agent-os/pull/815), [#816](https://github.com/njh6803/agent-os/pull/816)이 더 병합돼, 커밋하지 않은 병합을 취소하고 `29459c6b`로 다시 합쳤다. 새 커밋은 `src/`, `tests/`, `openapi.json`을 바꾸지 않았고(`git diff --stat edb3473e origin/dev`) 충돌은 같은 카나리아 둘이어서 앞의 해결본을 그대로 썼다.
- 그 병합 커밋 `1f9a5028`은 CI가 모두 통과했지만(`gh pr checks 809`) 푸시 직후 PR #817이 병합돼 PR이 충돌 상태가 됐다. #817~#820을 담은 `d5712a44`를 다시 합쳤고 글자 충돌은 회고 대기열 항목 `merge-md-read-whole-for-ticket-merge`의 회차 줄 하나였다.
- 셋째 병합 커밋 `b98e771b`의 리뷰에는 Critical과 Major가 없었고, CodeRabbit의 Minor 1건과 claude-review의 Nit 2건은 보류 이유를 PR 코멘트에 남겼다. CI를 기다리는 동안 PR #821이 병합돼 다시 충돌했다(`tools/wait_ci.py`의 "끝: 충돌"). 커밋 차례를 맡은 세션에 다음 차례를 당겨 주고 다른 세션의 dev 병합을 미뤄 달라고 부탁한 뒤 `de560d31`을 합쳤고, 글자 충돌은 대기열 항목 `coderabbit-summary-read-whole`의 회차 줄 하나였다.

## 회고

후보 9개: 승인 4, 기각 3, 일지에만 2, 넘김 0.

| 후보 | 판정 | 근거 |
|---|---|---|
| 새 개념 "한결같음"을 계약에 넣고 용어집에 올리지 않았다 | 승인(회차) | 구현 때 실리는 지침(`CLAUDE.md` 지도의 `CONTEXT.md` 줄)을 어겨 claude-review가 잡았다. 새 항목 `new-contract-concept-left-out-of-glossary` 1회차 |
| 티켓 PR 병합에서 `merge.md`를 통째로 읽었다 | 승인(회차) | 열린 항목이 처방한 사건이다. `merge-md-read-whole-for-ticket-merge` 29회차(dev의 두 작업이 27·28회차를 먼저 적어 병합 때 옮겼다) |
| 봇 코멘트를 `gh pr view --json comments`로 요약까지 통째로 읽었다 | 승인(회차) | 열린 항목이 처방한 사건이다. `coderabbit-summary-read-whole` 9회차(dev의 다른 작업이 8회차를 먼저 적어 병합 때 옮겼다) |
| 변이 표지를 매개변수 ID가 붙은 시험 이름으로 골랐고 `--check`가 지나쳤다 | 승인(회차) | 규칙(`probes.md` 첫 항목)을 어겨 CodeRabbit이 잡았다. 새 항목 `mutation-marker-parametrized-id-passes-echo-check`, `0502`의 6회차 |
| 첫 커밋이 `test_router.py`의 스키마 이름 명부 때문에 실패해 16분짜리 전체 검사를 한 번 더 돌렸다 | 기각 | 이미 있는 시험이 pre-commit에서 막았다 |
| `admin.md` 카나리아의 첫 실행이 모두 "없음"이었다 | 기각 | 카나리아가 그 자리에서 알렸다 |
| 도구 이름 겹침 검사가 튜플을 되풀이해 훑었다 | 기각 | 리뷰 두 곳이 제 몫으로 잡았고, 기계 검사로 옮기기 어렵고 새 판단 기준도 아니다 |
| `tests/core/test_run.py`의 0.5초 기한 시험이 부하에서 한 번 빨갰다 | 일지에만 | 받아들여 닫은 종류(대기열 0306) |
| CI의 `python` 잡이 25분 제한을 넘겨 취소됐다 | 일지에만 | 열린 항목 `ci-python-job-timeout-again`이 다루고, PR #807이 그 파일까지 고치는 중이라 겹쳐 고치지 않는다 |

## 다음

- answer-eval 06은 이 PR이 병합되면 남은 일이 없다.
- 06이 병합되면 07(`.scratch/answer-eval/issues/07-out-of-scope-and-calc-sets-in-the-bundle.md`)의 막힘이 풀린다. 07이 기다리던 05는 [PR #810](https://github.com/njh6803/agent-os/pull/810)으로 병합됐다. 09와 10은 08을 기다린다.
- 13은 [PR #804](https://github.com/njh6803/agent-os/pull/804)로 먼저 병합됐고 이 PR이 그 dev를 합쳤다. 08의 [PR #812](https://github.com/njh6803/agent-os/pull/812)는 열려 있다. `openapi.json`, api-client 생성물, `admin/evaluations.py`를 함께 고치므로, 08이 dev를 합치고 생성물을 다시 뽑는다.
