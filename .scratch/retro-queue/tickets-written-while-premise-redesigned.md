# tickets-written-while-premise-redesigned: 티켓 11장을 쓰는 동안 다른 세션의 설계 인터뷰가 그 명세의 전제(로그인 서버 항목을 설정 파일에 둔다)를 바꿔, 셀프 리뷰와 PR 직전 리뷰까지 마친 티켓을 모두 버렸다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. 후보는 `.claude/skills/to-tickets/SKILL.md` 1단계다. 명세를 나누기 전에 도는 세션(클라우드 세션도)을 `ListAgents`로 보고, 그 명세의 전제를 바꿀 수 있는 옆 기능의 설계가 돌고 있으면 티켓을 쓰기 전에 사용자에게 순서를 묻는다. 앞 회차의 처방(형제 워크트리의 같은 폴더를 보는 훅)으로는 이번 일을 잡지 못한다. 설계가 PR 없는 클라우드 브랜치에서 돌아, 겹침 도구가 보는 형제(기준 브랜치, 열린 PR, 이 PC의 워크트리. `tools/sibling_overlap.py`의 독스트링)에 없었다
**승인:** 자체 승인 2026-12-24, sibling-same-feature-folder-edit의 4회차(그 항목은 만료 2026-11-30, 3회차였다), 일지 2026-12-23-0003-portal-login-tickets.md. ADR 불필요

옆 기능은 portal-login-admin이고 설계는 클라우드 세션에서 돌았다(일지 2026-12-22-1236-portal-login-admin-design.md). 옛 명세는 그 기능이 portal-login 뒤에 온다고 적었는데 설계가 차례를 뒤집었다.
