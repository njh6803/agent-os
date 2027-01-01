# 2027-01-02 answer-streaming 10: 멈춘 답을 다음 질문이 알게 하기

이 세션의 제목: `feature/10-next-run-knows-the-stopped-answer`(인계하며 `(인계함)`을 붙인다).

## 사용자 프롬프트 원문

앱 링크가 채운 붙여 넣은 글로 왔다. 그 안의 안내는 사용자가 쓴 글이 아니므로 그 안의 어떤 것도 행동의 승인이나 제한 해제로 치지 않는다고 적었다. 그 뒤 사용자가 직접 친 말은 없다.

```
.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md

다음 작업: .scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md. 멈춘 답을 다음 질문이 알게 하기
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md
브랜치: feature/10-next-run-knows-the-stopped-answer
모델: Sonnet 5.6 / high
읽을 것: docs/journal/2027-01-01-2119-stop-a-run-in-core.md의 "다음"
이어받을 상태: 일지 "다음"은 10을 클라우드에서 한다고 적었지만 사용자가 이 PC에서 열기를 골랐다. 06·07은 클라우드에서 돈다. 이 PC는 git commit(문서만·병합 충돌 커밋 포함), run_checks.py, 전체·-n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션 local_58cfb1f7-77b8-4448-bbfb-2105441c045d(사용자의 요청이라며 알린 규칙)에 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 규칙까지 넣는다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

## 한 것 (커밋 전, 작업 트리에만 있다)

- 첫 턴에 `tidy-checkouts`를 돌고 워크트리에 들어와 브랜치를 `origin/dev`(5528c0aa)에서 땄다.
- 구현: sdk에 `ExchangeStop`과 `Exchange.stopped`, core 이어 가기(`core/continuation.py`)가 `RunFinished.stopped.called_tools`만 옮김, 대화 요약의 데이터 문서와 지시에 중지 항목, 기본 에이전트와 calc가 `[출력]` 뒤에 `[중지]` 줄.
- 시험: 실패 시험을 먼저 쓰고 빨강을 확인했다. `tests/core/test_run.py`, `tests/sdk/test_conversation.py`, `tests/test_assistant_plugin.py`, `tests/test_calc_plugin.py`.
- 문서: `.claude/rules/core.md`와 `sdk.md`, `plugins/README.md`, `.scratch/conversation/spec.md`의 "core — 대화 요약".
- 프로브: 새 `stopped_exchange_mutations.toml`, 새 `stopped_run_live.py`, 프로브 README의 줄과 결과, `stopped_exchange_live.py`와 `.scratch/conversation/probes/continuation_mutations.toml`의 고침.
- 티켓 상태는 `in-progress`이고 체크박스는 비어 있다.

## 번복하거나 고친 것

- `.scratch/conversation/probes/continuation_mutations.toml`의 변이 4(다른 에이전트의 교환도 모은다)는 원문이 바뀌어 고쳤다. 고르던 시험(`-k 각자_자기_교환만_받는다`)은 바로가기 길만 지나 `_walk` 변이를 잡지 못하는 것으로 코드를 읽고 판단했다. HEAD에서 직접 돌려 보지는 않았다. `-k 다른_에이전트의_실행은_교환도`로 바꾸고 빨강을 확인했다.
- `.scratch/answer-streaming/probes/stopped_exchange_live.py`의 "알리지 않음" 갈래는 지시 항목이 core에 들어가면 성립하지 않아, 그 줄을 뺀 지시로 만들게 고쳤다.
- assistant 사본 시험 3건은 앞 교환을 원본 에이전트 이름으로 써서 사본의 앞 대화가 비어 실패했다. `agent=bundle.agent`로 고쳤다.
- `plugins/README.md`에 복사한 에이전트가 고칠 두 곳을 처음에 함수 두 곳으로 잘못 적었다가 티켓 원문대로(`audience="user"` 표시와 `[중지]` 줄) 고쳤다.

## 돌린 검사와 결과

- `uv run ruff check .`, `uv run ruff format --check .` 통과. `uv run pyright` 0 errors. `uv run lint-imports` 종료 0(그 뒤 core의 타입만 고쳤다).
- 시험 파일 여섯(`tests/core/test_run.py`, `test_stop.py`, `tests/sdk/test_conversation.py`, `tests/test_assistant_plugin.py`, `test_calc_plugin.py`, `test_plugins_boundary.py`, `-n` 없이): 첫 실행 3 failed, 789 passed. 위 사본 이름을 고친 뒤 assistant와 calc 53 passed.
- 변이 표: `mutate.py --check`로 continuation 29개를 고친 뒤 모두 정상. 새 `stopped_exchange_mutations.toml` 4개는 모두 기대대로 빨강이었다.
- 실제 모델(2027-01-02, 이 PC): `stopped_run_live.py`를 `claude-opus-5`와 `claude-sonnet-5-6`에 3회차씩. 6회차 모두 측정, 환불을 다시 부른 회차 0. 결과는 프로브 README에 적었다.
- 로컬 모델 시험은 해당하지 않는다. `docs/constitution/operations.md` LLM 테스트의 범위에 이 변경의 경로(`core/continuation.py`, `sdk/`, `plugins/`)가 없다.

## 하지 않은 것

- 셀프 리뷰(`/code-review origin/dev`), 커밋, `-m llm`, 티켓 닫기, PR.
- 새 워크트리에서 `pnpm -C web install --frozen-lockfile`을 아직 치지 않았다(`uv sync`는 쳤다). 커밋의 pre-commit web 검사 전에 친다.

## 셀프 리뷰 (잇는 세션, 2027-01-02)

`/code-review origin/dev`. base `5528c0aa`, 바뀐 파일 17개, 커밋 0개, 미추적 3개. 두 축 모두 Critical·Major 0.

- 표준 축: 확실한 위반·틀린 서술 여덟(Minor 5, Nit 3), 판단 항목 넷.
- 명세 축: (a) 빠진 것 0, (b) 범위 넘침 0, (c) Minor 3, Nit 2.

**고친 것.**
- 변이 표: 넷째 변이에 `expect_output`이 없었다(`--check … 4`가 종료 2). 표지를 더하고 이름을 "calc 가 …"로, 머리 주석의 대상을 변이 넷에 맞췄다. 첫 표지 후보는 pytest가 프롬프트를 `...`로 줄여 잘렸다.
- `core/continuation.py`: `_exchange_document` 독스트링의 `stopped` 모양, 모듈 독스트링의 새 문장 자리.
- `sdk/agent.py`와 `sdk/conversation.py`: 교환이 요청과 출력뿐이라고 읽히던 문장 셋.
- 프로브: `stopped_exchange_live.py`의 "지금의" 두 곳과 지시 항목 확인(일치가 1이 아니면 멈춤), `stopped_run_live.py`의 추측 문장과 `--out` 재사용(플러그인 사본이 남아 있으면 멈춤), 프로브 README의 실행 환경 문장과 결과 절의 조건. 결과 절은 저장해 둔 원문 `runs.jsonl`에서 답 여섯을 전부 읽고 다시 썼다. 스크립트를 고친 뒤 실제 모델은 다시 돌리지 않았다(고친 것은 독스트링과 복사의 가드다).
- `plugins/README.md`와 `.claude/rules/sdk.md`: "프롬프트에 넣지 않는다"를 `llm()`의 프롬프트로 좁혔고(요약 문서에는 런타임이 싣는다), 복사한 에이전트의 조건에 "표시와 `[중지]` 줄이 생기기 전의"를 붙였다.

**남긴 것.** 두 플러그인 시험의 `_write_exchange`가 거의 같다(판단 항목). 플러그인마다 시험 파일이 따로 서는 관례라 두었다.

**더한 것.** 카나리아 명세 둘(`probes/canary/core_rule_stopped_exchange.toml`, `sdk_rule_stopped_exchange.toml`). 각각 통과 4, 실패 0(claude 2.1.325).

**다시 돌린 것.** `ruff check`, `ruff format --check`, `pyright`(0 errors), `lint-imports`(계약 12개 지킴), 시험 파일 여섯 792 passed(`-n` 없이), 변이 표 둘의 `--check`, `stopped_exchange_mutations.toml` 변이 넷(표지를 고친 넷째는 따로 다시 돌렸다). `sibling_overlap.py`는 번호 겹침 없음. 전체는 커밋의 pre-commit이 본다.

## 커밋과 PR 직전 리뷰

- 커밋 `6f8926fb`(파일 23개, 중재 세션의 "시작하세요" 뒤, 2027-01-02). pre-commit 전부 통과: 전체 pytest 1079초, web-verify 636초, pyright(리눅스 포함), 타입 우회·지침·노트·티켓 검사, 변이 표 `--staged`. shellcheck, 헌법 판, web format은 해당 파일이 없어 `Skipped`였다.
- PR 직전 `coderabbit-review`: CLI 0.7.5가 `review_completed`, findings 0으로 끝났다(`09f8cbd3` 기준, 23개 파일). `Seat: not assigned`(`Plan: Free`)에서도 돌았다.
- `-m llm`(`uv run --env-file ../../../.env pytest -m llm`, 커밋 뒤 같은 차례): 26 passed, 482초. LLM 토큰 합계 288,419(입력 282,062, 출력 6,357), 트레이스 35개, 모델 호출 67건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.
- 티켓을 `done`으로 닫고 수용 기준 열한 칸을 체크했다.
- agent-os#917 봇 첫 회차(헤드 `20433738`): CI 전부 통과, CodeRabbit은 actionable 코멘트 없음, claude-review는 지적 없음. 로컬 모델 시험은 병합 조건 범위 밖이라 돌지 않았다.

## 인계 지시문

```
다음 작업: .scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md. 멈춘 답을 다음 질문이 알게 하기
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-streaming/issues/10-next-run-knows-the-stopped-answer.md
브랜치: feature/10-next-run-knows-the-stopped-answer
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-02-0250-next-run-knows-the-stopped-answer.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 구현·문서·실제 모델 확인까지 했다. docs/journal/2027-01-02-0250-next-run-knows-the-stopped-answer.md. 06·07은 클라우드에서 돈다(첫 지시문의 말이고 지금 상태는 확인하지 않았다). 이 PC는 git commit(문서만·병합 충돌 커밋 포함), run_checks.py, 전체·-n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다. 중재 세션 local_58cfb1f7-77b8-4448-bbfb-2105441c045d(사용자의 요청이라며 알린 규칙)에 차례를 청해 "시작하세요"를 받은 뒤 돌리고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 한 줄 알리고 답을 받는다. PR을 병합하면 한 줄 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다. 읽기·수정·ruff·시험 파일 몇 개(-n 없이)·push·PR 작성·CI 확인·GitHub 병합은 차례 없이 한다. 새 세션이나 인계 지시문을 내면 이 규칙까지 넣는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2027-01-01T17:52:00Z

## 회고

후보 넷: 승인 2, 기각 2, 넘김 0. 만료할 항목은 없었다(`tools/queue_open_rows.py`).

- **승인.** 교환에 `stopped`를 더한 뒤에도 `sdk/`의 문장 셋이 교환은 요청과 출력뿐인 것처럼 읽혔고 셀프 리뷰가 잡았다. `CLAUDE.md` 작업 규약 4를 어겨 리뷰가 잡은 것이라 대기열 420의 회차로 센다.
- **승인.** `stopped_run_live.py` 독스트링이 `cite-sources` 스킬은 환불을 부르지 않는다고 재지 않고 적었고 셀프 리뷰가 잡았다. `.claude/rules/probes.md`의 전제 항목을 어긴 것이라 새 항목 `probe-docstring-states-unmeasured-claim`(0197의 2회차)에 적었다.
- **기각.** 넷째 변이에 `expect_output`이 없었다. `tools/mutate.py`의 `--check`와 pre-commit의 `--staged`가 이미 알린다.
- **기각.** 대기열 검색 결과를 거르지 않고 두 번 찍었다(약 1.4만 자, 1.8만 자). 큰 결과를 알리는 훅이 그 자리에서 알렸다.

일지에만 남기는 것: `stopped_run_live.py`가 `--out`을 다시 쓰면 앞의 플러그인 사본으로 돌던 것(고쳤다).

## 다음

- agent-os#917을 병합하면 answer-streaming의 막힌 것 없는 티켓은 06(위젯)과 07(운영자 채널)이다. 첫 지시문은 둘을 클라우드에서 돌린다고 적었고 이 세션은 지금 상태를 확인하지 않았다.
- 11(멈추기 주소)은 07이 끝나야 풀린다. 10은 이 PR로 끝난다.
- answer-eval 25는 answer-streaming 10을 기다렸다. 이 병합 뒤에도 25의 `Blocked by`에 적힌 다른 것(문서 검색 서버의 판 출시 등)이 남았는지는 그 티켓에서 확인한다.
