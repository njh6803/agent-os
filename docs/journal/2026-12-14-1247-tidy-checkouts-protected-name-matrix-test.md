# 2026-12-14 (12:47) 지우는 도구의 보호 이름 × 판정 길 시험을 더한다 (harness tidy-checkouts-protected-name-matrix-test)

브랜치 `chore/tidy-checkouts-protected-name-matrix-test`, 워크트리 `.claude/worktrees/tidy-checkouts-protected-name-matrix-test`(기준 `origin/dev` `c36e0636f`). 모델 Sonnet 5.5.

## 사용자 프롬프트

지시문을 붙여 넣어 연 새 세션이다. 나란히 여는 네 세션 가운데 셋째다.

> 사용자: 대기열 delete-judge-paths-miss-protected-name을 티켓 .scratch/harness/issues/tidy-checkouts-protected-name-matrix-test.md로 쓰고 한다

지시문의 범위는 "PR과 병합까지"다. 다른 세 티켓(`precommit-slow-run-breakdown`, `handoff-hook-skips-background-commit`, `check-quotes-false-warnings`)은 다른 세션이 맡고, 이 세션은 건드리지 않았다.

## 한 일

- 세션 제목을 브랜치 이름으로 바꾸고 `EnterWorktree`로 들어가 `origin/dev`에서 브랜치를 땄다. `tidy-checkouts`는 돌지 않았다(묶음의 첫 세션이 돈다).
- 티켓 `.scratch/harness/issues/tidy-checkouts-protected-name-matrix-test.md`를 썼다. 대기열 항목은 `delete-judge-paths-miss-protected-name`이다.
- `tests/tools/test_tidy_checkouts.py`에 시험을 더했다. 이름(`PROTECTED_BRANCHES`의 `dev`, `main`, `master`) × 길 넷(`judge` 워크트리, `judge` 체크아웃되지 않은 브랜치, `remove`, `remove-branch`)의 칸 열둘과, 하위 명령 분류 시험 하나다. 칸의 모양은 병합된 PR의 머리가 그 이름이고 끝이 `origin/main`에 든 상태라, 가드가 없으면 지울 것으로 나온다. 분류 시험은 `--help` 사용법 줄의 `{judge,…}`를 읽어 하위 명령 일곱이 칸이 있는 셋과 칸이 필요 없는 넷으로 갈렸는지, 대상별 표와 칸 표가 맞는지 본다.
- `tools/tidy_checkouts.py`는 고치지 않았다.
- 대기열 항목의 상태 줄을 `닫힘 (...)`으로 고쳤다.

## 근거

- 이 PC(win32)에서 새 시험 13개가 통과했다(`uv run pytest -q tests/tools/test_tidy_checkouts.py -k 보호_이름`, 손으로 쳤다. 셀프 리뷰를 반영한 뒤에도 13 passed).
- 변이: `tools/tidy_checkouts.py`의 워크트리 가드(1468행 근처)에 `False and`를 임시로 붙이면 워크트리 칸 여섯이, `_judge_branch_merged`의 가드(1597행 근처)에 붙이면 브랜치 칸 여섯이 빨개졌고 다른 쪽은 초록이었다(손으로 봤다. 되돌린 뒤 `git status`에 `tools/` 변경이 없었다). 명세 축 서브에이전트가 `__contains__`를 호출자 이름에 따라 바꾸는 pytest 플러그인으로 같은 결과를 따로 냈다(그 보고).
- `main`과 `Main`: 이 PC에서 `main`이 있는 임시 저장소에 `git branch Main`이 `already exists`로 실패했다(커밋하지 않은 스크래치 스크립트로 한 번 손으로 봤다). 그래서 대소문자가 바뀐 이름의 칸은 곱하지 못했고 티켓의 "남긴 것"에 적었다.

## 셀프 리뷰(`/code-review`, base `c36e0636f`, 추적 파일 1·미추적 1·커밋 0)

표준 축(sonnet·high)과 명세 축을 병렬로 돌렸다. Critical·Major는 없었다.

- 티켓의 "대기열 항목을 닫는다" 체크박스가 비어 있었다(표준 축 확정, 명세 축도 같은 지적). → 고쳤다.
- 시험 주석 안의 대기열 이름이 줄바꿈으로 끊겨 grep에 안 걸린다(두 축). → 고쳤다. 주석 첫 줄에 이름을 통째로 적었다.
- 분류 시험이 하위 명령 이름만 맞대어, `judge`의 두 대상 가운데 하나를 지워도 초록이다(명세 축 Minor). → 고쳤다. 대상별 하위 명령 표(`_대상별_하위_명령`)와 칸 표를 맞대는 단언을 더했다.
- 대소문자가 바뀐 이름은 `judge_branch`만 기존 `Dev`·`DEV` 시험이 덮고 워크트리 `judge`·`remove`·`remove-branch`는 칸에 없다(표준 축 판단 항목). → 남긴다. 이 티켓의 수용 기준(대기열 항목의 "어디로" 줄) 밖이고 위 `Main` 사실로 이름 셋에 곱하지 못했다. 티켓의 "남긴 것"에 적었다.
- 칸 둘(`_칸_워크트리_judge`와 `_칸_브랜치_judge`)의 단언 모양이 닮았다(Duplicated Code, 판단 항목). → 남긴다. 길이 달라 한 도우미로 묶으면 칸마다 무엇을 보는지가 흐려진다.
- 서브에이전트가 손으로 본 것: `--help` 사용법 줄에 `{judge,end-holders,remove,remove-branch,remove-stray,restore,empty-trash}`가 있고 정규식이 그 줄을 첫 일치로 잡는다. `PROTECTED_BRANCHES`가 쓰이는 자리는 정의와 가드 둘뿐이고 `git branch -D`는 `_git_remove`와 `_remove_branch`에만 있다(그 보고, 코드를 읽은 것).

## 검증

- `uv run ruff check .`는 `All checks passed!`, `uv run ruff format --check .`는 `2887 files already formatted`였다(손으로 쳤다).
- 커밋 전 `git branch --show-current`는 `chore/tidy-checkouts-protected-name-matrix-test`, `uv run python tools/sibling_overlap.py`는 "번호 겹침 없음", "함께 고친 파일 없음"이었다. `uv run python tools/plan_table.py`는 출력도 변경도 없었다(harness 티켓은 전체 계획에 들지 않는다).
- 셀프 리뷰 전에 손으로 띄운 `uv run python tools/run_checks.py`는 시험 파일을 고치는 중이라 낡은 사본의 결과가 될 것이어서 끝나기 전에 멈췄다(`TaskStop`). 이 변경의 검증은 커밋의 pre-commit으로 갈음한다.
- **첫 커밋 시도는 실패했다**(종료 코드 1). `pytest` 1692.4초(`5 failed, 9616 passed`), 나머지 열 줄(`check-notes`, `lint-imports`, `zizmor`, `check-ticket`, `check-instructions`, `check-type-escapes`, `pyright`, `pyright-linux`, `run-hooks`, `web-verify` 1673.6초)과 ruff 둘은 `Passed`였다(커밋 출력을 읽었다). 빨간 다섯은 `tests/channel/cli/test_interrupt.py`(Ctrl+C 자식이 30초 안에 끝나지 않았다), `tests/tools/test_hook_push_behind_main.py::test_dev의_유무를_조회하다_시간을_넘기면_재지_않는다`, `tests/tools/test_probe_kit.py`, `tests/tools/test_rerun_runner.py`의 둘로 모두 시간에 기댄 시험이고 이 변경(시험 하나와 티켓, 일지, 대기열 상태 줄)이 건드린 파일과 무관하다.
- 그 네 파일을 홀로 돌리자 164개가 모두 통과했다(`uv run pytest -q -p no:cacheprovider tests/channel/cli/test_interrupt.py tests/tools/test_hook_push_behind_main.py tests/tools/test_probe_kit.py tests/tools/test_rerun_runner.py`, 452.36초, 손으로 쳤다).
- **둘째 커밋 시도도 실패했다.** `pytest` 1219.6초에 `1 failed, 9620 passed`, 빨간 것은 `test_dev의_유무를_조회하다_시간을_넘기면_재지_않는다` 하나였고(`assert 'dev' is None`, 시험 안의 시간 제한 0.0001초를 git 호출이 넘기지 않은 것으로 읽힌다) 나머지 열한 줄은 `Passed`였다(커밋 출력을 읽었다). 같은 시험이 두 번 연속 빨갰지만 첫 시도의 그 시험은 위 홀로 돌림에서 지났다. 두 시도의 pytest 시간(1692초, 1219초)은 앞 날 같은 러너의 580~600초(일지 2026-12-13-2227의 기록)보다 두 배 안팎 길었고, 이 PC에는 나란히 연 형제 세션의 워크트리가 여럿 있었다(`sibling_overlap.py` 출력). 부하가 원인이라고 재 본 것은 아니다. 닫힌 항목 `0306`·`0332`가 다룬 "따로 돌리면 지나는 시간 시험이 부하에서 빨갛다"와 같은 모양으로 보인다.

- **셋째 커밋 시도는 성공했다**(커밋 `3fa101708`, 제목 `test: 보호 이름 칸을 더한다 (harness tidy-checkouts-protected-name-matrix-test)`). pre-commit의 ruff 둘과 `tools/run_checks.py`의 열한 줄(`pytest` 1192.3초, `web-verify` 1252.3초 포함), 마크다운 표·줄 구분 문자·변이 표·인용·커밋 메시지가 모두 `Passed`였고 카나리아 명세와 헌법 판 검사는 해당 파일이 없어 `Skipped`였다(커밋 출력을 읽었다). 앞의 손으로 치는 다섯(pytest, pyright, lint-imports 등)은 이 pre-commit으로 갈음한다.

## 회고

이 세션 하나의 일을 이 일지로 본다. 후보 넷을 냈다. 승인 0, 기각 4, 넘김 0이다.

- **기각: 워크트리 가드가 복합 Bash 명령을 두 번 거부했다.** `cd <경로> && git …`와 `mktemp`를 셸 치환으로 쓴 `… && git …`였다. 앱 가드가 그 자리에서 막았고, 명령을 하나씩 나눠 쳐서 지났다. `CLAUDE.md` 환경 함정이 이미 적고, 같은 일을 다룬 닫힌 항목(`.scratch/retro-queue/0122.md`, 10회차)이 있다. 이미 있는 가드가 그 자리에서 막은 사건이라 회차로 세지 않는다.
- **기각: 훅이 알린 것 셋.** 파이프 뒤의 종료 코드(`ruff check … | head`), ruff 줄 길이 100 초과(주석과 독스트링), 도구 호출 앞의 영어 한 줄. 훅이 그 자리에서 알렸고 바로 고쳤다.
- **기각: 큰 문서를 통으로 읽었다.** `merge.md`(약 2.3만 자)는 지시문이 Read로 열라고 했고, 최근 일지(약 2.3만 자)는 서식을 보려고 열었다. 큰 결과 알림 훅이 두 번 알렸다. 일지는 앞 서른 줄이면 됐으므로 비용이지만, 사건이 한 번이고 훅이 이미 알린다.
- **기각: 검사 러너(`run_checks.py`)가 도는 동안 검사 대상 시험 파일을 고쳤다.** 러너의 결과가 낡은 파일의 것이 될 수 있어 끝난 뒤 다시 치기로 했다. 다시 칠 비용 말고 손해가 없고, 사건이 한 번이다.

만료: `uv run python tools/queue_open_rows.py`의 "만료할 항목"이 `(없음)`이었다(출력을 손으로 봤다). 그래서 상태 줄을 고친 만료 항목도 없다. 대기열에 더한 항목도 없다.

## 인계(커밋 뒤)

컨텍스트가 인계 문턱을 넘은 채(348,160 토큰) `커밋 뒤` 경계에 와서(커밋 명령 뒤 훅이 알렸다) 새 세션에 넘긴다. 이 세션의 제목은 넘기기 전 `chore/tidy-checkouts-protected-name-matrix-test`이다. 이 절과 위 티켓의 검증 칸(`[x]`로 고쳤다)은 커밋하지 않았다. 새 세션이 이 파일을 이어 쓰고 커밋한다. 이 세션의 사건 가운데 `인계하지 않는 때` 다섯은 하나도 걸리지 않았다(요청 범위는 PR과 병합까지, 지시문의 "이어받을 상태"는 `없음`, `인계 못함` 줄 없음).

이 세션이 번복하거나 고친 것: 티켓에 적은 "윈도의 파일 시스템은 `main` 과 `Main` 을 같은 ref 파일로 읽는다"를 재 보지 않고 쓴 문장이어서, 임시 저장소에서 `git branch Main`을 쳐 보고 그 결과(`already exists`)로 고쳐 썼다. 그 밖의 번복은 없다.

남은 일(새 세션이 차례로 한다).

1. 브랜치를 푸시하고(`git push -u origin chore/tidy-checkouts-protected-name-matrix-test`) PR을 연다. 제목은 커밋 제목과 같게 쓴다. 본문은 `.github/PULL_REQUEST_TEMPLATE.md`에 맞춘다("왜 이렇게 했나", "남긴 위험", "계약 영향", "변경된 영역"). 남긴 위험에는 이 일지의 "남긴 것"(대소문자가 바뀐 이름의 워크트리·`remove` 칸이 없다)과, 부하에서 흔들리는 시간 시험이 두 번 커밋을 막은 일(위 검증 절)을 적는다.
2. 이 절과 티켓의 검증 칸 변경을 첫 봇 회차의 커밋에 함께 싣는다(`merge.md` 4. 고친 것이 없는 회차면 일지와 티켓만 실은 커밋).
3. `merge.md` 2(봇 회차): `@coderabbitai review` 코멘트를 남기고 `tools/wait_ci.py <번호>`를 백그라운드로 띄워 기다린 뒤 반영한다. 로컬 모델 시험은 범위의 경로(`docs/constitution/operations.md` LLM 테스트)를 바꾸지 않아 돌지 않는다. `tools/`는 고치지 않았다.
4. 병합은 "워크트리에서 병합할 때"(`merge.md`)대로 한다. 대기열 항목은 이미 닫았다.

지시문:

```
다음 작업: .scratch/harness/issues/tidy-checkouts-protected-name-matrix-test.md. 보호 이름과 지우는 길을 가로지르는 시험을 PR로 열고 병합한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 delete-judge-paths-miss-protected-name을 티켓 .scratch/harness/issues/tidy-checkouts-protected-name-matrix-test.md로 쓰고 한다
브랜치: chore/tidy-checkouts-protected-name-matrix-test
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-14-1247-tidy-checkouts-protected-name-matrix-test.md 전체. 끝의 "인계(커밋 뒤)" 절이 남은 일이다
이어받을 상태: 인계: 커밋 뒤. 구현·셀프 리뷰·회고·커밋(3fa101708, pre-commit 전부 통과)까지 마쳤고 푸시하지 않았다. PR은 아직 없다. 커밋하지 않은 변경(티켓의 검증 칸 [x], 일지의 인계 절)이 워크트리에 있다. 티켓은 이미 쓰였고 done이다. 시작 프롬프트의 "티켓으로 쓰고"는 이미 한 일이라 다시 쓰지 않는다. 남은 단계는 푸시, PR 열기, 봇 회차, 병합이다. docs/journal/2026-12-14-1247-tidy-checkouts-protected-name-matrix-test.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

- 제목을 `chore/tidy-checkouts-protected-name-matrix-test (인계함)`으로 바꿨다. 워크트리 잠금은 `git worktree unlock`이 출력 없이 끝났다. 멈출 백그라운드 작업은 없었다(셀프 리뷰 서브에이전트 둘과 커밋이 모두 끝났다).
- open-session을 부른다 2026-12-14T05:14:49Z

## 이어받은 세션(PR과 병합)

인계 지시문으로 연 새 세션이다. 제목을 브랜치 이름으로 바꾸고 `EnterWorktree`로 이 워크트리에 들어와 위 "인계(커밋 뒤)"의 남은 일을 했다.

- `git push -u origin chore/tidy-checkouts-protected-name-matrix-test` 뒤 PR 713(`dev` 기준, 제목은 커밋 제목과 같다)을 열고 `@coderabbitai review`를 남겼다. 본문은 `.github/PULL_REQUEST_TEMPLATE.md`에 맞췄고, 남긴 위험에 대소문자가 바뀐 이름의 칸이 없다는 것과 부하에서 흔들린 시간 시험이 두 번 커밋을 막은 일을 적었다.
- `uv run python tools/wait_ci.py 713`이 `끝: 모두 통과. CodeRabbit: Finished`로 끝났다(머리 `3fa1017`, `llm`만 `SKIPPED`, 출력을 읽었다).
- 첫 회차. CodeRabbit은 "No actionable comments"였다. claude-review는 Minor 하나(티켓의 `Status: done`과 비어 있던 수용 기준 "검증 명령이 모두 초록이다"가 어긋난다)와 Nit 하나(분류 시험이 `--help` 사용법 줄을 정규식으로 읽는다)를 냈다. Minor는 인계 때 커밋하지 않고 남긴 티켓 변경(`[x]`)이 이미 고쳐서 이 커밋에 싣는다. Nit은 읽지 못하면 "읽지 못했다"로 빨개지는 시험이라는 것이 그 지적의 설명이고(코멘트를 읽었다, 시험은 다시 돌려 보지 않았다) 변이 확인은 위 "근거"에 있어, 그대로 둔다(첫 회차의 Nit이라 지적마다 판단한 것이다).
- 로컬 모델 시험(`llm_local`)은 범위의 경로를 바꾸지 않아 돌지 않았다.

## 다음

이 티켓의 PR을 연 뒤 봇 회차를 거쳐 병합한다. 병합 뒤 이어질 일은 이 티켓에서 새로 생긴 것이 없다. 남긴 틈(대소문자가 바뀐 이름의 워크트리·`remove` 칸)은 필요하면 새 harness 티켓으로 쓴다.
