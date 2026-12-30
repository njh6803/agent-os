# queue-approval-line-conflict-again: 나란히 도는 두 PR이 같은 대기열 항목에 회차를 더해 승인 줄 한 줄이 충돌했고, 먼저 병합된 쪽을 합치느라 병합 커밋 하나와 pre-commit 한 바퀴가 더 들었다

**상태:** 열림
**어디로:** 하네스 chore: 항목 파일이 회차의 서술을 승인 줄 한 줄에 쌓지 않게 한다. `.scratch/retro-queue/README.md`의 파일 모양과 `tools/queue_open_rows.py`의 읽기를 함께 고친다(후보 둘은 만료된 `queue-item-approval-line-conflicts`의 어디로 줄에 있다)
**승인:** 자체 승인 2026-12-22, 만료된 queue-item-approval-line-conflicts의 3회차(그 항목이 2회차였다), 일지 2026-12-22-1840-answer-eval-design.md. 자체 승인 2026-12-25, 4회차, 일지 2026-12-25-1303-docs-only-pr-light-ci.md. 자체 승인 2026-12-25, 5회차, 일지 2026-12-25-1303-docs-only-pr-light-ci.md. ADR 필요 여부는 그 chore가 정한다(항목 파일의 모양은 ADR 0045가 정했다) 6회차 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md. 7회차 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md. 8회차 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md. 9회차 2026-12-30, 일지 2026-12-30-0702-cannot-answer-notice.md. 10회차 2026-12-30, 일지 2026-12-30-0702-cannot-answer-notice.md. 11회차 2026-12-30, 일지 2026-12-30-0702-cannot-answer-notice.md. 12회차 2026-12-30, 일지 2026-12-30-0702-cannot-answer-notice.md. 13회차 2026-12-30, 일지 2026-12-30-0526-pre-approved-tools.md.

PR 750과 브랜치 `docs/answer-eval-design`이 같은 날 `merge-md-read-whole-for-ticket-merge`의 승인 줄을 고쳤다. 충돌은 그 한 줄뿐이었고 두 쪽의 회차를 손으로 더해 풀었다. 같은 날 두 브랜치가 같은 종류의 사건으로 새 항목을 따로 쓴 것은 충돌이 아니라 겹침이라 이 항목이 세지 않는다.
