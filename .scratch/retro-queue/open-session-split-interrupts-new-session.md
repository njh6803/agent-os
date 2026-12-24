# open-session-split-interrupts-new-session: **`tools/open_session.ps1`의 `split`이 도는 동안 방금 연 새 세션의 첫 턴이 끊겨, 사람이 그 세션에 직접 이어 달라고 말해야 했다**

**상태:** 닫힘 (.scratch/harness/issues/split-esc-only-when-menu-opened.md, 2026-12-24, `split`이 실패한 뒤 메뉴를 접는 데 Esc를 쓰지 않게 했다. 옵션 버튼이 펼쳐져 있을 때만 접기 패턴으로 접고, 닫힌 것을 확인하지 못하면 다시 누르지 않는다. 그 키가 새 세션을 끊었다는 것은 끝내 재현하지 않았다)
**어디로:** `tools/open_session.ps1`의 `split`: 행의 옵션 버튼을 찾지 못해 메뉴를 연 적이 없는 실패에서는 키를 보내지 않게 하고, 그 갈래를 시험으로 고정한다(고침. 원인은 3회차에서 코드와 시각으로 맞춰 봤고 재현은 하지 않았다). `open-session-inherited-title-row-not-found`와 같은 열기에서 났다
**승인:** 자체 승인 2026-12-22, 3회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md·2026-12-22-1840-answer-eval-design.md·2026-12-23-1347-public-demo-waits-for-rag-engine-0-1.md. ADR 불필요

새 세션의 기록은 `[Request interrupted by user for tool use]`로 끝났다. 끊긴 시각이 `split`이 도는 사이라는 것은 출력의 `idle=23s`에서 센 어림이다. 사람이 끊은 것과는 가르지 못했고 재지 않았다.

2회차(브랜치 `docs/answer-eval-design`의 인계)에서는 넘긴 세션이 `Split-Session`에서 시도가 실패할 때마다 앞에 있는 창으로 `{ESC}{ESC}`를 보내는 줄을 읽었고, 지시문을 보낸 시각과 새 세션이 끊긴 시각이 첫 시도가 실패하는 때와 맞는다고 일지에 적었다. 그 키가 끊었다는 것은 그 세션의 판단이고 재현해 보지 않았다. 고칠 때는 행을 찾지 못한 실패 갈래에서 키를 보내지 않는 길과, 보내기 전에 앞에 있는 것이 이 함수가 연 메뉴인지 보는 길을 함께 본다.

3회차(브랜치 `docs/public-demo-waits-for-rag-engine-0-1`의 둘째 인계)에서는 새 세션이 열린 지 38초 만에 끊겼다. `split`이 불린 시각, 행을 30초 안에 찾지 못하는 첫 실패, 새 세션의 중단 기록과 그다음 활동의 간격이 `Split-Session`의 되풀이와 맞는다(일지 끝의 "원인으로 보는 것"). 끊긴 세션에 앞 세션이 SendMessage로 말을 걸자 새 대화 기록으로 시작해, 첫 메시지의 지시문이 받는 쪽에 보이지 않았다. 받는 쪽은 일지에 옮겨 둔 지시문으로 이었다.
