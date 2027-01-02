# mutate-full-run-before-review-warned-not-stopped: 셀프 리뷰 전에 변이 표 전체를 돌려, 리뷰가 시험을 고치자 표를 다시 돌았다(359의 5회차)

**상태:** 열림
**어디로:** `tools/mutate.py`: 고르지 않은 전체 실행이 표나 그 대상이나 시험에 커밋하지 않은 변경이 있으면 알림 대신 멈추고, 알고 돌리는 길은 따로 받는다(고친 판의 빨강만 먼저 보는 것은 이름·번호·`--since`로 고른 실행이다)
**승인:** 자체 승인 2027-01-02, 359의 5회차, 일지 2027-01-01-1749-reference-e2e-operations.md. ADR 불필요

`_note_uncommitted`의 알림은 나왔지만(`.scratch/deploy-package/probes/reference_e2e_mutations.toml`의 실행 로그) 백그라운드 실행이라 끝난 뒤에야 읽었다.
