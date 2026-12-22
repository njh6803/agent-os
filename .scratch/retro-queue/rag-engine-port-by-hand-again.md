# rag-engine-port-by-hand-again: agent-os와 rag-engine이 저마다 가진 같은 스크립트(`tools/open_session.ps1`)의 고침이 한쪽에만 들어가, 사용자가 물은 뒤에야 다른 쪽에 손으로 옮겼다

**상태:** 열림
**어디로:** 공통 저장소나 플러그인(만료된 `rag-engine-port-by-hand`의 처방 그대로다. 새 저장소를 세우는 일이라 뽑기 전에 사용자에게 묻고 ADR을 쓴다)
**승인:** 자체 승인 2026-12-23, rag-engine-port-by-hand의 5회차, 일지 2026-12-22-2357-open-session-unread-is-not-closed.md. 뽑을 때 ADR 필요

앞의 네 회차는 agent-os의 변경을 rag-engine에 옮기라는 지시문이었고, 이번은 방향이 반대다(rag-engine PR 230의 고침 셋을 agent-os로 옮겼다). 두 저장소 사이에서 하네스 변경을 손으로 옮긴 일이라 같은 회차로 셌다. 옮기며 한 셀프 리뷰가 새 빈틈을 찾아, 그 고침은 다시 rag-engine으로 옮겨야 한다(그 일지의 "다음").
