# open-session-env-button-not-found: 인계 열기(`tools/open_session.ps1 -Action send`)가 입력창 묶음에서 폴더 경로도 '환경:' 버튼도 찾지 못해 보내기 전에 멈췄다

**상태:** 닫힘 (.scratch/harness/issues/open-session-env-menu-and-button.md, 2027-01-01, 폴더 버튼의 이름이 `폴더: <이름>`이면 `환경:`만 찾던 코드가 못 찾았고, 위로 올라가며 다른 패널의 버튼까지 잡았다. 이제 새 세션 입력창 묶음 안에서 두 이름을 다 찾는다)
**어디로:** `tools/open_session.ps1`의 폴더 읽기(open-session-folder-path-not-read가 고친 환경 메뉴의 길): 입력창 묶음에 '환경:' 버튼이 없는 까닭을 앱의 접근성 트리에서 가른다(화면의 모양이 또 바뀌었는지, 다 그려지기 전에 읽었는지). 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-24, open-session-folder-path-not-read의 7회차(고침), 일지 2026-12-24-1511-evaluation-set-routes.md. 자체 승인 2026-12-27, 8회차, 일지 2026-12-27-1645-evaluation-source-hits.md. 자체 승인 2026-12-29, 9회차, 일지 2026-12-28-1213-delete-evaluation.md. ADR 불필요 자체 승인 2026-12-29, 10회차, 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. 자체 승인 2026-12-30, 11회차, 일지 2026-12-29-1925-quote-names-probe-round.md. 자체 승인 2026-12-31, 12회차, 일지 2026-12-31-1058-test-page-keeps-the-conversation-after-login.md. 자체 승인 2027-01-01, 13회차, 일지 2026-12-31-1104-gemma4-new-file-on-24gb-gpu.md. 자체 승인 2027-01-01, 14회차, 일지 2026-12-31-1127-gemma4-review-and-gpu-rounds.md. 자체 승인 2027-01-01, 15회차, 일지 2026-12-31-2019-backup-and-diagnostics.md(그 일지는 13회차로 셌으나 13·14회차가 먼저 이 브랜치에 적혔다).

2026-12-24T08:31Z의 열기가 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다"로 멈췄고, 덧붙은 까닭이 "입력창 묶음에서 '환경:' 버튼을 찾지 못했다"였다. 그때의 앱 판과 화면 모양은 재지 않았다. 환경 메뉴에서 저장소 항목을 못 찾는 open-session-env-menu-item-not-found와는 멈춘 자리가 다르다.

8회차(2026-12-27)는 모양이 조금 다르다. 오류가 "지시문 입력창 가까이에 '환경:' 버튼이 4개다. 어느 것이 새 세션의 것인지 가를 수 없다"였고 보내지 않았다. 버튼이 없던 앞 회차와 달리 여럿이라 고르는 조건을 가르는 것이 고칠 자리다. 그때의 앱 판과 화면 모양은 재지 않았다.
