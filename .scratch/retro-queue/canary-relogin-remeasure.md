# canary-relogin-remeasure: **카나리아 명세의 자식 `claude -p`가 로그인 시간 제한으로 답하지 못해, 규칙 문서를 고친 PR이 카나리아를 측정하지 못한 채 병합됐다. 로그인을 새로 한 뒤 다시 재야 한다**(portal-admin 15. `.claude/rules/widget-admin.md`를 고쳐 `tools/sibling_overlap.py`가 그 규칙을 원천으로 든 명세 일곱을 다시 재라고 알렸다(그 가운데 하나가 이 PR이 새로 쓴 명세다). 새 명세 `.scratch/portal-admin/probes/canary/widget_admin_rule_internal_route.toml`의 실제 회차 네 개가 모두 "this login reached its time limit"로 끝났고 명세 머리에 "측정 아님"으로 적었다. 2026-12-15 티켓 05 세션도 같은 증상이었다고 일지가 적는다)

**상태:** 열림
**어디로:** 사람 몫: 사용자가 Claude에 로그인을 새로 한 뒤, 같은 PR이 알린 명세 일곱(이 PR이 더한 새 명세 하나와 나머지 여섯)을 `tools/canary.py`로 다시 재고 결과 줄을 각 명세 머리에 적는다. 로그인은 에이전트가 할 수 없다
**승인:** 사용자 승인 2026-12-19(넘김의 답: 선택 화면 "카나리아 재측정"에서 "대기열에 사람 몫 항목으로 남긴다 (Recommended)"), 일지 2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md. ADR 불필요
