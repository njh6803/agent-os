# open-session-inherited-title-row-not-found: **인계 열기의 `split`과 `focus`가 사이드바의 행을 찾지 못해 실패했다**(그때 제목이 `… (인계함)`인 세션이 둘이었다)

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 `split`과 `focus`: 실패의 까닭을 먼저 가른다. 같은 제목의 세션이 여럿인 것이 까닭인지 본다(고침, 원인 미상). `open-session-split-interrupts-new-session`은 같은 열기에서 본 다른 증상이다
**승인:** 자체 승인 2026-12-22, 만료된 open-session-focus-sidebar-row-not-found의 4회차(그 항목이 3회차였다), 6회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md·2026-12-22-1840-answer-eval-design.md·2026-12-23-1347-public-demo-waits-for-rag-engine-0-1.md. ADR 불필요

`split`은 "분할 메뉴가 세 번 닫혔고 행도 못 찾았다"로, `focus`는 "90초 안에 행을 찾지 못했다"로 끝났다. 다음 인계는 같은 제목이 셋이라 두 동작을 돌리지 않았다.

6회차에서도 `split`은 넘긴 세션의 행(`… (인계함)`)을, `focus`는 새 세션의 행을 찾지 못했다. 새 세션의 제목은 `list_sessions`에 맞게 나왔다. 까닭은 보지 않았다.
