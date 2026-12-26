# open-session-inherited-title-row-not-found: **인계 열기의 `split`과 `focus`가 사이드바의 행을 찾지 못해 실패했다**(그때 제목이 `… (인계함)`인 세션이 둘이었다)

**상태:** 닫힘 (`.scratch/harness/issues/open-session-finds-renamed-sidebar-rows.md`, 2026-12-24, `tools/open_session.ps1`의 `split`과 `focus`가 `<제목> 추가 옵션` 버튼에서 두 단까지 올라가며 그 제목의 링크를 찾아 세션의 행으로 삼고, 제목이 같은 행이 여럿이면 도는 세션 하나를 고르며, 메뉴를 키 없이 펼치기 패턴으로 연다)
**어디로:** `tools/open_session.ps1`의 `split`과 `focus`: 지금 앱의 사이드바에 맞는 이름과 종류로 옵션 버튼과 행을 찾게 한다(고침. 까닭은 본문 끝에 있다). `open-session-split-interrupts-new-session`은 같은 열기에서 본 다른 증상이다
**승인:** 자체 승인 2026-12-22, 만료된 open-session-focus-sidebar-row-not-found의 4회차(그 항목이 3회차였다), 6회차, 일지 2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md·2026-12-22-1840-answer-eval-design.md·2026-12-23-1347-public-demo-waits-for-rag-engine-0-1.md. ADR 불필요

`split`은 "분할 메뉴가 세 번 닫혔고 행도 못 찾았다"로, `focus`는 "90초 안에 행을 찾지 못했다"로 끝났다. 다음 인계는 같은 제목이 셋이라 두 동작을 돌리지 않았다.

6회차에서도 `split`은 넘긴 세션의 행(`… (인계함)`)을, `focus`는 새 세션의 행을 찾지 못했다. 새 세션의 제목은 `list_sessions`에 맞게 나왔다. 까닭은 보지 않았다.

2026-12-24에 앱 19.39161.7.0의 접근성 트리를 읽기만 해서 까닭을 봤다(브랜치 `chore/split-esc-only-when-menu-opened`, 스크래치 스크립트로 손으로 봤다, 일지 2026-12-24-0729-split-esc-only-when-menu-opened.md). 사이드바의 모양이 스크립트가 찾는 것과 다르다.

- 옵션 버튼의 이름은 `<제목> 추가 옵션`이다. 스크립트는 `<제목>에 대한 더 많은 옵션`을 찾는다. 그때 보이던 옵션 버튼이 모두 새 이름이었다.
- 세션 행은 버튼이 아니라 링크(`Hyperlink`)이고, 이름은 `<제목> <상태>`다(예: `docs/answer-eval-spec 읽지 않은 응답 병합됨`). 스크립트는 이름이 ` <제목>`으로 끝나는 버튼을 찾는다. 행은 둘을 봤고, 둘 다 `Invoke`를 지원한다고 나왔다.

그래서 이 판에서는 제목이 같은 세션이 몇이든 `split`과 `focus`가 행을 찾지 못한다. 앞선 여섯 번이 모두 이 까닭이었는지는 그때의 앱 판을 확인하지 않아 모른다. 고칠 때 볼 것: 메뉴 안의 이름(`다음에서 열기`, `분할 보기`)은 메뉴를 열어 보지 않아 지금 이름을 모른다. 행의 이름이 제목으로 시작하므로, 제목이 다른 제목의 앞부분인 세션(`docs/portal-login`과 `docs/portal-login-tickets`)을 가르려면 제목 뒤의 공백까지 보아야 하고, 같은 제목에 `(인계함)`이 붙은 세션도 갈라야 한다. 행을 찾게 되면 메뉴를 열기 전, 열린 동안, 접은 뒤의 옵션 버튼 상태(`ExpandCollapse`)도 견준다. 열린 동안 `Collapsed`로 읽히면 `Close-RowMenu`가 열린 메뉴를 닫힌 것으로 치고 그 위에서 다시 누른다(PR 765의 CodeRabbit이 확인하라고 한 것이다).
