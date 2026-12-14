# handoff-hook-skips-background-commit: 백그라운드로 띄운 커밋 직후의 인계 계기를 "끝 알림 뒤에 연다"는 문장으로 바꾼다

**What to build:** `tools/hook_handoff.py`는 `git commit`이 든 Bash·PowerShell 호출이 돌아오면 곧바로 `커밋 뒤` 인계 계기를 낸다. 그런데 `run_in_background`로 띄운 커밋은 호출이 명령을 띄운 때에 돌아오므로, 계기는 pre-commit이 아직 도는 중에 온다. 계기 문장이 "방금 친 명령이 성공했으면"이라 모델이 `handoff.md`를 열어 판정까지 하지만, 커밋이 뒤에 실패하면 경계가 아니었다. 그리고 훅은 커밋이 끝난 알림 뒤에는 다시 오지 않으므로, 계기를 받은 세션은 끝 알림 뒤에 절차로 돌아오는 길을 스스로 기억해야 한다(대기열 항목에 31회차까지 쌓였다. 커밋이 pre-commit에 막혀 경계가 아니었던 때도 있었고, 성공했는데 계기를 이미 지나 보낸 때도 있었다).

이 티켓은 훅이 그 호출을 알아보고 문장을 바꾸게 한다. 침묵하게 하지 않는 까닭: 훅은 끝 알림 뒤에 다시 오지 않으므로 침묵하면 인계 계기가 영영 나지 않는다. 근거는 메커니즘이다(이 훅은 도구 호출 뒤에만 돌고 끝 알림은 도구 호출이 아니다). 실제로 본 것은 대기열 항목 26회차 하나이고 그 회차는 같은 때 컨텍스트 압축과 섞였다(29회차는 계기가 알림 전에 왔고 커밋이 실패했다는 것만 적었다).

- **판정.** 계기의 경계가 `커밋 뒤`이고 호출 입력의 `run_in_background`가 `true`이면(Bash·PowerShell 모두) 백그라운드 커밋이다. `tool_input.run_in_background`는 `tools/morning_collect.py`가 같은 이름으로 읽는 키다. 경계가 `PR 연 뒤`나 `셀프 리뷰 직전`이면 바꾸지 않는다.
- **문장.** 세션 컨텍스트 크기와 문턱, 커밋을 백그라운드로 띄워 아직 끝나지 않았다는 것, 지금은 `handoff.md`를 열지 않는다는 것, 끝 알림을 받아 성공했으면 그때 그 파일(`skill_for`가 고른 경로)을 Read로 열어 인계 계기로 따른다는 것, 실패했으면 경계가 아니라는 것, 이 계기는 끝 알림 뒤에 다시 오지 않는다는 것을 담는다.
- **표지.** 이 문장은 인계를 지시한 것이 아니라 미룬 것이므로 `hook_handoff_notice`(Stop)의 표지를 만들지 않는다. 그래서 커밋을 기다리며 끝나는 턴의 Stop 알림은 그대로 날 수 있다.
- **`handoff.md`는 고치지 않는다.** 대기열 항목은 "훅이 판정하기 어려우면" 그 파일에 한 줄을 적으라고 했는데, 훅이 판정할 수 있으므로 적지 않는다. 그 파일은 카나리아 명세 일곱 개(`next_session_handoff_*.toml`)의 원천이라 고치면 `claude -p` 세션을 일곱 번 돌려야 하고(`tools/sibling_overlap.py`가 알렸다), 같은 뜻을 훅 문장과 이 파일에 두 번 적게 된다. 훅이 옛 판(주 체크아웃의 옛 사본)인 동안에는 지금처럼 계기가 먼저 오는 채로 남는다.
- **못 보는 것.** 앞의 `&`나 `nohup`으로 직접 백그라운드에 보낸 커밋(`run_in_background` 없이)은 호출이 곧바로 돌아와도 알아보지 못한다. `gh pr create`를 백그라운드로 띄운 경우도 그대로 둔다(대기열 항목이 세 사건은 모두 커밋이다). 독스트링의 못 보는 것에 적고 시험으로 고정한다. 못 보는 것에는 둘이 더 든다. 미룬 문장을 받은 모델이 끝 알림 뒤에 정말 파일을 여는지(문장은 커밋 호출의 도구 결과에만 있어 모델의 기억에 기댄다. 시험은 글자만 고정하고 모델이 따르는지는 재지 않았다)와, 실제 훅 페이로드에 `tool_input.run_in_background`가 실리는지(훅이 받은 실제 입력의 기록이 없다. 표의 사례는 그 키를 더해 지은 것이다).

같은 훅 파일을 고치는 대기열 518(`인계 못함` 뒤의 재계기)과 `tools/hook_payloads.toml`을 같이 고칠 `probe-round-marked-measured-unconditionally`는 이번에 열지 않았다. 이 티켓이 페이로드 표에 사례 하나를 더하므로, 그 둘은 이 티켓이 병합된 뒤에 고른다.

**대기열:** handoff-trigger-before-background-commit-ends

**Status:** done

## 수용 기준

- [x] `커밋 뒤` 경계에서 `run_in_background`가 `true`이면 문턱 위 세션에서 "끝 알림 뒤에 연다"는 문장이 나오고, 문장에 크기·문턱·`handoff.md` 경로·"성공했으면"·"다시 오지 않는다"가 든다(Bash와 PowerShell 모두)
- [x] `run_in_background`가 없거나 `false`이거나 참이 아닌 값(문자열 `"true"`)이면 지금의 계기 문장 그대로다
- [x] `PR 연 뒤`·`셀프 리뷰 직전`은 `run_in_background`가 참이어도 문장이 그대로다
- [x] 미룬 문장은 Stop 알림의 표지를 만들지 않는다(자식 프로세스로 돌려 본다). 지금의 계기 문장은 만든다
- [x] 문턱 아래, 서브에이전트, 클라우드 세션은 백그라운드 커밋에서도 침묵이다
- [x] 독스트링에 이 갈래와 못 보는 것(셸이 직접 보낸 백그라운드, 백그라운드 `gh pr create`)을 적고 시험으로 고정했다
- [x] 페이로드 표(`tools/hook_payloads.toml`)에 백그라운드 커밋 사례가 있고, 지금의 `run_hooks`가 초록이다
- [x] `handoff.md`는 고치지 않았고 그 까닭을 위에 적었다(카나리아 명세 일곱 개의 원천)
- [x] 대기열 항목의 반영을 닫았다
- [x] 검증 명령이 모두 초록이다(아래 "검증". 시간 시험 셋은 부하에서 한 번 빨갛고 홀로 돌리면 초록이었다)

## 검증

셀프 리뷰를 반영한 뒤의 결과다(모두 손으로 쳤다).

- `uv run pytest tests/tools/test_hook_handoff.py -q`: 65건 통과.
- `uv run ruff check`와 `ruff format --check`(두 파이썬 파일): 통과.
- `uv run python tools/run_checks.py`(33분 6초, 다른 세션이 여럿 돌던 때): check-ticket, zizmor, check-notes, lint-imports, check-instructions, check-type-escapes, pyright, pyright-linux, run-hooks, web-verify는 통과, pytest는 9620건 통과에 3건 실패했다. 실패는 `tests/channel/cli/test_interrupt.py`의 둘(Ctrl+C를 누른 자식이 30초 안에 끝나지 않았다)과 `tests/tools/test_rerun_runner.py`의 하나이고, 모두 시간에 기대는 시험이다. 이 변경이 건드린 파일과 이어지지 않는다. 그 셋(`test_interrupt.py` 전체와 `test_rerun_runner.py`의 그 하나)을 홀로 다시 돌리니 7건 통과했다(8분 51초). 부하에서만 빨간 시험으로 본다(`.claude/rules/tests.md`의 시간 단언 항목과 같은 모양이다).
- ruff 둘의 전체 저장소 판(`uv run ruff check .`, `ruff format --check .`)은 pre-commit이 스테이지된 `.py`로 돌린다.
