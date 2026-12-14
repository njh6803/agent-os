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

## 회고

이 세션 하나의 일을 이 일지로 본다. 후보 넷을 냈다. 승인 0, 기각 4, 넘김 0이다.

- **기각: 워크트리 가드가 복합 Bash 명령을 두 번 거부했다.** `cd <경로> && git …`와 `mktemp`를 셸 치환으로 쓴 `… && git …`였다. 앱 가드가 그 자리에서 막았고, 명령을 하나씩 나눠 쳐서 지났다. `CLAUDE.md` 환경 함정이 이미 적고, 같은 일을 다룬 닫힌 항목(`.scratch/retro-queue/0122.md`, 10회차)이 있다. 이미 있는 가드가 그 자리에서 막은 사건이라 회차로 세지 않는다.
- **기각: 훅이 알린 것 셋.** 파이프 뒤의 종료 코드(`ruff check … | head`), ruff 줄 길이 100 초과(주석과 독스트링), 도구 호출 앞의 영어 한 줄. 훅이 그 자리에서 알렸고 바로 고쳤다.
- **기각: 큰 문서를 통으로 읽었다.** `merge.md`(약 2.3만 자)는 지시문이 Read로 열라고 했고, 최근 일지(약 2.3만 자)는 서식을 보려고 열었다. 큰 결과 알림 훅이 두 번 알렸다. 일지는 앞 서른 줄이면 됐으므로 비용이지만, 사건이 한 번이고 훅이 이미 알린다.
- **기각: 검사 러너(`run_checks.py`)가 도는 동안 검사 대상 시험 파일을 고쳤다.** 러너의 결과가 낡은 파일의 것이 될 수 있어 끝난 뒤 다시 치기로 했다. 다시 칠 비용 말고 손해가 없고, 사건이 한 번이다.

만료: `uv run python tools/queue_open_rows.py`의 "만료할 항목"이 `(없음)`이었다(출력을 손으로 봤다). 그래서 상태 줄을 고친 만료 항목도 없다. 대기열에 더한 항목도 없다.

## 다음

이 티켓의 PR을 연 뒤 봇 회차를 거쳐 병합한다. 병합 뒤 이어질 일은 이 티켓에서 새로 생긴 것이 없다. 남긴 틈(대소문자가 바뀐 이름의 워크트리·`remove` 칸)은 필요하면 새 harness 티켓으로 쓴다.
