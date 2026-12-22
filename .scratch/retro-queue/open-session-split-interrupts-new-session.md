# open-session-split-interrupts-new-session: **`tools/open_session.ps1`의 `split`이 도는 동안 방금 연 새 세션의 첫 턴이 끊겨, 사람이 그 세션에 직접 이어 달라고 말해야 했다**

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 `split`: 메뉴를 닫으려 보내는 키가 메인 패널의 새 세션에 닿는지 잰 뒤 고친다(고침, 원인 미상). `open-session-inherited-title-row-not-found`와 같은 열기에서 났다
**승인:** 자체 승인 2026-12-22, 2회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md·2026-12-22-1840-answer-eval-design.md. ADR 불필요

새 세션의 기록은 `[Request interrupted by user for tool use]`로 끝났다. 끊긴 시각이 `split`이 도는 사이라는 것은 출력의 `idle=23s`에서 센 어림이다. 사람이 끊은 것과는 가르지 못했고 재지 않았다.

2회차(브랜치 `docs/answer-eval-design`의 인계)에서는 넘긴 세션이 `Split-Session`에서 시도가 실패할 때마다 앞에 있는 창으로 `{ESC}{ESC}`를 보내는 줄을 읽었고, 지시문을 보낸 시각과 새 세션이 끊긴 시각이 첫 시도가 실패하는 때와 맞는다고 일지에 적었다. 그 키가 끊었다는 것은 그 세션의 판단이고 재현해 보지 않았다. 고칠 때는 행을 찾지 못한 실패 갈래에서 키를 보내지 않는 길과, 보내기 전에 앞에 있는 것이 이 함수가 연 메뉴인지 보는 길을 함께 본다.
