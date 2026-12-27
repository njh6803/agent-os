// 준비(stack.ts)가 시험에 넘기는 것. 준비는 러너 프로세스에서 돌고 시험은 그 뒤에 띄워진 워커에서 돈다. 워커는 러너의 환경을
// 물려받으므로 준비가 환경 변수에 적은 값을 시험이 읽는다(`@agent-os/e2e-stack` 의 `publish`·`received`).

import { received } from "@agent-os/e2e-stack";

export const APP_URL_ENV = "AGENT_OS_E2E_WIDGET_ADMIN_UI_URL";
export const WIDGET_ADMIN_URL_ENV = "AGENT_OS_E2E_WIDGET_ADMIN_URL";
export const SERVE_URL_ENV = "AGENT_OS_E2E_SERVE_URL";
export const ACCOUNT_NAME_ENV = "AGENT_OS_E2E_ACCOUNT_NAME";
export const ACCOUNT_PASSWORD_ENV = "AGENT_OS_E2E_ACCOUNT_PASSWORD";
export const SITE_ENV = "AGENT_OS_E2E_SITE";
export const ADMIN_URL_ENV = "AGENT_OS_E2E_ADMIN_URL";
export const PORTAL_ORIGIN_ENV = "AGENT_OS_E2E_PORTAL_ORIGIN";
export const PYTHON_ENV = "AGENT_OS_E2E_PYTHON";
export const WIDGET_ADMIN_DATABASE_ENV = "AGENT_OS_E2E_WIDGET_ADMIN_DATABASE_URL";

/**
 * 로그인 서버 시험(`login-server.e2e.ts`)만 쓰는 사이트의 발급자. 사이트 파일은 발급자마다 사이트가 하나라, 끝까지 가는 시험이 쓰는
 * `ISSUER` 를 함께 쓰면 그 시험의 사이트 등록이 막힌다. 준비(`stack.ts`)가 이 발급자를 사이트 파일에 더한다.
 */
export const LOGIN_SITE_ISSUER = "https://login-site.e2e.example";

/**
 * 준비가 띄운 것과 만든 것. `appUrl` 은 위젯 관리 화면 앱, `widgetAdminUrl` 은 그 중계가 닿는 위젯 관리 서버(시험이 중계
 * 밖의 길과 견주려고 직접 부른다), `serveUrl` 은 로그인을 확인하는 Agent OS 서버다. 계정의 비밀번호는 시험만 아는 값이다.
 * `site` 는 위젯 관리 서버의 데이터베이스에 위젯 설정을 넣어 둔 사이트의 이름이다.
 *
 * 끝까지 가는 시험(`walkthrough.e2e.ts`)이 쓰는 것 넷이 더 있고, 로그인 서버 시험(`login-server.e2e.ts`)은 그 가운데
 * `adminUrl` 을 뺀 셋을 쓴다. `adminUrl` 은 관리 화면 앱의 주소이고, `portalOrigin` 은 방문자용 주소(위젯 테스트 페이지와
 * 위젯이 한 출처 아래 선다)다. 둘과 `appUrl` 이 같은 이름(`127.0.0.1`)의 다른 포트라 로그인 쿠키가 셋에 같이 실린다.
 * `python` 과 `widgetAdminDatabaseUrl` 은 위젯 쪽 데이터베이스의 표와 바꾼 기록을 읽는 데 쓴다.
 */
export function stack(): {
  readonly appUrl: string;
  readonly widgetAdminUrl: string;
  readonly serveUrl: string;
  readonly accountName: string;
  readonly accountPassword: string;
  readonly site: string;
  readonly adminUrl: string;
  readonly portalOrigin: string;
  readonly python: string;
  readonly widgetAdminDatabaseUrl: string;
} {
  return {
    appUrl: received(APP_URL_ENV),
    widgetAdminUrl: received(WIDGET_ADMIN_URL_ENV),
    serveUrl: received(SERVE_URL_ENV),
    accountName: received(ACCOUNT_NAME_ENV),
    accountPassword: received(ACCOUNT_PASSWORD_ENV),
    site: received(SITE_ENV),
    adminUrl: received(ADMIN_URL_ENV),
    portalOrigin: received(PORTAL_ORIGIN_ENV),
    python: received(PYTHON_ENV),
    widgetAdminDatabaseUrl: received(WIDGET_ADMIN_DATABASE_ENV),
  };
}
