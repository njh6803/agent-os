// 위젯 관리 화면 앱의 e2e(portal-admin 명세 "Testing Decisions", 티켓 03, 17). 실제 serve, 실제 위젯 관리 서버, 시작 래퍼로 띄운 실제
// 앱과 그 중계를 지나고, 끝까지 가는 시험(walkthrough)은 관리 화면 앱과 위젯 앱과 위젯 테스트 페이지도 세운다. 준비는 e2e/stack.ts 다.
// CI 의 e2e-widget-admin 잡이 돌고 pre-commit 에는 없다. 로컬에서는 이 앱, 중계, 시작 래퍼, `@agent-os/widget-admin-client`,
// `@agent-os/e2e-stack`, 위젯 관리 서버의 운영자용 경로, 위젯 테스트 페이지의 사이트 받기와 열림 판정을 건드렸을 때 친다. 명령은
// CLAUDE.md 의 검증 명령 절에 있다.
//
// 브라우저가 없으면 건너뛰지 않고 실패한다. Playwright 가 브라우저를 찾지 못하면 테스트가 에러로 끝난다.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Vitest 의 기본 이름(*.test.*, *.spec.*)과 겹치지 않게 한다.
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/stack.ts",
  // 준비가 띄운 serve 하나와 위젯 관리 서버 하나와 앱 하나를 사례들이 함께 쓴다. 로그인 쿠키의 갱신이 서버의 상태를 바꾸므로
  // 차례로 돈다.
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
