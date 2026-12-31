# wait-ci-shows-skipped-over-success: `tools/wait_ci.py`가 PR 실행의 `llm` 성공 대신 같은 커밋의 푸시 실행의 `SKIPPED`를 찍어, 검사 결과를 REST로 다시 읽었다

**상태:** 열림
**어디로:** `tools/wait_ci.py`의 `_worse`와 그 시험: 같은 이름의 통과 값이 둘이면 `SUCCESS`를 남긴다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-30-2346-pin-doc-search-server-version.md. ADR 불필요

`_worse`는 앞의 값이 통과 값이면 뒤의 값을 남긴다. 그래서 통과 값끼리는 읽은 순서가 표시를 정하고, 실패는 순서와 상관없이 남는다(코드를 읽은 것이고 돌려 보지 않았다). 사건은 #864의 머리 `a1e1761`이다.
