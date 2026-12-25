# response-values-from-separate-reads: 한 응답에 담는 값들을 서로 다른 조회 두 번으로 읽어, 그 사이에 다른 프로세스가 커밋하면 어느 한 시점에도 없던 조합을 돌려준다

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때)
**승인:** 자체 승인 2026-12-25, 1회차, 일지 2026-12-25-0540-evaluation-worker.md. ADR 불필요

평가 읽기가 평가 한 건과 줄의 차례를 따로 조회해, worker가 그 사이에 평가를 끝내면 "대기 중인데 차례가 없다"를 돌려줬다. PR 봇 CodeRabbit이 Minor로 잡았고 `235954e7`이 목록 한 번에서 둘을 함께 얻게 고쳤다.
