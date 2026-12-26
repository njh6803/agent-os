# 2026-12-25 worker가 평가 하나를 끝까지 돌린다 (answer-eval 02)

세션 제목(인계 전): `feature/02-worker-runs-one-evaluation-end-to-end`. 시작 2026-12-24T19:32Z.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/02-worker-runs-one-evaluation-end-to-end.md
>
> 다음 작업: .scratch/answer-eval/issues/02-worker-runs-one-evaluation-end-to-end.md. worker가 평가 하나를 끝까지 돌리고 검색 적중을 낸다
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/02-worker-runs-one-evaluation-end-to-end.md
> 브랜치: feature/02-worker-runs-one-evaluation-end-to-end
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-24-1511-evaluation-set-routes.md 의 "다음"
> 이어받을 상태: PR 772에서 넘긴 일이 있다. `_actor`가 `admin/accounts.py`와 `admin/evaluation_sets.py`에 두 벌이라, 평가 시작 경로가 셋째를 필요로 하면 `admin`의 공용 자리로 옮긴다. 일지 "다음"이 적은 `agent_os.http`로 옮기기는 맞지 않다(`_actor` 둘은 `admin` 층이고, `_JSON`을 쓰는 `evaluation`은 `http`를 import하지 못한다)
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

## 정리(tidy-checkouts, 세션 첫머리)

- 주 체크아웃 `C:\project\agent`(dev)를 `9e2e58d8`에서 `c408ccd7`로 당겼다.
- 지운 것: 브랜치 `worktree-vigilant-euler-bi9llj`, 워크트리와 브랜치 `docs-only-commit-light-checks`, `split-esc-only-when-menu-opened`(`chore/open-session-skips-pr-rows`), `storybook-module-fetch-queue`.
- `end-holders`로 한 시간 넘게 쉰 세션의 프로세스를 끝냈다(세션은 이어 갈 수 있다): `local_a2d8803b`, `local_5aa8ee12`, `local_04ea4337`, `local_9350c949`, `local_7f1b45b4`, `local_1e45c3bc`, `local_0c02f890`, `local_81127fea`.
- 남긴 것: 05-site-save(node·esbuild), 01-evaluation-set(쥔 프로세스), 02-example-mcp(바뀐 파일), 02-register(도는 세션), 앱 표지가 있는 셋(05-widget-restore, confident-wright, frosty-hermann), 11-preview(바뀐 파일), admin-style-spec·to-spec, agent-a65·a6f, mcp-shutdown-spec, web-widget-spec, skip-repeated-full-tests(병합된 PR 없음), answer-markdown-spec·doc-qa-agent-design·portal-login-design·portal-login-spec(다시 만들 수 없는 프로브 출력), vigilant-euler(쥔 프로세스), 등록 없는 폴더 `elegant-dijkstra-aaddb9`.

## 지은 것

- `evaluation`: `retrieval.py`(검색 적중), `slots.py`, `measures.py`, `ports.py`(트레이스와 worker 잠금), `run_admin.py`(시작과 읽기의 판정), `store.py`의 평가·시도, `content.replace_unstorable`.
- 어댑터: 평가·시도 줄 저장, `evaluation_traces.py`, `WorkerLockFile`, 복원의 세 잠금과 '복원으로 중단됨' 갱신문.
- 새 패키지 `worker`, 명령 `agent-os worker`(`channel/cli`, `main.py`), SIGTERM(`interrupt.py`).
- 관리 경로 넷(`admin/evaluations.py`), 권한 표, `openapi.json`, api-client 생성물.
- `_actor` 두 벌은 `admin/auth.py`의 `actor_name` 하나로 옮겼다(PR 772에서 넘긴 일).
- 문서: 원칙 IV와 헌법 3.3.0(ADR 0069의 승인이 그 개정의 승인이다), import-linter 계약, `worker.md` 신설, `admin.md`·`http.md`·`adapters.md`·`evaluation.md`, `README.md`, `CLAUDE.md`.

## 이 세션이 고친 것

- 시험의 전제를 두 번 고쳤다. 단언은 그대로다. 가짜 검색 서버가 `top_k` 없이 조각을 여럿 돌려줘 빗나가야 하는 검색에 `top_k=1`을 줬고, 운영자의 실행 목록은 `/runs`가 아니라 `/traces`였다.
- 일꾼 프로세스 시험의 전제 둘도 구현이 아니라 시험이 틀렸다. 데이터베이스에 닿지 못하면 `serve`처럼 알림 한 줄이 먼저 찍히고, 평가 항목에는 검사가 하나는 있어야 한다.
- `rules/adapters.md`의 복원 규칙 수와 `http/backups.py` 포트의 설명이 잠금을 둘로 적고 있어 셋으로 고쳤다.

## 확인한 것

- 구현 뒤에 쓴 시험은 변이 13개가 모두 기대대로 빨갰다(`tools/mutate.py`, 표는 스크래치라 커밋하지 않았다).
- `pyright` 0, `ruff check`·`ruff format --check` 통과, `lint-imports` 12 kept, `check_instructions` 통과, `tests/test_evaluations_http.py` 14 passed, `tests/worker` 3 passed.
- `run_checks.py`는 띄운 뒤 인계하며 멈췄다. 결과가 없다.
- `-m llm`, `llm_local`, `pnpm -C web verify`는 아직 돌리지 않았다.

## 남은 것

- 셀프 리뷰(`/code-review`, 고정점 `origin/dev`. 시작할 때의 base는 `c408ccd7`이고 그 뒤 dev에 PR 771 `f68d1308`이 들어왔다. `sibling_overlap`은 함께 고친 파일이 없다고 했다).
- 전체 검증, `-m llm`, 로컬 모델 시험(`--yes` 없이 쳐 예상 비용을 사용자에게 보이고 확인받은 뒤에만 `--yes`).
- 티켓 `Status: done`과 `plan_table.py`, 커밋, PR(base dev). 운영자가 올릴 때 할 일이 없어 제목에 `!`를 붙이지 않는 것으로 본다(리뷰가 다시 본다).
- 병합 뒤: 일지 "다음", 회고, 다음 지시문. 답할 일 하나: answer-eval 티켓 01과 02에 걸린 시간을 보이고 제품 0.1의 날짜(2027-03-05)를 옮길지 묻는다.
- 최종 보고에 위 "정리" 절과 시험 전제를 고친 것을 적는다.

## 인계 (셀프 리뷰 직전)

```
다음 작업: .scratch/answer-eval/issues/02-worker-runs-one-evaluation-end-to-end.md. worker가 평가 하나를 끝까지 돌리고 검색 적중을 낸다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/02-worker-runs-one-evaluation-end-to-end.md
브랜치: feature/02-worker-runs-one-evaluation-end-to-end
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-0540-evaluation-worker.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지: docs/journal/2026-12-25-0540-evaluation-worker.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-24T20:41Z

## 셀프 리뷰 (이어받은 세션)

고정점 `c408ccd7`(그 뒤 dev의 PR 771은 `widget-admin`만 고쳐 겹치는 파일이 없다). 범위는 파일 39개, 커밋 0개, 미추적 15개. 표준 축(Sonnet 5.6 / high)과 명세 축.

- 표준 축: Critical 0, Major 1(`GET /runs/{run_id}` 404 단언이 없는 경로라 아무것도 지키지 않았다), Minor와 Nit.
- 명세 축: Critical 0, Major 1(끊긴 시도의 걸린 시간에 worker가 죽어 있던 시간이 들었다), Minor 4, Nit 2.

고친 것:

- 404 시험을 `/traces/{run_id}`, 이어 하기, 승인 결정, 대화 목록으로 바꿨다. 거절 시험은 상태 코드에 더해 글이나 `field`를, 500은 서버 기록의 까닭을 본다. `pytest.raises`에 `match`를 달았다.
- 끊긴 시도의 걸린 시간은 마지막 이벤트까지다. 기록을 읽지 못하면 걸린 시간, 토큰, 호출 수, 검색 횟수를 0이 아니라 비운다. 이 때문에 망가진 기록의 시험 단언(`input_tokens == 0`)을 명세 "저장"("빈 칸은 재지 않은 것")에 맞춰 바꿨다.
- 거부한 도구의 횟수는 거부가 실제로 적힌 멈춤만 센다.
- `run_interruptibly`의 불리언 플래그를 없애고 `run_stoppable`을 따로 뒀다. 출력 인자(`_collect`, `_drive`)를 제너레이터로 바꿨다.
- 도는 차례의 사본 둘을 `evaluation/slots.py`의 `in_run_order` 하나로 모았다.
- worker가 도는 중에 난 예외의 글을 데이터베이스의 글에서 worker의 글로 바꿨다(까닭은 `reason_of`).
- `HeldLocks.release`가 하나를 놓다 실패해도 나머지를 놓는다(`ExitStack`).
- 낡은 문장(잠금 둘, 뒤 티켓), 포트 문장(원칙 IV, `core.md`, `evaluation.md`), `http.md`의 409 목록, worker를 '프로세스'라 부른 곳, `EvidenceResult`의 두 줄 독스트링.

PR 직전 리뷰에 밀 새 문장:

- `worker.md`: "`run()`과 `resume()`이 던진 예외는 시도에 구성 오류면 첫 줄, 그 밖은 종류의 이름만 적는다(`_failure_line`)." "실행이 `run_failed`로 끝난 시도는 core가 그 이벤트에 적은 글을 적는다(데이터베이스가 받지 못하는 글자만 바꾼다)."
- `evaluation/run_admin.py`: "`run()`의 준비가 보는 나머지(운영자 규칙 파일, 진입점 불러오기 따위)는 여기서 보지 않고, 그 실패는 worker가 실행할 때 시도에 남는다."
- `worker/runner.py`: "`_drive`가 멈춘 실행으로 끝나는 것은 결정의 끝을 넘었을 때뿐이다"

남긴 것과 이유:

- `replace_evaluation -> bool`(CQS): 조건부 갱신(비교 후 바꾸기)이라 성공 여부가 곧 결과다. `ScheduleWork.advance`가 선례다.
- `rounds or 1`과 "판은 외래 키가 지킨다" 확인의 사본 둘: 한 줄짜리라 모으지 않는다.
- 원칙 IV의 의존 방향을 명세의 한 줄 대신 두 줄로 적은 것: `server`가 worker를 모른다는 사실과 맞는 쪽이 두 줄이다.

중재 세션(`local_617377f8`)이 이 PC에서 무거운 실행을 한 번에 한 세션만 돌리게 해, 인계 직후 띄운 `run_checks.py`는 멈췄다. 커밋 전에 슬롯을 요청한다.

다시 돌린 명령(반영 뒤, 슬롯이 필요 없는 정적 검사): `uv run ruff check .` 통과, `uv run ruff format --check .` 3163개 그대로, `uv run pyright` 오류 0, `uv run lint-imports` 12개 지킴, `uv run python tools/check_instructions.py` 출력 없이 끝났다. 반영으로 고친 시험은 아직 한 번도 돌리지 않았다.

선택 시험(2026-12-25, 중재 슬롯): 관련 시험 파일 20개 경로를 `uv run pytest -q`로 돌려 1433개 통과, 4개 실패(666초). 앞 세션은 이 가운데 `tests/test_evaluations_http.py`와 `tests/worker`만 돌렸었다. 실패 넷의 까닭(pytest 출력과 시험 서버의 기록을 봤다):

- 셋은 계약과 권한 표를 따라 고치지 않은 시험 목록이었다. `test_router.py`의 컴포넌트 이름과 409 경로, `test_operator_accounts_on_runs.py`의 권한 걸린 경로.
- 하나는 리뷰 반영으로 바꾼 404 단언이 500을 받았다. 시험 서버의 기록이 `앱의 수명이 열리지 않아 실행을 받을 수 없다`였다. 제품이 아니라 시험이 수명을 열지 않은 것이라, `Rig`가 서버 앱을 들고 그 시험이 본문에서 수명을 연다(`channel.md`).

넷을 고친 뒤 `test_evaluations_http.py`, `tests/worker`, `test_router.py`, `test_operator_accounts_on_runs.py`는 170개 통과, `test_router.py`의 컴포넌트 목록에 `AttemptFailureCause`와 `Interruption`이 빠져 1개 실패. 더한 뒤 `test_router.py` 108개 통과.

변이(`tools/mutate.py`, 표는 세션 스크래치패드의 `review_mutations.toml`, 커밋하지 않았다): 넷 모두 기대대로 빨강.

- 끊긴 시도의 걸린 시간을 다시 띄운 때까지 센다
- 읽지 못한 기록의 칸을 0으로 적는다
- 적히지 않은 거부까지 센다
- 운영자의 실행 읽기가 평가 실행까지 찾는다

`uv run --env-file ../../../.env pytest -m llm`: 24개 통과(410초). `LLM 토큰 합계 267,246(입력 261,712, 출력 5,534). 트레이스 30개, 모델 호출 63건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.`

## 카나리아

`sibling_overlap`이 바꾼 규칙 여섯(`adapters`, `admin`, `core`, `evaluation`, `http`, 새 `worker`)의 카나리아 명세를 이 브랜치가 고치지 않았다고 알렸다. 티켓 01이 만든 명세 가운데 `adapters`와 `core`의 것은 이 브랜치가 고쳐 쓴 문장을 기대 값으로 들고 있어 낡아 있었다(`평가 표에서는 세트마다의 평가 수만 센다`, `평가 저장소의 포트는 agent_os.evaluation이`).

- 01의 명세 넷(`adapters`, `core`, `http`, `evaluation`)은 이번에 바뀐 문장을 묻게 고쳤다. `evaluation`의 실험군은 이번에 `paths`에 더한 `tests/evaluation/`의 파일을 읽는다.
- `admin`은 새 명세 `admin_rule_evaluation_run_routes.toml`, `worker`는 새 명세 `worker_rule.toml`.
- 여섯 모두 통과 4(실험군 3, 대조군 1), "없음" 섞인 통과 0. claude 2.1.325. `core`와 `evaluation`의 대조군은 원칙 IV(`principles.md`, 늘 실린다)의 문장으로 일부를 답했지만 기대 구절은 옮기지 못했다.

## 첫 커밋 실패

pre-commit에서 pytest는 통과했고 둘이 빨갰다.

- `web-verify`의 타입 검사: `clients.test-d.ts`가 계약의 운영자 경로를 고정해 두어, 새 경로 셋을 목록에 더해야 했다. `pnpm -C web verify`를 반영 뒤에 돌리지 않았다.
- 변이 표 검사: `worker`의 `--run-timeout`이 `serve`의 것과 같은 줄을 만들어 `timeout_mutations.toml`의 원문 셋이 두 번 맞았다. `main.py`의 0 이하 진단은 `_run_timeout_problem` 하나로 모으고, 표의 원문을 `serve` 쪽으로 좁혔다. 고친 표의 세 변이에 `expect_output`을 실제 출력에서 골라 적었고, 둘째는 출력에 단언 풀이 줄뿐이라 `test_main.py`의 0 이하 시험 단언에 설명 글(`0초를 받아들였다`)을 더했다. 셋 모두 기대대로 빨강이다.

## 인계 (커밋 뒤)

이 세션의 제목(인계 전): `feature/02-worker-runs-one-evaluation-end-to-end`. 이 세션에 온 사용자 프롬프트는 셀프 리뷰 직전 인계 지시문 하나뿐이다(앞 인계 절에 적은 지시문의 "이어받을 상태"가 그것이다). 나머지 입력은 중재 세션의 메시지와 알림이었다.

커밋 `4a866f4f`까지 했고 푸시하지 않았다(pre-commit 607초, 전부 통과). 남은 단계는 차례대로 아래와 같다.

1. 로컬 모델 시험(병합 조건). `uv run --env-file ../../../.env python tools/llm_local.py run`을 `--yes` 없이 치는 것도 앞선 실행의 남은 자원을 지우고 `--collect-only`를 돌리므로 슬롯이 든다. 비용 표는 이 세션이 `cost_table()`만 불러 봤다(Runpod 페이지의 2026-11-13 웹 요약, 확인하지 않음): 파드 RTX A5000 2장 30분 $0.27(최악 90분 $0.81), RTX 3090 2장 $0.50($1.50), A40 2장 $0.59($1.77), 공유 A40 1장 $0.29($0.88). 사용자에게 보여 확인받은 뒤에만 `--yes`.
2. 티켓 `Status: done`과 체크박스, 일지, `uv run python tools/plan_table.py`(`.scratch/plan.md` 포함)를 문서만의 둘째 커밋으로. 마지막 티켓이 아니라 `**끝:**` 줄과 기능 단락은 없다. 느낌표도 없다.
3. 푸시, `dev`로 PR. 본문 초안은 `C:\Users\User\AppData\Local\Temp\claude\s\849451814184\scratchpad\pr_body.md`의 `__CHECKS__`·`__EXTRA__`를 채운다(그 파일이 없으면 커밋 메시지와 이 일지로 다시 쓴다). PR 직전 리뷰에는 위 셀프 리뷰 절의 새 사실 문장을 밀 주장으로 넘긴다.
4. CI·리뷰 반영, 병합, `merge.md`(워크트리 사본)의 뒷정리, `## 다음`, 회고, 다음 지시문.
5. 병합 뒤 answer-eval 티켓 01·02에 걸린 시간을 보이고 제품 0.1 날짜(2027-03-05)를 옮길지 묻는다(기억 `release-0-1-date-after-ticket-02`). 마지막 보고에 위 "정리(tidy-checkouts)" 절과 시험의 전제를 고친 일을 넣는다.

무거운 실행(커밋, run_checks, pytest·vitest, web verify, 변이, e2e)은 중재 세션 `local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`("커밋 실패 중재 처리")에 "슬롯 요청"을 보내고 "[커밋 시작]"이나 "[선택 시험 시작]"을 받은 뒤에만 돌린다. 끝나면 "슬롯 반납"을 결과와 함께 보낸다. 정적 검사와 편집은 자유다. 그 신호는 차례일 뿐 비용 승인이 아니다.

open-session을 부른다 2026-12-24T23:23:50Z

## 이어받은 세션 (커밋 뒤)

이 세션에 온 사용자 프롬프트는 위 "인계 (커밋 뒤)"를 가리키는 지시문 하나다.

- `sibling_overlap`: 번호 겹침은 없다. PR #776이 `CLAUDE.md`를 함께 고쳐, 나중에 병합하는 쪽에 글자 충돌이 날 수 있다.
- 순서를 바로잡았다. 위 절은 로컬 모델 시험을 첫 단계에 뒀지만, `next-session` `merge.md`의 "병합 전" 3은 마지막 봇 회차의 반영 뒤에 돌리라고 한다. 그 순서를 따른다. 리뷰 반영으로 범위의 파일이 바뀌면 다시 돈을 들여야 하기 때문이다.
- 티켓 02를 `done`으로 닫았다. "검증" 체크박스는 로컬 모델 시험이 통과한 뒤에 채운다.
- PR 직전 리뷰(`coderabbit-review`, `4a866f4f`, CLI 0.7.5, `Seat: not assigned`)는 끝까지 돌아 지적 셋을 냈다. Critical·Major로 판정한 것은 없다.
  - 유효(Minor): 끊긴 시도를 닫을 때 `denied={}`를 넘겨, 죽기 전의 거부가 합계에서 빠지고 읽지 못한 기록도 "거부 없음"이 된다. 고쳤다.
  - 서브에이전트가 따로 찾은 것(Minor): `_denied_tools`가 에이전트가 지어낸 `run_paused`(서버 없음)를 거부로 센다. 고쳤다.
  - 고치기 전 코드에서 새 단언 셋이 빨간 것을 `uv run pytest -q tests/test_evaluations_http.py -k "끊긴_시도는 or 지어낸_일시정지"`로 봤고(3 failed), 고친 뒤 `tests/test_evaluations_http.py`와 `tests/worker`는 18 passed였다.
  - 오탐 둘: 미리 승인한 도구가 적용되지 않는다(티켓 02는 모두 거부, 고르기는 09), 모델을 정한 에이전트와 고른 모델의 조합(시작에서 이미 422).
  - 리뷰에 민 새 문장 셋은 서브에이전트가 코드를 읽어 사실이라고 판정했다.
- "리눅스에서 다시 볼 것" 체크박스는 코드를 읽고 채웠다. `test_명령이_죽어도_띄운_도구가_살아_있는_동안은_세_잠금이_막는다`(잠금 상속)와 `tests/worker`의 SIGTERM 시험에 리눅스를 빼는 `skipif`가 없었다. 리눅스에서 통과하는지는 아직 보지 않았고 PR의 CI가 본다.
- PR #779를 `dev`로 열었다. `2d8ca642`의 검사는 모두 통과했다(`tools/wait_ci.py 779`의 출력). `python` 검사가 통과했고 skip은 `conftest.py`가 세션 실패로 만드므로, 위 두 시험은 리눅스에서도 돌아 통과했다.
- 봇 첫 회차: claude-review는 "지적 없음"이다. CodeRabbit은 첫 요청이 무료 리뷰 한도로 리뷰 없이 지나가, 17분 뒤 다시 요청해 받았다. 지적 하나(Minor)는 유효했다. `GET /evaluations/{id}`가 평가의 줄과 도는 차례를 두 문장으로 읽어, 그 사이에 worker가 끝내면 차례 없는 `running`이 나올 수 있었다. 목록 한 번에서 둘을 얻게 고쳤다. 첫 읽기 직후에 `finished`를 커밋하는 시험이 고치기 전에는 `('queued', None)`으로 빨갰고, 고친 뒤 `tests/test_evaluations_http.py`는 16 passed였다. 같이 제안한 `REPEATABLE READ`는 넣지 않았다. 남은 문장이 읽는 것은 진행 수와 거부 합계뿐이라 더 새로운 값이 섞여도 상태와 어긋나는 응답이 되지 않는다.
- 봇 둘째 회차(`235954e7`): CodeRabbit은 "No actionable comments"이고 첫 지적의 스레드를 해결 처리했다. 요청은 다시 리뷰 한도에 걸려 27분 뒤 다시 했다. claude-review는 Minor 둘(`run_next()`의 `bool` 반환, `_close_unfinished`를 나누기)이고 둘째 회차라 고치지 않고 이유를 PR 코멘트에 남겼다. 뒤로 넘긴 일은 없다.

> 사용자: 응

위는 로컬 모델 시험의 비용(많아야 약 $1.77)을 보이고 "지금 돌려도 될까요"라고 물은 데 대한 답이다.

## 로컬 모델 시험

`uv run --env-file ../../../.env python tools/llm_local.py run --yes`가 종료 0으로 끝났다(회차 파일 `round-0001-20261225T033609Z.json`). 기록 묶음은 PR #779의 코멘트와 같다.

- 시험한 커밋 `235954e7ea8ec05eb7f253c80338b084178cc422`, 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`과 `openai/gpt-oss-20b`, vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`).
- 서버 옵션: `vllm serve GotoAI-Inc/gemma-4-26B-A4B-it-W4A16 --host 0.0.0.0 --port 8000 --enable-auto-tool-choice --tool-call-parser gemma4 --max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610`, `vllm serve openai/gpt-oss-20b --host 0.0.0.0 --port 8000 --enable-auto-tool-choice --tool-call-parser openai`.
- GPU A40 파드 2대(RTX A5000은 재고가 없었다). 4 passed, 걸린 시간 280.2초, 시간당 $1.18, 가격표 2026-11-13, Terraform 출력에서 가린 것이 있었다.
- 토큰 합계 6,328(입력 6,191, 출력 137), 트레이스 2개, 모델 호출 4건. 트레이스를 남기지 않은 시험 2개는 세지 못했다.
- 무효 회차는 없다. 서버는 시험 뒤 지워졌고 Runpod의 파드 목록이 0개였다(`list-pods`).

## 마무리 (병합 전)

- 회고에서 회차를 더할 대기열 파일이 dev에서 그사이 바뀌어, 옛 판을 고치지 않으려고 `origin/dev`를 이 브랜치에 합쳤다. dev의 변경은 `widget-admin`, `web/apps/widget-admin-ui`, 대기열, 일지라 로컬 모델 시험이 덮는 범위와 겹치지 않는다. `sibling_overlap`은 번호 겹침이 없다고 했고, PR #776과 `CLAUDE.md`를 함께 고친 것만 알렸다.

## 회고

후보 10개: 승인 5개, 기각 5개, 넘김 0개. 만료할 항목은 없었다.

승인(대기열에 둔다. 이 PR에서 반영하는 것은 없다):

1. 평가 읽기가 두 번의 조회로 응답을 만들어 상태와 차례가 어긋날 수 있었다(PR 봇 CodeRabbit). 사건 1회이고 손상이 없어 회차를 센다. 새 항목 `response-values-from-separate-reads`, 1회차.
2. `wait_ci`가 CodeRabbit의 리뷰 한도를 "요청되지 않았다"로만 알려, 요약 코멘트를 손으로 열어 한도인지 봤다. `wait-ci-rate-limit-only-in-summary-comment`, 15회차.
3. 첫 커밋 시도에서 변이 표의 원문이 두 번 맞는 것을 `check-mutations`가 약 11분의 병렬 검사 뒤에 알렸다(같은 시도에서 `web-verify`도 빨갰다). `precommit-cheap-checks-after-slow`, 12회차.
4. "인계 (커밋 뒤)"의 남은 단계가 로컬 모델 시험을 PR보다 앞에 두었다. 이어받은 세션이 차례를 바로잡아 비용은 더 들지 않았다. `llm-local-run-before-last-bot-round`, 3회차.
5. 이 병합에서 `next-session/merge.md`를 통째로 읽었다. `merge-md-read-whole-for-ticket-merge`, 15회차.

기각:

6. 셀프 리뷰 Major, 없는 경로의 404 단언: `CODING_STANDARDS.md`의 "실패를 기대하는 테스트는 실패의 까닭까지 단언한다"를 리뷰가 적용해 잡았다. 리뷰가 제 몫을 했다.
7. 셀프 리뷰 Major, 끊긴 시도의 걸린 시간에 worker가 죽어 있던 시간이 들어간 것: 명세 축 리뷰가 잡았다.
8. 계약과 권한 표를 따라 고치지 않은 시험 목록(`test_router.py`, `test_operator_accounts_on_runs.py`, `clients.test-d.ts`): 그 시험과 `web-verify`가 커밋 전에 잡았다. `ticket-misses-tests-it-breaks`는 티켓이 바꾸는 동작의 문구를 단언하는 시험 이야기이고 이번은 새 경로를 목록에 더하는 일이라 잇지 않는다.
9. 티켓 01이 만든 카나리아 명세 둘이 낡은 것: `sibling_overlap`이 알려 고쳤다.
10. 회고 중 `git show origin/dev:…`를 Git Bash가 경로 목록으로 바꾼 것: 훅이 그 자리에서 알렸다.

## 다음

- 다음 작업은 answer-eval 티켓 03(`.scratch/answer-eval/issues/03-source-hits-tool-failures-and-numbers.md`), 04(`04-standalone-compose-worker-and-four-models.md`), 13(`13-delete-evaluation-and-backup-skips-missing-traces.md`)이다. 셋 다 02만 막고 있어 나란히 열 수 있다. `main`은 `dev`에 들어 있고 출시할 끝 줄은 없다.
- 병합한 세션은 answer-eval 티켓 01·02에 걸린 시간을 보이고 제품 0.1의 날짜(2027-03-05)를 옮길지 사용자에게 묻는다(메모리).
- 뒤로 넘긴 일은 없다. 봇 둘째 회차의 Minor 둘은 고치지 않는 이유를 PR 코멘트에 남겼다.
