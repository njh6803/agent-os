# open-session-split-escape-interrupts-new-session: 인계로 새 세션을 연 뒤 `tools/open_session.ps1 -Action split`이 사이드바의 행을 찾지 못해 실패하면서 앞에 있는 창으로 `{ESC}{ESC}`를 보내, 첫 턴을 돌던 새 세션이 끊겼다

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 `Split-Session`(고침): 행을 찾지 못한 실패 갈래에서는 키를 보내지 않거나, 보내기 전에 앞에 있는 것이 이 함수가 연 메뉴인지 본다. 같은 제목의 세션이 사이드바에 둘일 때 행을 찾지 못한 까닭도 함께 본다
**승인:** 자체 승인 2026-12-22, 1회차(고침. 행을 찾지 못한 것은 닫힌 open-session-focus-sidebar-row-not-found의 4회차다), 일지 2026-12-22-1840-answer-eval-design.md. ADR 불필요

끊은 것이 `split`의 키라는 것은 넘긴 세션의 판단이고 재현해 보지 않았다. 그 세션은 `Split-Session`이 시도가 실패할 때마다 앞에 있는 창으로 그 키를 보내는 줄을 읽었고, 지시문을 보낸 시각과 새 세션이 끊긴 시각이 첫 시도가 실패하는 때와 맞는다고 일지에 적었다. 끊긴 세션은 80.6초를 쓰고 멈췄고 고친 파일은 없었다. 그 뒤 같은 세션이 다시 돌아 일을 이었는데, 다시 돌린 길은 일지에 없다. 이어 친 `-Action focus`도 90초 안에 행을 찾지 못했다.
