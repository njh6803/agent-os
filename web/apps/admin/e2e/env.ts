// 준비(stack.ts)가 테스트에 넘기는 것. 준비는 러너 프로세스에서 돌고, 테스트는 그 뒤에 띄워진 워커에서 돈다.
// 워커는 러너의 환경을 물려받으므로 준비가 환경변수에 적은 값을 테스트가 읽는다.

export const ADMIN_URL_ENV = "AGENT_OS_E2E_ADMIN_URL";
export const ACCOUNT_NAME_ENV = "AGENT_OS_E2E_ACCOUNT_NAME";
export const ACCOUNT_PASSWORD_ENV = "AGENT_OS_E2E_ACCOUNT_PASSWORD";
export const PLUGINS_ROOT_ENV = "AGENT_OS_E2E_PLUGINS_ROOT";
export const WORKER_CONTROL_URL_ENV = "AGENT_OS_E2E_WORKER_CONTROL_URL";

/**
 * 준비가 띄운 관리 화면의 주소, 준비가 만든 시스템 관리자 계정의 이름과 비밀번호, 그 serve 의 플러그인 루트. 비밀번호는
 * 테스트만 아는 값이다. 켜고 끄기 흐름이 루트의 운영자 파일을 읽는다. 실행을 시작하는 준비의 요청(`channel.ts`)은 그 계정으로
 * 로그인해 받은 쿠키를 싣는다. 관리 화면은 로그인으로 들어가므로 화면에 넣는 토큰은 없다.
 */
export function stack(): {
  readonly adminUrl: string;
  readonly accountName: string;
  readonly accountPassword: string;
  readonly pluginsRoot: string;
} {
  const adminUrl = process.env[ADMIN_URL_ENV];
  const accountName = process.env[ACCOUNT_NAME_ENV];
  const accountPassword = process.env[ACCOUNT_PASSWORD_ENV];
  const pluginsRoot = process.env[PLUGINS_ROOT_ENV];
  if (
    adminUrl === undefined ||
    accountName === undefined ||
    accountPassword === undefined ||
    pluginsRoot === undefined
  ) {
    throw new Error("e2e 의 준비(globalSetup)가 돌지 않았다. playwright.config.ts 로 띄운다");
  }
  return { adminUrl, accountName, accountPassword, pluginsRoot };
}

/** 준비가 연 worker 제어의 주소(`stack.ts`). */
export function workerControlUrl(): string {
  const url = process.env[WORKER_CONTROL_URL_ENV];
  if (url === undefined) {
    throw new Error("e2e 의 준비(globalSetup)가 돌지 않았다. playwright.config.ts 로 띄운다");
  }
  return url;
}
