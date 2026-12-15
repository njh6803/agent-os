# ticket-numbered-before-its-blocker: 티켓 09가 10을 기다리는데 번호가 10보다 앞서, `to-tickets` 5단계의 "numbered from `01` in dependency order (blockers first)"를 어긴 채 사용자 승인을 받았고 셀프 리뷰 명세 축이 Minor로 잡았다

**상태:** 만료 2026-12-16 (ADR 0036)
**어디로:** `tools/`의 저장소 상태 검사 후보: 기능 티켓(`.scratch/<slug>/issues/<NN>-*.md`)의 `**Blocked by:**` 줄이 든 번호가 모두 그 티켓의 `<NN>`보다 작은지 본다. 이미 쓴 티켓에 어긋난 것이 있으면 그 기능은 빼거나 알림으로 둔다. 검사로 옮길 수 없으면 `.claude/skills/to-tickets/SKILL.md` 4단계(사용자에게 나눔을 보이기 전에 번호를 막는 관계의 차례로 매긴다)로 간다. 새 검사라 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-01, 1회차, 일지 2026-12-01-1218-widget-login-state-tickets.md. ADR 불필요

(사용자에게 보인 나눔의 표에서 이미 09가 10을 기다렸다. 번호가 왜 그렇게 매겨졌는지는 일지에 없다. 승인 뒤에 번호를 바꾸면 티켓·명세·일지의 09와 10을 가리키는 자리를 모두 고쳐야 해 그대로 두었다. 다음 티켓은 번호가 아니라 Blocked by가 모두 done인 것으로 고르므로 09가 먼저 열리지는 않는다)
