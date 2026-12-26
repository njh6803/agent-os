# llm-local-run-before-last-bot-round: 로컬 모델 시험을 PR을 열기 전 커밋 전 작업 트리로 돌려, 기록이 병합 조건에 쓰이지 못하고 비용을 한 번 더 들였다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. 후보는 `tools/llm_local.py`가 비용 어림을 찍을 때 범위 경로에 커밋하지 않은 변경이 있으면 "이 기록은 병합 조건에 쓰지 못한다"를 함께 알리는 것이다
**승인:** 자체 승인 2026-12-24, llm-local-record-uncommitted-tree의 2회차, 일지 2026-12-24-1511-evaluation-set-routes.md. 자체 승인 2026-12-25, 3회차, 일지 2026-12-25-0540-evaluation-worker.md. ADR은 operations.md를 고칠 때만 필요

`next-session` `merge.md` 3은 마지막 봇 회차를 반영한 뒤 한 번 돌리라고 적는데, 구현 세션의 일지 "남은 일"이 이 시험을 PR보다 앞에 두었고 다음 세션이 그 차례대로 돌렸다. 사용자가 비용을 두 번 확인했다.
