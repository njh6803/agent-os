# rerun-runner-handoff-stop-test-flaky: **`tests/tools/test_rerun_runner.py::test_다른_판의_확인을_쥐고_돌던_동안에도_첫_인계에서_멈춘다`가 리눅스 CI에서 한 번 빨개, `.py`를 바꾸지 않은 PR #784의 필수 검사 `verify`를 빨갛게 했다**

**상태:** 열림
**어디로:** `tests/tools/test_rerun_runner.py`와 `tools/rerun_runner.py`: 회차 A의 인계와 회차 B의 기다림이 겹치는 차례를 부하를 건 반복 실행으로 재현해 원인을 가른 뒤 고친다. 시간을 재는 시험이 아니어서 306의 "부하에서 빨간 시간 시험"인지도 가르지 않았다
**승인:** 자체 승인 2026-12-25, 1회차(고침), 일지 2026-12-25-1455-site-picks-a-login-server.md. ADR 불필요. 2회차 자체 승인 2026-12-29, 일지 2026-12-28-1532-tool-and-phrase-checks-and-rounds.md(윈도 로컬 pre-commit에서 같은 단언이 빨갰고, 그 시험 파일만 돌리면 통과했다) 3회차 자체 승인 2026-12-29, 일지 2026-12-29-1849-login-completes-and-shows-the-name.md(같은 파일의 `test_파일럿에서는_인계로_멈추지_않는다`가 클라우드 세션의 pre-commit에서 빨갰다. `run()`이 0 대신 1이었고 그 파일만 돌리면 63 통과했다. 같은 원인인지는 확인하지 않았다). 4회차 2026-12-31, 일지 2026-12-31-1407-setup-env-and-certificates.md(`dev`를 합친 커밋의 pre-commit에서 `test_파일럿에서는_인계로_멈추지_않는다`가 같은 모양으로 빨갰고, 그 파일만 돌리면 63 통과했다). 5회차 2026-12-31, 일지 2026-12-31-1138-setup-portal-key-and-site-files.md(고침 커밋의 첫 시도에서 `test_첫_인계가_나면_새_회차를_열지_않는다`가 빨갰고, 그 파일만 돌리면 통과했다. 같은 원인인지는 확인하지 않았다).

관찰(실행 51768872269의 `python` 잡, 커밋 `af8b63dd`): `board.run()`은 1이었고, 다음 단언인 `--confirm-handoff` 안내 줄이 `board.lines`에 없었다. 나머지 10775개는 통과했다. 손상은 없다(병합 전 대기).
