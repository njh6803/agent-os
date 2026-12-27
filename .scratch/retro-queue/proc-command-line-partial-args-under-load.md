# proc-command-line-partial-args-under-load: **`tests/tools/test_proc_command_line.py::test_살아_있는_프로세스의_명령_줄을_낱말로_읽는다`가 윈도의 pre-commit에서 띄운 자식의 명령 줄을 `python.exe` 경로 하나로 읽어 한 번 빨갰다**(portal-login-admin 06의 둘째 커밋 시도. 10604개 통과, 1개 실패였고 그 파일만 돌리면 12개가 통과했다). 부하가 있을 때 인자가 채워지기 전의 값을 읽은 것으로 어림한다(재지 않았다)

**상태:** 열림
**어디로:** `tools/proc_command_line.py`와 `tests/tools/test_proc_command_line.py`: 부하를 건 반복 실행으로 먼저 재현해 원인을 가른 뒤 고친다. `command_line`이 다시 읽는 것은 읽은 값이 `None`일 때뿐이라 일부만 읽힌 값은 그대로 돌려준다(`settled`, 코드를 읽었다)
**승인:** 자체 승인 2026-12-25, 0456의 5회차, 일지 2026-12-25-0612-login-server-list-review.md. ADR 불필요
