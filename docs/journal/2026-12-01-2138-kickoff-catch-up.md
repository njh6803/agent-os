# 2026-12-01 킥오프 런북 따라잡기 (harness kickoff-catch-up)

세션 제목: `chore/kickoff-catch-up` (인계 직전)

## 사용자 프롬프트

> 사용자: 킥오프는 더 이상 업데이트를 안하나봐?

읽기만 하고 답했다. `KICKOFF.md`의 마지막 변경은 2026-11-16(#578, `6cc678448`)이고, 그 뒤 하네스 변경(#601, #603, #607, #671 등)이 런북에 반영되지 않았다. 런북을 맞추는 자동 검사가 없고, "바뀌는 곳" 목록에 런북을 적은 작업(ADR 0036, ADR 0045, 티켓 `project-pr-skills-dev`)만 런북을 고쳐 왔다. 머리의 "마지막 갱신 2026-10-13"도 그 뒤 고친 판에서 바뀌지 않았다.

> 사용자: 따라잡아 줘

## 한 것

- 주 체크아웃에서 `EnterWorktree`로 `kickoff-catch-up` 워크트리에 들어가 티켓 `.scratch/harness/issues/kickoff-catch-up.md`를 쓰고 브랜치를 `chore/kickoff-catch-up`으로, 세션 제목을 그 브랜치로 바꿨다.
- `git diff 6cc678448 HEAD`로 하네스 파일 49개를 대조했다(처음에 50으로 적었고 셀프 리뷰가 바로잡았다). 반영한 것과 반영하지 않은 것과 그 까닭은 티켓의 "대조 결과"와 "반영하지 않은 것"이 원천이다.
- `KICKOFF.md`: 머리 날짜, 지침 검사 항목(사본 일곱→아홉, `OPTIONAL_BOOL_ROOTS`), 검사 러너 항목(테스트 컨테이너 준비를 걷거나 함께 복사), 리뷰 봇 항목(느낌표 맞춤 축), `open-session` 항목(분류기 거부)을 고쳤다.
- `kickoff/claude-md-template.md`: 원칙 절에 쉬운 말·기술 개념 풀이·붙여 넣을 값 세 줄과 근거 문단을 더했다.
- `uv run python tools/plan_table.py`를 돌렸고 그 뒤 `git status --short`에 `.scratch/plan.md`가 없었다. 바뀐 세 파일로 `check_md_tables.py`(출력 없이 끝남)와 `check_quotes.py`("경고 없음")를 돌렸다. 손으로 친 명령의 출력이다. `run_checks.py`와 손으로 치는 다섯 게이트는 돌리지 않았다.

## 인계 지시문

```
다음 작업: .scratch/harness/issues/kickoff-catch-up.md. 2026-11-16 뒤의 하네스 변경을 킥오프 런북에 따라잡는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 킥오프는 더 이상 업데이트를 안하나봐? → 따라잡아 줘
브랜치: chore/kickoff-catch-up
모델: Opus 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-01-2138-kickoff-catch-up.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경(KICKOFF.md, kickoff/claude-md-template.md, 미추적 티켓과 이 일지)이 워크트리에 있고 셀프 리뷰(/code-review origin/dev)부터 한다. 일지의 "PR 직전 리뷰에 밀 주장"을 두 축 브리프에 넣는다. docs/journal/2026-12-01-2138-kickoff-catch-up.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

제목을 `chore/kickoff-catch-up (인계함)`으로 바꿨고, 백그라운드 작업은 없었으며, `git worktree unlock`이 출력 없이 끝났다.

open-session을 부른다 2026-12-01T12:38:57Z
- 셀프 리뷰(`/code-review origin/dev`)를 부른 직후 인계 계기(`셀프 리뷰 직전`)가 와서 리뷰는 밟지 않았다.

## 고친 것

- 템플릿 근거 문단의 "넷째까지는 사람이 되물은 일"을 "둘째부터 넷째 줄은 agent-os에서 겪은 일"로 고치고 대기열 114·140을 대 보고 넣었다.
- 티켓의 "런북 본문은 그 낱말을 쓰지 않는다"가 틀렸다(`문턱` 두 곳이 있다). 다른 뜻이라는 문장으로 고쳤다.

## PR 직전 리뷰에 밀 주장

이 세션이 새로 쓴 사실 문장이다. 셀프 리뷰와 `bug-perf-review`의 브리프에 나열한다.

- `KICKOFF.md` 검사 러너 항목: 걷지 않고 러너만 복사하면 import 오류로 러너가 뜨지 않는다는 문장(셀프 리뷰 반영으로 글자가 바뀌었다) — 코드를 읽은 것이고 돌려 보지 않았다(`tools/run_checks.py`의 모듈 수준 `from tools.database_for_tests import`).
- `KICKOFF.md` 지침 검사 항목: "시험이 둘을 맞대므로 agent-os의 `widget-admin/src`가 남으면 빨강이다" — `test_bool_None_검사가_훑는_범위는_pyright_의_include_다`를 읽은 것이다.
- `KICKOFF.md` `open-session` 항목: "agent-os에서 스물세 번" — 티켓 `open-session-denied-path`의 문장을 옮긴 것이다.
- 티켓 "반영하지 않은 것"의 런북 본문이 두 옛 이름을 쓰지 않는다는 문장(셀프 리뷰 반영으로 이름 셋으로 바뀌었다).

## 셀프 리뷰 (이어받은 세션)

인계 지시문으로 연 세션이 `kickoff-catch-up` 워크트리에 들어가 `/code-review origin/dev`를 밟았다. 본 범위: base `7cd271e29`, 커밋 0, 수정 파일 2(`KICKOFF.md`, `kickoff/claude-md-template.md`), 미추적 2(티켓, 이 일지). 위 밀 주장 넷을 두 축의 브리프에 나열했고 갈래 밟기 문단도 넣었다.

밀 주장 넷의 판정: 러너의 import 오류는 두 축의 서브에이전트가 각자 러너만 복사해 돌려 `ModuleNotFoundError: No module named 'tools.database_for_tests'`를 봤다고 보고했다(서브에이전트의 보고이고, 본 세션은 돌리지 않았다). `widget-admin/src` 빨강은 두 축 모두 맞다고 했다. 옛 이름 grep 0은 맞지만, 티켓이 옛 이름을 "릴리스 노트 조각"으로 틀리게 적었고 #607의 셋째 이름("루트 브랜치")을 빠뜨렸다. "스물세 번"은 두 축 모두 틀린 문장에 붙었다고 했다.

- 표준 축(지적 여덟): Major 둘(스물세 번이 글자 일치 거부의 횟수처럼 적힘, 같은 시험 파일의 파일 수 하한 둘과 `check_type_escapes` import를 바꿀 곳에 적지 않음), Minor 넷(러너 걷기 목록이 모자람, #545는 기점 앞이고 파일은 49개, 티켓에 `**대기열:**` 줄이 없음, 스킬 21행은 25행), Nit 둘(인용 공백, 워크플로 머리 주석).
- 명세 축(지적 일곱): Major 하나(분류기 거부의 길이 복사되는 파일에서 쓰이지 않고, "다시 치지 않고"가 `handoff.md`의 "판정을 내지 못한 막힘" 갈래와 어긋남), Minor 넷(스물세 번, #607의 셋째 이름, 느낌표를 지울 자리 둘이 빠짐, 러너 시험 파일 19행의 import와 함께 복사할 때의 의존성·환경 변수), Nit 둘(인용 공백, 파일 수).

## 셀프 리뷰를 반영해 고친 것

- `KICKOFF.md` 지침 검사 항목: 시험이 `tools/check_type_escapes.py`의 `scanned_roots`를 import하므로 함께 복사하라고 더했다. 훑은 파일 수의 하한(`tools/` 50개, `OPTIONAL_BOOL_ROOTS` 아래 200개)을 일반 조항("범위가 비어 조용히 초록이 되지 않게 건 하한이 agent-os의 크기에 맞춰져 있어, 새 프로젝트의 파일이 그보다 적으면 빨강이다")과 그 예로 적었다. `tests/tools/test_check_instructions.py` 1099·1241행과 `tool_sources`·`optional_bool_sources`의 독스트링을 열어 보고 썼다.
- `KICKOFF.md` 검사 러너 항목: 걷을 것을 "`tools.database_for_tests`를 import하는 줄과, 그 import나 컨테이너 준비에만 쓰이는 것"이라는 조항으로 바꾸고, 러너의 `UpResult`·`COMPOSE_UP`·`COMPOSE_UP_SECONDS`·`asyncio` import와 시험 파일 머리의 import 줄을 예에 더했다. 함께 복사하는 갈래에 `DEFAULT_URL`·`URL_ENV`·`UP_COMMAND`와 sqlalchemy·asyncpg를 더했다. `tools/run_checks.py`의 정의 목록, `tools/database_for_tests.py`의 상수, `pyproject.toml` 43·44행을 열어 보고 썼다.
- `KICKOFF.md` 리뷰 봇 항목: 느낌표 맞춤을 지울 자리를 "복사하는 파일에서 느낌표 맞춤을 적은 자리를 모두"로 넓히고, 워크플로 머리 주석과 `operations.md` 리뷰 파이프라인 절(94행)을 예로 들었다.
- `KICKOFF.md` `open-session` 항목: 횟수를 열기 호출이 거부된 전체 스물세 번과 그 가운데 글자까지 맞았다고 확인한 네 번으로 갈랐다. 막혔을 때의 길을 `handoff.md` 4의 두 갈래대로 적고, 그 절은 인계 훅이 있어야 쓰이며 병합 뒤 열기에는 길이 아직 없다고 적었다(대기열 항목 `open-denied-outside-handoff-boundary`를 열어 봤다). 스킬 21행을 25행으로 고쳤다.
- 템플릿과 티켓의 인용을 원문대로 "사람에게 보이는 글 (`CLAUDE.md` 원칙)"으로 고쳤다.
- 티켓: `**대기열:** 없음` 줄을 더했고, 49개로 고쳤고, #545가 기점 앞이라는 것을 적었으며(`git merge-base --is-ancestor b3a5bde5f 6cc678448`이 0으로 끝났다), #607의 이름 셋을 용어집 diff(`git show b74a8adf2 -- CONTEXT.md`)대로 고쳤다. `KICKOFF.md`와 `kickoff/`에서 정확한 옛 이름 셋("노트 조각", "루트 브랜치", "되돌려 합치기")을 grep해 0을 봤다.

남긴 것: 없음. 지적 열다섯을 모두 고쳤다(두 축이 겹친 것은 한 번 고쳤다).

## 다시 돌린 명령

- `uv run ruff check .`는 `All checks passed!`, `uv run ruff format --check .`는 `2762 files already formatted`였다.
- `uv run python tools/check_quotes.py`(바뀐 네 파일)는 처음에 경고 넷(이번에 바뀐 문장을 옛 글자로 인용한 자리)을 냈고, 고친 뒤 "경고 없음"이었다.
- `uv run python tools/plan_table.py`를 돌렸고 `.scratch/plan.md`는 바뀌지 않았다.
- `uv run python tools/run_checks.py`는 pytest만 빨강이었다(`2 failed, 8958 passed`, 1153.75초. web-verify가 1052초였다). 실패는 `tests/tools/test_rerun_runner.py`의 두 시험(`test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`가 함께 돈 회차 수 1을, `test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다`가 `run()` 1을 냈다)이고, 둘 다 회차가 함께 도는지를 시간(`hang`)으로 재는 시험이다. 그 파일만 `uv run pytest -q tests/tools/test_rerun_runner.py`로 다시 돌리자 `63 passed`(183.71초)였다. 이 브랜치는 문서만 바꿔 그 시험이 읽는 것을 건드리지 않으므로, 다른 세션이 여럿 돌던 부하에서 난 실패로 본다(원인을 재지는 않았다). 최종 판정은 커밋의 pre-commit 결과다.
- 첫 커밋 시도는 pre-commit 러너의 pytest 하나로 막혔다(`1 failed, 8959 passed`, 1108.11초. web-verify 991초와 겹쳤다). 실패는 위 두 시험 가운데 `test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`다. 같은 시험이 두 번 연속이라 작업 규약 6대로 멈추고 기록을 찾았다. 이 파일의 시험이 부하 아래에서 번갈아 빨개지는 것은 일지 2026-10-26-03·2026-10-26-09·2026-10-26-14가 갈랐고, 대기열 306이 받아들여 닫은 종류(부하 아래의 시간 시험)다. 2026-10-26-14는 그 파일을 홀로 돌려 초록을 본 뒤 `SKIP=pytest`로 커밋하고 뺀 pytest의 전체를 PR의 CI에 맡겼다. 이번에도 홀로 돌린 결과가 `63 passed`였으므로 회차를 더하지 않고 같은 길로 `SKIP=pytest`로 커밋한다. 뺀 pytest의 전체는 PR의 CI가 본다.

## PR 직전 리뷰에 밀 주장 (셀프 리뷰 반영분)

- `KICKOFF.md` 지침 검사 항목: "새 프로젝트의 파일이 그보다 적으면 빨강이다"와 두 하한의 수(50, 200).
- `KICKOFF.md` 검사 러너 항목: "시험 파일의 import 줄을 남기면 그 시험 파일이 import에서 깨진다", 걷을 이름 목록, "그 뒤 쓰이지 않는 `asyncio` import".
- `KICKOFF.md` 리뷰 봇 항목: "`operations.md` 리뷰 파이프라인 절이 PR 봇의 일로 적은 느낌표 맞춤".
- `KICKOFF.md` `open-session` 항목: "그 가운데 허용 규칙과 글자까지 맞았다고 확인한 것은 네 번", "병합 뒤 열기에는 막혔을 때의 길이 아직 스킬에 없다", "스킬 25행".
- 티켓: "#607이 용어집의 이름 셋을 바꿨다"와 그 셋의 이름.

## 커밋 뒤 인계 (이어받은 세션)

`SKIP=pytest`로 친 커밋이 pre-commit을 지나 종료 0으로 끝났다. 세션 컨텍스트가 문턱을 넘은 채 `커밋 뒤` 경계에 와서 `handoff.md`대로 넘긴다. 인계하지 않는 다섯 갈래에는 들지 않았다(요청 범위는 병합까지, 이어받은 경계는 `셀프 리뷰 직전`, 이 세션의 `인계 못함` 줄 없음, `get_session`의 `self`에 `parentSessionId` 없음). 이 세션의 지금 제목은 `chore/kickoff-catch-up`이다.

```
다음 작업: .scratch/harness/issues/kickoff-catch-up.md. 2026-11-16 뒤의 하네스 변경을 킥오프 런북에 따라잡는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 킥오프는 더 이상 업데이트를 안하나봐? → 따라잡아 줘
브랜치: chore/kickoff-catch-up
모델: Opus 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-01-2138-kickoff-catch-up.md
이어받을 상태: 인계: 커밋 뒤. 셀프 리뷰 반영과 검증을 마친 커밋이 브랜치에 있고 아직 푸시하지 않았다. pytest는 부하 아래에서 흔들리는 test_rerun_runner 시험(대기열 306 종류)으로 막혀 SKIP=pytest로 커밋했으니 전체 pytest는 PR의 CI로 본다. 남은 단계는 푸시, PR 직전 리뷰(coderabbit-review, 돌지 못하면 bug-perf-review와 /security-review. 일지의 "PR 직전 리뷰에 밀 주장" 두 절을 bug-perf-review 브리프에 넣는다), PR 열기, 반영과 병합이다. docs/journal/2026-12-01-2138-kickoff-catch-up.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

제목을 `chore/kickoff-catch-up (인계함)`으로 바꿨고, 멈출 백그라운드 작업은 없었으며, `git worktree unlock`은 `is not locked`로 끝났다.

open-session을 부른다 2026-12-01T13:45:30Z

## PR 직전 리뷰 (이어받은 세션)

인계 지시문으로 연 세션이 워크트리에 들어가 커밋 `c33d2a5e5`를 푸시하고 `coderabbit-review` 서브에이전트에 위 "PR 직전 리뷰에 밀 주장" 두 절을 브리프로 넣어 돌렸다. CLI 0.7.5(`Seat: not assigned`, `Plan: Free`)의 `coderabbit review --agent --base origin/dev`가 종료 0으로 `review_completed`를 냈고 지적은 1건이었다(서브에이전트의 보고다). 밀 주장 여섯 묶음은 서브에이전트가 파일을 열어 모두 맞다고 판정했다.

- CLI 지적(Minor, 보류): 티켓 수용 기준 "검증 명령이 모두 초록이다"가 `[x]`인데 pytest는 `SKIP=pytest`로 커밋했다. 그 줄에 `SKIP=pytest`의 까닭과 전체 pytest를 PR의 CI가 판정한다는 것을 적었다. CI가 초록이기 전에는 병합하지 않는다.
- 서브에이전트 지적(Minor): 러너에서 `prepare_test_database`를 걷으면 `Callable`도 쓰이지 않는다(`tools/run_checks.py` 73행 import, 294·295행에서만 쓰인다. 본 세션이 grep으로 봤다). `KICKOFF.md` 검사 러너 항목의 예에 `Callable`을 더했다.
- 서브에이전트 지적(Minor): "스물세 번"은 티켓을 쓴 때의 수라 낡을 수 있다. 시점(티켓 `open-session-denied-path`를 쓴 2026-11-30, `git log`로 봤다)을 붙였다.

남긴 것: 없음.

## PR과 봇 회차 (이어받은 세션)

- [njh6803/agent-os#677](https://github.com/njh6803/agent-os/pull/677)을 dev로 열고 `@coderabbitai review`를 남겼다. `tools/wait_ci.py 677`이 `끝: 모두 통과. CodeRabbit: Review rate limited`로 끝났다(출력을 읽었다). 전체 pytest를 도는 `python` 잡도 초록이었다.
- claude-review는 "지적 없음"이었고 느낌표 맞춤도 "맞음"이었다(PR 코멘트를 읽었다). CodeRabbit의 PR 리뷰는 무료 한도로 돌지 않았다. 같은 축은 PR 직전 CLI가 봤다.
- 봇 회차는 claude-review 첫 회차 하나이고 고칠 지적이 없었다.

## 회고

후보 다섯: 승인 둘, 기각 셋, 넘김 없음.

- 승인(회차): 문서만 바꾼 커밋 `f2444b2a9`의 pre-commit에서 web-verify가 624.1초였다(훅 출력). 열린 항목 `docs-only-commit-precommit-slow-again`이 처방한 사건이라 회차로 센다. 32회차가 되었다.
- 승인(새 항목): 런북이 2주 동안 하네스 변경 다섯 갈래를 놓쳤다. 더하는 것(판정 질문 한 구절)이고 첫 회차라 대기열 `kickoff-runbook-lags-harness`(1회차)에 둔다. 층은 PR 템플릿의 판정 질문으로 골랐다. 경로로 막는 검사는 거짓 양성이 많다고 본 어림이다.
- 기각: `test_rerun_runner.py`의 시간 시험이 부하에서 빨갰다. 대기열 306이 받아들여 닫은 종류라 잇지 않고 여기에만 적는다.
- 기각: 84줄 heredoc을 `tools/` 훅이 막았다(상한 40). 이미 있는 훅이 그 자리에서 막았다.
- 기각: 워크트리 가드가 `;`로 이은 git 명령을 거부했다. 이미 있는 앱 가드가 막았다.

만료: `queue_open_rows.py`를 작업 트리와 `--ref origin/dev`로 돌렸고 두 출력 모두 만료할 항목이 없었다.

## 다음

킥오프 런북 따라잡기는 이 PR로 끝난다. 런북을 하네스와 맞추는 장치는 대기열 `kickoff-runbook-lags-harness`가 회차를 센다. 다음 작업은 `.scratch/plan.md`의 프론티어에서 고른다.
