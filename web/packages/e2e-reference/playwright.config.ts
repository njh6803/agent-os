// 통합 배포 e2e(deploy-package 명세 Testing Decisions "통합 배포 시험", 티켓 13, 14). 묶음을 짓고 풀어 관리 명령으로 띄운 두 묶음을
// 실제 브라우저로 지난다. 준비는 e2e/stack.ts 다. CI 의 e2e-reference 잡이 base 가 main 인 PR 과 main 푸시에서 돌고
// pre-commit 에는 없다. 로컬 명령과 필요한 것은 CLAUDE.md 의 검증 명령 절에 있다.
//
// 브라우저가 없으면 건너뛰지 않고 실패한다. 인증서는 준비가 지은 자체 서명이라 시험 클라이언트가 인증서 오류를 무시한다.

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // 시험 파일의 이름은 Vitest 의 기본 이름(*.test.*)과 겹치지 않게 한다.
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/stack.ts",
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  timeout: 90_000,
  use: {
    ...devices["Desktop Chrome"],
    ignoreHTTPSErrors: true,
    // 추적 파일은 요청 머리와 본문을 남긴다. 로그인 요청의 비밀번호와 쿠키가 저장물에 실리지 않게 끈다(원칙 V).
    trace: "off",
  },
});
