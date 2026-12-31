# e2e-test-depends-on-earlier-test: 새 e2e 시험이 앞 시험이 남긴 데이터(평가 세트)에 기대어, 혼자 돌리면 실패하는 채로 셀프 리뷰를 지났다

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때): e2e 시험은 자기가 읽는 데이터를 스스로 만든다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md. ADR 불필요

PR 직전 `bug-perf-review`가 잡았다. `playwright test -g`로 그 시험만 돌리면 평가 세트 탭을 찾지 못해 시간 초과였다.
