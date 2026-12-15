// 준비(stack.ts)가 시험에 넘기는 것. 준비는 러너 프로세스에서 돌고 시험은 그 뒤에 띄워진 워커에서 돈다. 워커는 러너의 환경을
// 물려받으므로 준비가 환경 변수에 적은 값을 시험이 읽는다(`@agent-os/e2e-stack` 의 `publish`·`received`).

import { received } from "@agent-os/e2e-stack";

export const APP_URL_ENV = "AGENT_OS_E2E_WIDGET_ADMIN_UI_URL";
export const WIDGET_ADMIN_URL_ENV = "AGENT_OS_E2E_WIDGET_ADMIN_URL";
export const SERVE_URL_ENV = "AGENT_OS_E2E_SERVE_URL";
export const ACCOUNT_NAME_ENV = "AGENT_OS_E2E_ACCOUNT_NAME";
export const ACCOUNT_PASSWORD_ENV = "AGENT_OS_E2E_ACCOUNT_PASSWORD";
export const SITE_ENV = "AGENT_OS_E2E_SITE";

/**
 * 준비가 띄운 것과 만든 것. `appUrl` 은 위젯 관리 화면 앱, `widgetAdminUrl` 은 그 중계가 닿는 위젯 관리 서버(시험이 중계
 * 밖의 길과 견주려고 직접 부른다), `serveUrl` 은 로그인을 확인하는 Agent OS 서버다. 계정의 비밀번호는 시험만 아는 값이다.
 * `site` 는 위젯 관리 서버의 데이터베이스에 위젯 설정을 넣어 둔 사이트의 이름이다.
 */
export function stack(): {
  readonly appUrl: string;
  readonly widgetAdminUrl: string;
  readonly serveUrl: string;
  readonly accountName: string;
  readonly accountPassword: string;
  readonly site: string;
} {
  return {
    appUrl: received(APP_URL_ENV),
    widgetAdminUrl: received(WIDGET_ADMIN_URL_ENV),
    serveUrl: received(SERVE_URL_ENV),
    accountName: received(ACCOUNT_NAME_ENV),
    accountPassword: received(ACCOUNT_PASSWORD_ENV),
    site: received(SITE_ENV),
  };
}
