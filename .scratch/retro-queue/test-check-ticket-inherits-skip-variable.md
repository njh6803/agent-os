# test-check-ticket-inherits-skip-variable: 커밋에 준 `SKIP` 환경 변수가 티켓 검사 시험의 임시 저장소까지 전해져, 막혀야 하는 시험이 빨개졌다

**상태:** 열림
**어디로:** 고침: `tests/tools/test_check_ticket.py`의 임시 저장소 환경에서 `SKIP`을 뺀다
**승인:** 자체 승인 2027-01-01, 1회차(고침), 일지 2027-01-01-0957-reference-e2e.md. ADR 불필요

`SKIP=check-ticket`을 준 커밋에서 "지나면 안 된다" 단언이 빨갰고, 변수 없이 돌리면 통과했다. 그 파일의 `repo.env`는 `os.environ`에서 저장소 위치 변수만 빼므로 `SKIP`이 진짜 pre-commit 시험까지 전해진다(코드를 읽었다. 고친 뒤 빨강이 사라지는지는 재지 않았다).
