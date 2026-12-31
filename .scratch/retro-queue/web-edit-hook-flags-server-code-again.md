# web-edit-hook-flags-server-code-again: 만료한 `web-edit-hook-skips-server-code` 와 같은 일이 다시 났다. 화면 모양을 바꾸지 않는 위젯 테스트 페이지의 서버·시험 편집에 웹 편집 훅이 디자인 시스템 확인을 권했다

**상태:** 열림
**어디로:** `tools/hook_web_edit_check.py`(화면 코드 경로 판정을 좁힌다), `tools/hook_payloads.toml`(발동하지 말아야 할 실제 입력을 더한다), `tests/tools/`(그 훅의 시험)
**승인:** 자체 승인 2026-12-30, web-edit-hook-skips-server-code의 4회차, 일지 2026-12-30-0838-expired-login-continues-without-login.md, 6회차, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. ADR 불필요 7회차 2026-12-30, 일지 2026-12-30-2338-live-model-check-and-deploy-guide.md. 8회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md(시험 파일 `EvalsPage.test.tsx` 편집에 알렸다). 9회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md(봇 회차. 모양을 바꾸지 않는 훅 분리와 확인 창의 오류 처리 편집에 알렸고, 확인이 아티팩트를 세 번 읽었다).

훅을 좁히는 것 자체는 앞 항목에서 사용자가 승인했다(사용자 승인 2026-11-10). 알림을 처음 낸 편집이 서버 파일인지 페이지 스크립트(`browser/portal.ts`)인지는 확인하지 않았다. 일지의 "회고 때 셀 것"을 근거로 센다.

같은 날 나란히 돈 세션이 따로 적은 `web-edit-hook-flags-server-comment`(사용자 승인 2026-12-30)를 5회차로 합쳤다. 6회차는 티켓 07과의 충돌을 풀며 `e2e` 파일과 시험용 가짜 로그인 서버를 고칠 때 난 알림이다.
