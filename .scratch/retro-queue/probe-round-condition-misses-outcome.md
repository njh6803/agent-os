# probe-round-condition-misses-outcome: probe-round-marked-measured-unconditionally의 24회차. 새 프로브의 회차 판정식이 재려던 결과를 보지 않아, 실패해도 측정으로 셌을 것을 리뷰가 잡았다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. 판정식이 재려던 결과를 담는지는 글을 읽어야 가려져 검사로 옮기지 못했다
**승인:** 자체 승인 2026-12-31, 24회차(닫힌 probe-round-marked-measured-unconditionally를 잇는다), 일지 2026-12-31-0510-stop-and-status.md. ADR 불필요 25회차 2026-12-31, 일지 2026-12-31-1138-setup-portal-key-and-site-files.md(`register_site.mjs`의 늘 통과하는 단언을 셀프 리뷰가 잡았다).

`stop_status_real`의 리랭커 회차는 컨테이너가 있기만 하면 측정이었고, 프로필 줄을 지운 회차는 `down`의 종료 코드와 남은 컨테이너를 보지 않았다.
