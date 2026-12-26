# open-session-env-button-not-found: 인계 열기(`tools/open_session.ps1 -Action send`)가 입력창 묶음에서 폴더 경로도 '환경:' 버튼도 찾지 못해 보내기 전에 멈췄다

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 폴더 읽기(open-session-folder-path-not-read가 고친 환경 메뉴의 길): 입력창 묶음에 '환경:' 버튼이 없는 까닭을 앱의 접근성 트리에서 가른다(화면의 모양이 또 바뀌었는지, 다 그려지기 전에 읽었는지). 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-24, open-session-folder-path-not-read의 7회차(고침), 일지 2026-12-24-1511-evaluation-set-routes.md. ADR 불필요

2026-12-24T08:31Z의 열기가 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다"로 멈췄고, 덧붙은 까닭이 "입력창 묶음에서 '환경:' 버튼을 찾지 못했다"였다. 그때의 앱 판과 화면 모양은 재지 않았다. 환경 메뉴에서 저장소 항목을 못 찾는 open-session-env-menu-item-not-found와는 멈춘 자리가 다르다.
