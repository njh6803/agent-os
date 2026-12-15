/**
 * 위젯 관리 화면 앱의 e2e 준비(globalSetup, portal-admin 티켓 03). 실제 `serve`(운영자 계정 하나), 실제 위젯 관리 서버와 그
 * 데이터베이스(사이트 하나의 위젯 설정 한 줄), 시작 래퍼로 띄운 실제 위젯 관리 화면 앱을 띄운다. 프로세스와 서버를 띄우고 거두는
 * 몸통은 패키지 `@agent-os/e2e-stack` 이 내고 여기에는 이 앱만의 몫(빌드와 시작, 시험에 넘길 값)이 남는다. 선례는 위젯 테스트
 * 페이지 e2e 의 준비(`apps/portal/e2e/stack.ts`)다.
 *
 * - 위젯 관리 서버는 운영자의 로그인을 `serve` 에 물어 확인한다(`startWidgetAdmin`). 그래서 `serve` 가 먼저 서야 하고, 거기에
 *   운영자 계정이 있어야 한다(`createOperatorAccount`). 로그인은 시험이 한다(`loginOperator`).
 * - 앱은 위젯 관리 서버의 주소를 **빌드 뒤에** 받는다. 빌드에는 그 환경 변수를 주지 않는다. 빌드가 주소를 굳히면 이 준비가
 *   주소를 모르는 채 빌드했으므로 중계가 닿지 못하고 시험이 빨개진다. 주소는 `start` 가 뜰 때 받는다(티켓 03, 시작 값은 이미지에
 *   굳히지 않는다).
 * - 앱은 위젯 관리 서버와 같은 이름(`127.0.0.1`)의 다른 포트에 선다. 로그인 쿠키(`__Host-`)는 호스트 이름에만 실리고 포트를 가리지
 *   않기 때문이다.
 * - 거두는 것은 `kill()` 이다. 앱의 시작 래퍼는 next CLI 를 같은 프로세스에서 부르고 `next start` 는 서버를 자식으로 띄우지
 *   않는다.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  accepts,
  AGENTS,
  createOperatorAccount,
  createStack,
  freePort,
  insertSite,
  interpreter,
  MCP_FIXTURE_SERVER,
  prepareDatabase,
  publish,
  siteFileToml,
  siteKey,
  startServe,
  startWidgetAdmin,
  until,
  writeFixturePlugins,
  type Stack,
} from "@agent-os/e2e-stack";
import {
  ACCOUNT_NAME_ENV,
  ACCOUNT_PASSWORD_ENV,
  APP_URL_ENV,
  SERVE_URL_ENV,
  SITE_ENV,
  WIDGET_ADMIN_URL_ENV,
} from "./env.ts";

const APP = dirname(import.meta.dirname);
const LOGS = join(APP, "test-results");
const QUIET = { NEXT_TELEMETRY_DISABLED: "1" };
// 앱이 위젯 관리 서버의 주소를 읽는 환경 변수(`tools/loopback.ts` 의 `UPSTREAM_ENV` 와 같은 이름. 앱의 시작 래퍼를 이 프로세스가
// import 하지 않고 프로세스로만 부른다).
const UPSTREAM_ENV = "WIDGET_ADMIN_UI_SERVER_URL";
// 이 준비가 만드는 운영자 계정의 이름(소문자 3~32자).
const ACCOUNT_NAME = "e2e-operator";
// 위젯 관리 서버의 데이터베이스에 위젯 설정을 넣어 두는 사이트의 이름.
const SITE = "e2e-site";

export default async function globalSetup(): Promise<() => Promise<void>> {
  const stack = createStack({ prefix: "agent-os-widget-admin-ui-e2e-", logs: LOGS });
  try {
    const python = interpreter();
    const plugins = join(stack.work, "plugins");
    const gates = join(stack.work, "gates");
    mkdirSync(gates);
    writeFixturePlugins(plugins, python, MCP_FIXTURE_SERVER, gates);
    // `serve` 는 사이트 파일이 있어야 뜬다. 이 e2e 는 사이트의 토큰을 쓰지 않아 허용 출처는 쓰이지 않는 자리다.
    const siteFile = join(stack.work, "sites.toml");
    writeFileSync(
      siteFile,
      siteFileToml("http://site.e2e.example", siteKey().publicPem, [...AGENTS]),
    );

    // `serve` 는 표의 판이 맞는 데이터베이스가 있어야 뜬다. 이 준비만의 데이터베이스를 만들어 표를 올리고 계정을 만든다.
    const databaseUrl = prepareDatabase(stack, python);
    const accountPassword = createOperatorAccount(python, databaseUrl, ACCOUNT_NAME);
    const serveUrl = await startServe(stack, {
      plugins,
      traces: join(stack.work, "traces"),
      siteFile,
      python,
      databaseUrl,
    });

    const widgetAdmin = await startWidgetAdmin(stack, python, serveUrl);
    insertSite(python, widgetAdmin.databaseUrl, SITE, {
      agent: "echo",
      heading: "e2e 사이트",
      theme: "jacho",
      notice_full: "e2e 의 고지 글입니다.",
    });

    await buildApp(stack);
    const port = await freePort();
    const app = stack.launch(
      "widget-admin-ui",
      process.execPath,
      [join(APP, "tools", "start.ts"), "start", "--port", String(port)],
      APP,
      appEnv({ [UPSTREAM_ENV]: widgetAdmin.url }),
    );
    await until(app, "위젯 관리 화면이 서지 않았다", async () =>
      (await accepts(port)) ? port : null,
    );

    publish(APP_URL_ENV, `http://127.0.0.1:${String(port)}`);
    publish(WIDGET_ADMIN_URL_ENV, widgetAdmin.url);
    publish(SERVE_URL_ENV, serveUrl);
    publish(ACCOUNT_NAME_ENV, ACCOUNT_NAME);
    publish(ACCOUNT_PASSWORD_ENV, accountPassword);
    publish(SITE_ENV, SITE);
    return () => stack.teardown();
  } catch (error: unknown) {
    await stack.teardown();
    throw error;
  }
}

/**
 * 앱의 환경. 이 셸의 환경에서 위젯 관리 서버의 주소를 벗기고(부모의 환경에 있어도 빌드가 읽지 않는다는 것을 보이려는 것이다)
 * `extra` 를 얹는다.
 */
function appEnv(extra: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...QUIET };
  Reflect.deleteProperty(env, UPSTREAM_ENV);
  return { ...env, ...extra };
}

/** 앱을 시작 래퍼로 빌드한다. 위젯 관리 서버의 주소를 주지 않는다. 빌드는 앱의 `.next/` 를 다시 쓴다. */
async function buildApp(stack: Stack): Promise<void> {
  const built = stack.launch(
    "build",
    process.execPath,
    [join(APP, "tools", "start.ts"), "build"],
    APP,
    appEnv(),
  );
  const code = await new Promise<number | null>((resolve) => {
    built.child.once("exit", resolve);
  });
  if (code !== 0) {
    throw new Error(`위젯 관리 화면을 빌드하지 못했다(종료 ${String(code)}):\n${built.output()}`);
  }
}
