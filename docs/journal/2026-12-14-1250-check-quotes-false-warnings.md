# 2026-12-14-1250 check-quotes-false-warnings: 인용 대조의 거짓 경고 둘을 고친다

세션 제목: `chore/check-quotes-false-warnings`(인계하며 `chore/check-quotes-false-warnings (인계함)`로 바꾼다). 브랜치 `chore/check-quotes-false-warnings`, 워크트리 `C:/project/agent/.claude/worktrees/check-quotes-false-warnings`. 티켓 `.scratch/harness/issues/check-quotes-false-warnings.md`(Status: in-progress).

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

## 남은 일

- 커밋 전에 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`를 친다. 그다음 커밋, PR, 병합(요청 범위는 PR과 병합까지).
- 티켓은 `done`으로 바꿨다. `tools/plan_table.py`는 harness 티켓을 싣지 않아 바뀜 없음(손으로 돌렸다).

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
