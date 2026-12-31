# run-checks-help-starts-full-run: 0348의 4회차. `tools/run_checks.py`가 인자를 읽지 않아, 쓰는 법을 보려고 친 `--help`가 pytest를 포함한 전체 검사를 띄웠고, 같은 PC에서 다른 세션의 pre-commit이 슬롯을 쓰던 때라 중재 세션이 그 실행을 끊었다

**상태:** 만료 2027-01-01 (ADR 0036)
**어디로:** `tools/run_hooks.py`(0348이 함께 든 것): `-h`·`--help`면 쓰는 법을 찍고 0, 모르는 인자면 2로 끝난다. 그 시험. `tools/run_checks.py`의 몫은 반영했다(2026-12-24, 티켓 `.scratch/harness/issues/docs-only-commit-light-checks.md`. `--commit`을 받게 하며 인자를 읽는다). 같은 꼴(인자를 읽지 않거나 `--help`를 다른 값으로 읽는 도구)이 0251(`tools/sibling_overlap.py`)과 0348에 이어 넷째라, 사례 하나를 고치기보다 `tools/`의 실행 스크립트가 모르는 인자를 거절하는지 보는 검사 하나로 종류 전체를 없애는 길을 먼저 본다
**승인:** 자체 승인 2026-12-17, 0348의 4회차(고침. 0348은 3회차로 만료됐다), 일지 2026-12-17-1907-portal-login-spec-review.md. ADR 불필요

첫 커밋의 pre-commit이 검사 넷의 출력 없는 실패로 끝난 뒤, 러너의 실패 보고 방식을 보려고 `uv run python tools/run_checks.py --help`를 쳤다. `main()`은 `sys.argv`를 읽지 않아(코드를 읽었다) 전체 검사를 띄웠고, 출력은 검사 여섯 줄 뒤에 끊겨 1로 끝났다. 중재 세션 "커밋 실패 중재 처리"가 portal-admin 11의 pre-commit이 도는 중이라 그 실행을 끊었다고 알려 왔다.
