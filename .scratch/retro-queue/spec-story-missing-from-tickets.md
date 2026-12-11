# spec-story-missing-from-tickets: 명세의 사용자 이야기 마흔다섯 가운데 하나(40, 시험이 자기 접두의 데이터베이스를 받는다)를 어느 티켓도 번호로 들지 않았고, 셀프 리뷰 두 축이 잡았다

**상태:** 만료 2026-12-11 (ADR 0036)
**어디로:** 저장소 상태 시험(`tests/` 아래 새 시험) 후보: 티켓이 사용자 이야기 번호를 드는 기능(`.scratch/<slug>/issues/`의 티켓 하나 이상이 `사용자 이야기`를 적는 기능)이면, 명세 `.scratch/<slug>/spec.md`의 번호 목록(`<N>. As a`)이 그 기능의 티켓 가운데 하나 이상에 번호로 드는지 본다. 지금은 postgres-foundation 넷과 connection-check 여섯 가운데 셋이 번호를 들고 release-image·local-model은 들지 않는다. 번호를 드는 것이 규약이 아니라 서식의 관행이라, 시험을 걸기 전에 `docs/agents/issue-tracker.md`에 그 서식을 적을지 함께 정한다. 새 검사라 문턱은 다섯 번째 반복이고 그 전에는 회차를 센다
**승인:** 자체 승인 2026-11-25, 1회차, 일지 2026-11-24-2305-widget-admin-server-tickets.md. 2회차(2026-11-25), 일지 2026-11-25-1007-admin-login-tickets.md. ADR 불필요
