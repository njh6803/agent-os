# mutation-marker-exception-name-only: 변이 표의 표지를 `AssertionError`처럼 어느 단언이 실패해도 찍히는 예외 이름으로만 골라, 고른 단언이 빨개졌다는 표지가 되지 못했다(`probes.md` 첫 항목을 어김. 셀프 리뷰 표준 축이 잡았다)

**상태:** 열림
**어디로:** `tools/mutate.py`의 `_verdict_only`(닫힌 0313이 더한 검사)가 러너의 판정 낱말에 더해 예외 이름만으로 된 표지도 거부하게 한다. 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-31, 0313의 2회차, 일지 2026-12-31-1221-reveal-and-hide-unfinished-markdown.md. ADR 불필요
