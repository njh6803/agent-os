# 2026-12-14-1250 check-quotes-false-warnings: 인용 대조의 거짓 경고 둘을 고친다

세션 제목: `chore/check-quotes-false-warnings`(인계하며 `chore/check-quotes-false-warnings (인계함)`로 바꾼다). 브랜치 `chore/check-quotes-false-warnings`, 워크트리 `C:/project/agent/.claude/worktrees/check-quotes-false-warnings`. 티켓 `.scratch/harness/issues/check-quotes-false-warnings.md`(Status: done).

## 사용자 프롬프트

> 사용자: 대기열 563과 check-quotes-code-span-double-quotes를 티켓 .scratch/harness/issues/check-quotes-false-warnings.md로 쓰고 한다

(next-session 지시문으로 열린 세션의 첫 메시지다. 지시문의 이번 요청 범위는 `PR과 병합까지`, 모델은 `Sonnet 5.5 / high`다. 나란히 여는 네 티켓 가운데 넷째이고, 같은 파일을 고치는 다른 세 티켓은 없다. 대기열 565와 `adr-quote-cites-wrong-section`은 같은 `tools/check_quotes.py`에 새 검사를 더하는 항목이라 이번에 열지 않았다.)

## 한 것

- 워크트리에 들어가 브랜치 이름을 `chore/check-quotes-false-warnings`로 맞췄다.
- 티켓을 썼다. 꼴 1은 인용 안 코드 스팬에 큰따옴표가 든 경우, 꼴 2는 닫는 따옴표 바로 뒤에 `(설명:`이 따르는 선택지 라벨이다.
- 시험을 먼저 썼다(`tests/tools/test_check_quotes.py`에 여섯 개 더함). 고치기 전에는 새 시험 셋이 실패했고(꼴 1의 `check` 경고, ADR 가까이의 같은 꼴, 꼴 2의 `quotes_in` 목록), 고친 뒤 파일 전체 66개가 통과했다(`uv run pytest tests/tools/test_check_quotes.py`, 손으로 돌렸다).
- `tools/check_quotes.py`를 고쳤다. `normalize`가 코드 스팬 안의 따옴표를 먼저 지운 뒤 백틱과 별표를 벗긴다(첫 판은 `"`, 굽은 따옴표, `'`를 지웠고, 셀프 리뷰 뒤 큰따옴표만 지운다)(`_strip_span_quotes`를 `_blank_code`와 함께 쓴다). `quotes_in`이 `(설명:`이 바로 따르는(공백·탭은 허용, 줄바꿈은 불허) 인용을 건너뛴다(`_CHOICE_LABEL_AFTER`). 모듈 독스트링의 대조 설명과 못 보는 것을 맞췄다.
- 변이 둘을 `.scratch/harness/probes/quote_check_mutations.toml` 22·23으로 더하고 `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/harness/probes/quote_check_mutations.toml 22 23`을 손으로 돌려 둘 다 기대대로 빨강이었다. 프로브 `README.md` 행을 맞췄다.
- 대기열 `check-quotes-code-span-double-quotes`는 닫았다. `0563`은 `(설명:` 몫만 반영해 열어 두고 본문에 반영한 몫을 적었다(질문 원문, 사람이 고른 설명, 쉼표나 `(C1)`이 따르는 라벨, 서브에이전트 보고의 요약은 아직 덮지 못한다).
- 손으로 쳤다: `uv run ruff check .`와 `uv run ruff format --check .`는 초록, `uv run python tools/plan_table.py`는 바뀜 없음.

## 결정과 정정

- 정정 없음. 편집기 쪽 pyright 진단(`pytest` 못 찾음 등)은 처음 `uv sync`가 끝나기 전의 것이었고, 실제 `uv run pyright`는 아직 돌리지 않았다.

## 셀프 리뷰(`/code-review`, 기준 `c36e0636f96b68f4e62ff3ac42c8211dcbc8e04a`)

범위: 바뀐 파일 6개, 미추적 2개(티켓과 이 일지), 커밋 0. 표준 축(`sonnet`·`high`)과 명세 축을 병렬로 돌렸다.

- 두 축이 같은 Major를 냈다. `normalize`가 코드 스팬 안의 홑따옴표(`'`)와 여는 굽은 따옴표까지 지워, 스팬 밖에서 `don't`로 쓴 인용이 스팬 안에 `don't`로 든 원문과 어긋나는 새 거짓 경고가 생겼다. 서브에이전트가 `check`로 재현했다(서브에이전트가 `uv run python`으로 직접 불렀다고 보고했다. 이 세션은 그 입력을 시험으로 옮겨 고친 뒤 통과를 봤다).
- 고쳤다. `_strip_span_quotes`가 큰따옴표(`"`, `“`, `”`)만 지우고 `_blank_code`도 그 함수를 쓴다. `_QUOTE`가 홑따옴표로 짝을 맞추지 않으므로 지울 까닭이 없었다. 남는 예외는 본문이 품을 수 있는 `“` 하나이고 독스트링의 못 보는 것과 시험이 고정한다.
- 표준 축의 약한 위반 둘도 고쳤다. 못 보는 것의 항목마다 시험이 있어야 한다는 규칙(`.claude/rules/tools.md`)에 따라 질문 원문, 전각 콜론·NBSP가 낀 라벨, `(설명:`이 붙은 진짜 인용(거짓 음성)을 독스트링에 적고 시험으로 고정했다.
- 명세 축의 지적: 프로브 README의 "변이마다 시험 하나씩" 문구가 사실과 어긋났다(23은 둘). 고쳤다. 변이 24(홑따옴표 회귀)를 더했다.
- 남긴 것: 변이 표의 새 셋에 `expect_output`이 없다(`mutate.py --check`는 지났다. pre-commit의 `--staged`가 알리면 더한다). 위 코드 스팬 `“` 예외는 고치지 않고 적었다.
- 반영하며 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장): (1) `_QUOTE`는 홑따옴표로 짝을 맞추지 않는다 (`_QUOTE = re.compile(r"[\"“]([^\"”]*)[\"”]")`을 읽었다). (2) 닫는 따옴표 바로 뒤에 `(설명:`이 붙은 진짜 인용은 대조되지 않는다 (시험이 고정한다). (3) 스팬 밖에 `“`가 든 인용이 스팬 안의 원문과 어긋난다 (시험이 고정한다).
- 다시 돌린 것: `uv run ruff check .`, `uv run ruff format --check .`, `test_check_quotes.py` 72개(스모크 하나 제외), 변이 22·23·24, 전체 게이트 `uv run python tools/run_checks.py` 한 바퀴. 게이트는 pytest의 `tests/tools/test_rerun_runner.py::test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다` 하나만 실패했고(9623개 통과, 22분 넘게 걸렸다) 그 시험은 단독으로 다시 돌리면 통과했다(1 passed, 손으로 돌렸다). 부하 탓이라는 것은 어림이다.

## 커밋과 푸시

- 커밋 `df05f95c4`(pre-commit 통과. 첫 시도는 커밋 메시지 제목 길이와 변이 표의 `expect_output` 누락으로 막혔고, 부하 때문에 시험 몇 개가 한 번 실패한 뒤 둘째 시도에서 통과했다)를 `origin/chore/check-quotes-false-warnings`에 푸시했다.
- 티켓은 `done`으로 바꿨다. `tools/plan_table.py`는 harness 티켓을 싣지 않아 바뀜 없음(손으로 돌렸다).
- 이 일지 커밋의 pre-commit에서 `tests/tools/test_rerun_runner.py`의 시험이 한 바퀴에 하나씩 실패했다. 한 바퀴는 `test_오염이_한_번이면_…`(전체 게이트와 커밋 시도 한 번씩, 합쳐 두 번)였고 다른 한 바퀴는 `test_동시에_둘까지_돌고_…`(`running`의 최댓값이 2가 아니라 1)였다. 나머지 9623개는 통과했다. 두 시험은 단독으로 다시 돌리면 통과했고(앞의 것 13.43초, 뒤의 것 125.05초. 뒤의 것을 잰 때 이 PC에는 파이썬 36개, 노드 96개가 떠 있었고 CPU 사용률은 42%였다) 이 변경은 그 시험이 쓰는 코드를 건드리지 않는다. 나란히 도는 세션들의 게이트가 겹친 부하 탓이라는 것은 어림이고, 원인은 재지 않았다. `.claude/rules/tests.md`의 시간 단언 규칙(홀로 돈 시간의 넉넉한 배수)에 걸릴 수 있어 회고 후보로 올릴 만하다.

## PR 직전 리뷰(`coderabbit-review` 서브에이전트, CodeRabbit CLI 0.7.5, 기준 `origin/dev`)

- CLI는 `Seat: not assigned`(Plan: Free)였고 리뷰는 `review_completed`로 끝났다. 지적은 둘이고 둘 다 Minor다. 서브에이전트는 둘 다 오탐으로 봤다.
  1. 변이 22~24의 `expect_output`을 함수 이름 대신 실패 표지로 바꾸라는 지적. 판정: 보류한다. 변이 파일의 기존 항목이 모두 시험 노드 id를 쓰는 관례이고, 새 셋도 같은 관례를 따랐다. 서브에이전트는 변이를 직접 적용해 보지 않았다(코드를 고치지 않는 규칙). 이 세션은 변이 22·23·24를 `mutate.py`로 돌려 모두 기대대로 빨강인 것을 봤다.
  2. `normalize`가 스팬 안의 `“`를 지워 경고가 난다는 지적. 판정: 보류한다. 모듈 독스트링의 "못 보는 것"과 `normalize` 독스트링에 이미 적었고 시험 `test_본문의_여는_굽은_따옴표가_원문에서는_스팬_안이면_경고한다`가 고정한 알려진 한계다.
- 밀 주장 세 문장(앞의 "반영하며 새로 쓴 사실 문장")은 서브에이전트가 `uv run python`으로 `tools.check_quotes`를 직접 불러 대 봐 모두 동작과 맞았다. `(설명:`이 닫는 따옴표에 바로 붙거나 공백 하나 뒤면 건너뛰고, 쉼표·전각 `（설명：`·NBSP·줄바꿈이 끼면 뽑히며, 스팬에 `"agent_os"`를 품은 인용은 뽑힌다.
- ReDoS는 없었다고 보고했다. `_CODE_SPAN`은 선형이고(백틱 40만 자 0.2~0.3초), `_CHOICE_LABEL_AFTER`는 닫는 따옴표 자리에 붙은 `.match`다(공백 100만 자 0.06초). 말뭉치 전체(4746 파일)의 `normalize`는 0.20초에서 0.86초로 늘었다.
- 새로 알게 된 것 둘: ① `ADR NNNN "…"(설명:` 꼴도 같이 건너뛴다. 독스트링이 ADR 가까이의 인용이 이 건너뜀에 든다고는 적지 않았다(사소해서 이번에 고치지 않는다). ② `"…`을 한 줄에 이은 극단 입력에서 `quotes_in`이 2차로 느려진다(2천 개 1.1초, 1만 개 27초). 서브에이전트가 정규식을 끄고 재도 같은 시간이어서 이 변경 탓이 아니라고 봤으나 변경 전 판과 직접 대지는 않았다. 실제 문서에서는 닿기 어렵다.
- 고친 것: 없음. 남긴 것: 위 보류 둘과 새로 알게 된 것 둘(이유는 각 줄). 다시 돌린 명령: 없음(코드를 바꾸지 않았다).

## PR과 봇 회차

- PR [njh6803/agent-os#715](https://github.com/njh6803/agent-os/pull/715)를 base `dev`로 열었다. 푸시한 머리는 `3b9b153fb`(앞 커밋 둘에 `origin/dev`를 합친 merge 커밋)이다. `origin/dev`에 형제 PR 713이 병합되어 푸시 전에 합쳤고 겹친 파일은 없었다.
- 봇 첫 회차: claude-review는 지적 없음(코멘트에 "지적 없음"과 경계·유지보수성·느낌표 판정을 적었다), CodeRabbit은 무료 리뷰 한도로 리뷰하지 못했다(`Review rate limited`, 다음 리뷰는 38분 뒤라고 적었다). `wait_ci.py`가 낸 검사 줄 열두 개 가운데 열 개(`claude-review`, e2e 넷, `python`, `ticket`, `verify`, `visual`, `web`)가 SUCCESS이고 `llm`은 SKIPPED, CodeRabbit은 NEUTRAL이다(끝 줄은 `모두 통과. CodeRabbit: Review rate limited`). 그래서 반영할 지적은 없다. CodeRabbit 한도는 실패로 세지 않고 PR 직전 CLI 리뷰가 그 몫을 했다.
- 로컬 모델 시험: 이 변경은 `docs/constitution/operations.md` LLM 테스트의 병합 조건 범위(`tools/llm_local.py` 등)에 닿지 않아 건너뛰었다.

## 회고

후보 다섯을 냈다. 승인 1(기존 항목에 회차만 더함), 기각 4, 넘김 0이다. 일지에만 남기는 것은 부하 시험 사례(아래 둘째)와 게이트 시간(아래 끝)이다.

- **변이 표의 `expect_output`을 정하지 않고 지나갔다**: 승인(회차로 센다). 사건은 이 세션이 변이 22~24를 더하며 `mutate.py --check`만 돌렸고, 셀프 리뷰 반영 때 "pre-commit의 `--staged`가 알리면 더한다"고 일지에 적고 지나갔다가 한 바퀴를 돈 커밋 시도의 끝에서야 `check-mutations`에 막힌 것이다. 열린 `mutation-table-checked-late`가 같은 실수와 처방을 이미 담고 있어 그 승인 줄에 6회차를 더했다(5회차였다). 5회차 이상이라 chore가 반영하는 항목이고 새 항목은 쓰지 않았다.
- **전체 게이트에서 `tests/tools/test_rerun_runner.py`의 시험이 부하로 빨갰다**: 기각. 한 바퀴에 하나씩, 시험은 매번 달랐다(`test_오염이_…`가 두 번, `test_동시에_…`가 한 번). 단독으로는 통과했다(13.43초, 125.05초). 대기열 0306이 "부하에서 시간 시험이 빨개지면 그 커밋을 다시 치는 값을 받아들이고 새 사례는 일지에만 적는다"(ADR 0036)로 닫혀 있어, 이 사례는 회차를 더하지 않고 여기에만 적는다. 커밋은 세 번째 시도에서 통과했다.
- **인계 열기를 분류기가 거부했다**: 기각. 이 세션은 `handoff.md` 4의 길(같은 호출을 다시 치지 않고, 제목을 되돌리고, `인계 못함` 줄을 일지에 적고, 이 세션에서 잇는다)을 그대로 따랐다. 그 길을 세운 항목(`open-session-send-denied-despite-allow-rule`)은 이미 닫혀 있고, 병합 뒤 열기에는 그 길이 없다는 열린 `open-denied-outside-handoff-boundary`(14회차)는 이 세션의 사건과 자리가 다르다.
- **첫 판이 홑따옴표까지 지워 새 거짓 경고를 만들었다**: 기각. 셀프 리뷰 두 축이 같은 Major로 잡아 리뷰가 제 몫을 했다(retro 4단계의 "리뷰가 제 몫을 한 사건은 회차에서 뺀다").
- **커밋 메시지 제목이 72자를 넘었다(두 번)**: 기각. `hook_bash_commit_msg`가 게이트를 돌리기 전에 막아 비용이 들지 않았다.
- 일지에만 적는 것: 이 PC에서 나란히 도는 세션의 게이트가 겹쳐 한 바퀴가 22분에서 26분까지 걸렸다(열린 `docs-only-commit-precommit-slow-again`이 36회차로 이미 chore 계기를 넘었고, 같은 묶음의 `precommit-slow-run-breakdown` 티켓이 그 항목을 맡아 같은 파일을 건드리지 않으려고 회차를 더하지 않았다).
- 만료할 대기열 항목은 없었다(작업 트리와 `origin/dev` 두 출력 모두).

## 다음

- 이 티켓(`check-quotes-false-warnings`)에 남은 일은 없다. 병합은 워크트리 사본의 `merge.md` "워크트리에서 병합할 때"를 따르고 요청 범위는 PR과 병합까지다.
- 대기열 `0563`은 열어 둔다. 질문 원문, 사람이 고른 설명, 쉼표나 `(C1)`이 따르는 라벨, 서브에이전트 보고의 요약은 아직 덮지 못한다. PR 직전 리뷰가 알려 준 `ADR NNNN "…"(설명:` 꼴도 같이 건너뛴다는 사실(독스트링이 적지 않았다)도 이 항목에 이어 적을 만하다. 같은 `tools/check_quotes.py`에 새 검사를 더하는 `565`와 `adr-quote-cites-wrong-section`은 이번에 열지 않았고 chore 차례에 다시 고른다.
- 나란히 열린 형제 티켓(`precommit-slow-run-breakdown`, `handoff-hook-skips-background-commit`)은 각자의 세션이 맡는다. `precommit-slow-run-breakdown`이 프로브 `README.md`를 함께 고쳐 먼저 병합되면 이 PR이 그 줄에서 글자 충돌이 날 수 있다.
- 병합 뒤 다음 작업은 `next-session`의 결정표로 고른다(이 티켓은 harness 티켓의 PR이고 같은 주제가 남지 않았으므로 프론티어 줄이 기본이다).

## 인계 기록

- 제목을 `chore/check-quotes-false-warnings (인계함)`로 바꿨고, 백그라운드 게이트(`run_checks`)를 멈췄고(남은 프로세스 없음), `git worktree unlock`을 쳤다.
- open-session을 부른다 2026-12-14T03:52:15Z
- 인계 못함 셀프 리뷰 직전: 분류기가 거부했다(Destructive or Unwanted Actions). `open_session.ps1 -Action send` 호출이 돌지 않아 세션은 생기지 않았다. 같은 호출을 다시 치지 않았고 제목은 `chore/check-quotes-false-warnings`로 되돌렸다. 이 세션이 일을 잇는다(워크트리 잠금은 풀린 채다. 다시 잠그지 않는다).

## 인계 지시문

```
다음 작업: .scratch/harness/issues/check-quotes-false-warnings.md. 인용 대조 검사의 거짓 경고 둘(인용 안 코드 스팬의 큰따옴표, `(설명:`이 따르는 선택지 라벨)을 고친다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 4 중 4. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌지 않는다(묶음의 첫 세션이 돈다). git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 563과 check-quotes-code-span-double-quotes를 티켓 .scratch/harness/issues/check-quotes-false-warnings.md로 쓰고 한다
브랜치: chore/check-quotes-false-warnings
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-14-1250-check-quotes-false-warnings.md(이 일지의 "남은 일"), docs/agents/issue-tracker.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(`/code-review`)부터 한다. 일지 docs/journal/2026-12-14-1250-check-quotes-false-warnings.md. 티켓은 이미 썼고 Status는 in-progress다. 구현·시험·변이·대기열 반영·프로브 README까지 했고 run_checks와 셀프 리뷰와 커밋과 PR과 병합이 남았다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```
