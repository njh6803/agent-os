# contract-ticket-not-first-unexplained: **헌법(`docs/constitution/operations.md`, patch)을 고치는 티켓 02가 기능의 둘째 티켓인데 `docs/agents/issue-tracker.md` 43줄 "계약을 바꾸는 티켓은 그 기능의 첫 티켓이며 다른 티켓을 막는다"의 예외와 까닭을 적지 않아 셀프 리뷰 명세 축이 Minor로 잡았다**

**상태:** 만료 2026-12-21 (ADR 0036)
**어디로:** `docs/agents/issue-tracker.md` 43줄: 첫 티켓이 아닌 계약 티켓이 예외와 까닭을 적게 하는 문장. 선례 셋(postgres-foundation 03, design-system 02, widget-runtime-values 02)이 같은 꼴로 예외를 적어 그 줄이 관행과 어긋난다. 처방이 예외를 허용하는 문장이 되면 가드레일을 느슨하게 하는 것이라 retro 4단계대로 사용자에게 넘긴다. 다섯 번째에 반영한다
**승인:** 자체 승인 2026-11-27, 1회차, 일지 2026-11-27-1523-widget-runtime-values-tickets.md. 2회차(2026-12-05), 일지 2026-12-05-0103-ops-backup-upgrade-tickets.md(계약에 경로를 더하는 06·07·09가 첫 티켓이 아닌데 예외와 까닭을 적지 않아 셀프 리뷰 두 축이 Minor로 잡았고, 명세와 01 머리에 예외를 적었다. admin-login도 같은 예외를 골랐지만 그 티켓 01 머리가 까닭을 적어 이 항목의 사건으로 세지 않았다). ADR 불필요(예외를 허용하는 문장이면 넘긴다)
