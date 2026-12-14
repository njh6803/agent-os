# tidy-checkouts-protected-name-matrix-test: 보호 이름과 판정 길을 가로지르는 시험을 더한다

**What to build:** `tests/tools/test_tidy_checkouts.py` 에 시험 하나를 더한다. `tools/tidy_checkouts.py` 의 `PROTECTED_BRANCHES` 에 든 이름(`main`, `master`, `dev`) 하나마다, 그 이름의 브랜치를 지우는 길 넷(워크트리를 판정하는 `judge`, 체크아웃되지 않은 브랜치를 판정하는 `judge_branch`, 그 판정을 다시 하는 `remove` 와 `remove-branch`)이 모두 남기는지 칸마다 가린다. 앞 세션이 `dev` 를 보호 이름에 더하며 체크아웃되지 않은 브랜치의 길에만 이름 검사를 넣었고, `dev` 를 체크아웃한 깨끗한 워크트리를 지우는 길이 셀프 리뷰와 반박을 지나 PR 직전 CodeRabbit 에서야 Major 로 나왔다. 그때는 `dev` 워크트리 한 칸만 시험으로 고쳤다. 이 시험은 문장이 아니라 이름 × 길의 곱을 시험이 강제하게 해서, 보호 이름을 더하거나 지우는 길을 더할 때 빠진 칸이 빨개지게 한다.

- 이름 칸은 `PROTECTED_BRANCHES` 에서 바로 만들어 이름을 더하면 칸이 저절로 늘고, 길 칸은 `tidy_checkouts` 의 하위 명령 목록(`--help` 의 `{judge,…}`)을 시험의 분류표와 맞대어 새 하위 명령이 생기면 분류하기 전까지 빨개진다.
- 지우는 도구 항목(`.claude/rules/tools.md`)에는 문장을 더하지 않는다. 승인은 대기열 항목 `delete-judge-paths-miss-protected-name` 의 자체 승인(2026-11-12)이다. ADR 은 필요 없다.

**대기열:** delete-judge-paths-miss-protected-name

**Status:** done

## 수용 기준

- [x] 보호 이름마다 워크트리 `judge` 가 그 이름의 깨끗한 워크트리를 `남긴다` 로 찍고, `remove` 는 1로 끝나며 워크트리와 브랜치가 남는다. 병합된 PR 의 머리가 그 이름인 상태로 시험한다(`dev`→`main` 릴리스 PR 이 만드는 모양)
- [x] 보호 이름마다 체크아웃되지 않은 브랜치 `judge` 가 `브랜치를 남긴다` 로 찍고, `remove-branch` 는 1로 끝나며 브랜치가 남는다. 끝이 `origin/main` 에 들어 있고 병합된 PR 의 머리가 그 이름이라 가드가 없으면 지울 것으로 나오는 모양이다
- [x] 이름 칸은 `PROTECTED_BRANCHES` 에서 만든다. 하위 명령 분류표가 `--help` 의 하위 명령과 어긋나면(새 하위 명령이 분류에 없거나, 분류에 있는 것이 사라지면) 빨개진다
- [x] 반박: 시험이 실제로 가드를 보는지, `judge` 의 워크트리 가드와 `_judge_branch_merged` 의 가드를 각각 임시로 지워 해당 칸이 빨개지는지 손으로 본다(변이 결과를 티켓 아래에 적는다)
- [x] 검증 명령이 모두 초록이다(셋째 커밋 시도의 pre-commit에서 `tools/run_checks.py`의 열한 줄과 ruff 둘이 모두 `Passed`. 앞선 두 시도는 이 변경과 무관한 시간 시험이 빨개 실패했다. 일지 2026-12-14-1247)
- [x] 대기열 항목 `delete-judge-paths-miss-protected-name` 을 닫는다

## 반박 결과

임시 저장소의 실제 git 으로 돈 시험에서 `tools/tidy_checkouts.py` 의 가드 조건 앞에 `False and` 를 임시로 붙여 손으로 봤다(프로브로 커밋하지 않았고, 본 뒤 되돌려 `git diff` 에 `tools/` 변경이 없음을 확인했다).

- 워크트리 `judge` 의 가드(`if wt.branch.casefold() in PROTECTED_BRANCHES`)를 끄면 `judge-워크트리`와 `remove-워크트리` 칸이 이름 셋(`dev`, `main`, `master`)에서 모두 빨개졌다(6칸). 체크아웃되지 않은 브랜치 칸은 그대로 초록이었다
- `_judge_branch_merged` 의 가드를 끄면 `judge-체크아웃되지 않은 브랜치`와 `remove-branch-체크아웃되지 않은 브랜치` 칸이 이름 셋에서 모두 빨개졌다(6칸). 워크트리 칸은 그대로 초록이었다

두 가드가 서로의 칸을 가리지 않으므로, 한쪽에만 검사를 넣는 실수가 다시 나면 빠진 쪽의 칸이 빨개진다.

## 남긴 것

- 칸은 `PROTECTED_BRANCHES` 의 값(소문자)만 넣는다. 대소문자가 바뀐 이름(`Dev`, `DEV`)은 `judge_branch` 만 기존 `test_보호_브랜치는_이름의_대소문자와_상관없이_지우지_않는다` 가 덮고, 워크트리 `judge` 와 `remove`·`remove-branch` 의 `casefold` 견줌은 칸에 없다(셀프 리뷰 표준 축의 지적). 이 PC(win32)에서는 `main` 이 있는 임시 저장소에 `git branch Main` 을 치면 `A branch named 'Main' already exists` 로 실패했다(손으로 봤다. 커밋하지 않은 스크래치 스크립트로 한 번 돌렸다). `main` 은 시험 저장소가 이미 갖고 있어서 이름 셋에 같은 방식으로 대문자 칸을 곱하지 못했다. `dev`, `master` 가 윈도에서 같은 꼴로 막히는지는 보지 않았다. 이 틈은 이 티켓의 수용 기준(대기열 항목의 "어디로" 줄) 밖이라 닫지 않았다
