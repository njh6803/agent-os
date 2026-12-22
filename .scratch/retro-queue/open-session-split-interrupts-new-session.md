# open-session-split-interrupts-new-session: **`tools/open_session.ps1`의 `split`이 도는 동안 방금 연 새 세션의 첫 턴이 끊겨, 사람이 그 세션에 직접 이어 달라고 말해야 했다**

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 `split`: 메뉴를 닫으려 보내는 키가 메인 패널의 새 세션에 닿는지 잰 뒤 고친다(고침, 원인 미상). `open-session-inherited-title-row-not-found`와 같은 열기에서 났다
**승인:** 자체 승인 2026-12-22, 1회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md. ADR 불필요

새 세션의 기록은 `[Request interrupted by user for tool use]`로 끝났다. 끊긴 시각이 `split`이 도는 사이라는 것은 출력의 `idle=23s`에서 센 어림이다. 사람이 끊은 것과는 가르지 못했고 재지 않았다.
