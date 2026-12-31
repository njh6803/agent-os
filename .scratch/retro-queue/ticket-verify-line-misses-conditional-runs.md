# ticket-verify-line-misses-conditional-runs: 티켓의 검증 줄이 `CLAUDE.md` 검증 명령의 조건을 다 옮기지 않았다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. 길은 둘이고 다섯 번째에 고른다. 하나는 `.claude/skills/to-tickets/SKILL.md` 5단계에 건드리는 폴더마다 조건을 대 보는 걸음을 두는 것이다. 다른 하나는 티켓이 조건을 되풀이해 적지 않고 원천(`CLAUDE.md` 검증 명령. 구현 세션이 다시 읽는 자리다)을 가리키기만 하는 것이다
**승인:** 자체 승인 2026-12-23, 1회차, 일지 2026-12-23-0003-portal-login-tickets.md, 자체 승인 2026-12-24, 2회차, 일지 2026-12-24-1215-seal-secret-and-report-login-server-states.md, 자체 승인 2026-12-27, 3회차, 일지 2026-12-27-1640-portal-login-ticket-split.md(티켓 01·02·05의 위젯 관리 화면 e2e와 06·08의 단독 배포 e2e). 자체 승인 2026-12-28, 4회차, 일지 2026-12-27-2246-proxy-log-drops-login-query.md. ADR 불필요. 5회차 2026-12-29, 일지 2026-12-29-1315-step-up-login-tickets.md(티켓 04의 위젯 사진 비교, 05의 위젯 관리 화면 e2e, 06의 사진 비교가 계기와 달랐다. 셀프 리뷰 두 축이 Minor로 잡았다). 6회차 2026-12-30, 일지 2026-12-30-0918-pilot-release-tickets.md(티켓 09가 묶음을 짓는 도구를 고치는데 단독 배포의 실제 모델 시험이 빠졌다. 셀프 리뷰 명세 축이 Minor로 잡았다). 8회차 2026-12-31, 일지 2026-12-31-1800-end-to-end-check-and-guides.md(step-up-login 10이 `deploy/standalone/`을 고치는데 검증 줄과 구현 세션 모두 단독 배포의 실제 모델 시험을 빠뜨렸다. CodeRabbit이 Minor로 잡았다).

위젯 테스트 페이지를 건드리는 티켓 다섯에 `-m llm_portal`이 빠졌고, 하나는 e2e를 치지 않는다고 적었고, 하나에는 위젯 관리 화면 e2e가 빠졌다. 셀프 리뷰 두 축이 Minor로 잡았다. `ticket-verify-boxes-before-gate`는 검증 칸을 미리 표시한 일이라 다른 일이다. 그 티켓들은 뒤에 버려 저장소에 없다.
