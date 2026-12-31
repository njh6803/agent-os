# behind-base-found-after-first-commit: 첫 커밋 전에 `origin/dev`가 앞선 것을 보고도 당기지 않아, 커밋 뒤에 합치고 전체 검사를 한 번 더 돌았다

**상태:** 열림
**어디로:** 첫 커밋 전에 기준 브랜치가 앞섰고 이 브랜치에 커밋이 없으면 fast-forward로 먼저 당겨, 커밋의 pre-commit이 합친 나무를 보게 한다. `git commit` 때 알리는 계기 훅이 후보다. 더하는 것이라 다섯 번째 반복이나 손상이 한 번 났을 때 반영한다
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-29-1919-adr-history-reread-body.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-30-0801-halted-run-records-calls-in-flight.md. 3회차 2026-12-30, 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md. 4회차 2026-12-31, 일지 2026-12-31-0835-cloud-session-sets-origin-head.md.

그 세션은 파일이 겹치지 않는 것만 보고 커밋했고, 푸시 훅이 뒤처진 푸시를 막았다. 충돌 없는 합치기에는 pre-commit이 돌지 않아 `tools/run_checks.py`를 따로 돌렸고(10분 36초), 그 차례를 받느라 약 45분을 기다렸다. 스테이지한 변경이 있는 채 fast-forward가 되는지는 재지 않았다.
