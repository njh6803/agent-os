# bot-comments-not-reread-after-later-pushes: 봇 리뷰를 반영하며 일반 코멘트를 다시 읽지 않아, 뒤의 푸시에 달린 claude-review 코멘트 둘을 빠뜨리고 첫 코멘트만 보고했다

**상태:** 열림
**어디로:** `tools/wait_ci.py`: 끝 줄에 이 헤드까지 달린 봇 코멘트의 수와 가장 늦은 것의 id를 찍는다. 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-0552-evaluation-result-screen.md. ADR 불필요

`pr-feedback` 3단계는 인라인 코멘트, 리뷰 요약, 일반 코멘트 셋을 모두 읽으라고 한다. claude-review는 일반 코멘트로 푸시마다 하나씩 단다. 커밋 전 셀프 리뷰의 표준 축이 잡았다.
