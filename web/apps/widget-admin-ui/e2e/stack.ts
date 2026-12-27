/**
 * 위젯 관리 화면 앱의 e2e 준비(globalSetup, portal-admin 티켓 03과 17). 실제 `serve`(운영자 계정 하나), 실제 위젯 관리 서버와 그
 * 데이터베이스(사이트 하나의 위젯 설정 한 줄), 시작 래퍼로 띄운 실제 위젯 관리 화면 앱, 그리고 끝까지 가는 시험(티켓 17)이 지나는
 * 나머지(관리 화면 앱, 위젯 Next, 위젯 테스트 페이지, 방문자용 주소를 한 출처로 모으는 중계)를 띄운다. 프로세스와 서버를 띄우고
 * 거두는 몸통은 패키지 `@agent-os/e2e-stack` 이 내고 여기에는 이 앱만의 몫(빌드와 시작, 시험에 넘길 값)이 남는다. 선례는 위젯 테스트
 * 페이지 e2e 의 준비(`apps/portal/e2e/stack.ts`)다.
 *
 * - 위젯 관리 서버는 운영자의 로그인을 `serve` 에 물어 확인한다(`startWidgetAdmin`). 그래서 `serve` 가 먼저 서야 하고, 거기에
 *   운영자 계정이 있어야 한다(`createOperatorAccount`). 로그인은 시험이 한다(`loginOperator` 나 관리 화면의 로그인 화면).
 * - 앱은 위젯 관리 서버의 주소를 **빌드 뒤에** 받는다. 빌드에는 그 환경 변수를 주지 않는다. 빌드가 주소를 굳히면 이 준비가
 *   주소를 모르는 채 빌드했으므로 중계가 닿지 못하고 시험이 빨개진다. 주소는 `start` 가 뜰 때 받는다(티켓 03, 시작 값은 이미지에
 *   굳히지 않는다). 관리 화면의 주소와 위젯 테스트 페이지의 주소도 시작 값으로 준다(`WIDGET_ADMIN_UI_ADMIN_URL`,
 *   `WIDGET_ADMIN_UI_PORTAL_URL`). 주지 않으면 앱은 8443 과 기본 포트로 지어 이 준비의 포트와 맞지 않는다.
 * - 앱 셋(관리 화면, 위젯 관리 화면, 방문자용 주소)은 모두 위젯 관리 서버와 같은 이름(`127.0.0.1`)의 다른 포트에 선다. 로그인
 *   쿠키(`__Host-`)는 호스트 이름에만 실리고 포트를 가리지 않기 때문이다. 방문자용 주소는 중계의 포트다.
 * - 위젯 관리 서버는 위젯 테스트 페이지 서버에, 위젯 테스트 페이지는 위젯 관리 서버에 서로 묻는다. 둘 다 요청 때 묻고 뜰 때는
 *   상대가 없어도 되므로, 위젯 테스트 페이지의 포트를 먼저 골라 위젯 관리 서버에 알려 주고 띄운다.
 * - 위젯 Next 는 미끼 사이트 파일로 빌드하고 진짜 사이트 파일로 띄운다. 빌드는 사이트 파일을 읽지 않고 허용 출처는 띄울 때 받는다
 *   (위젯 테스트 페이지 e2e 의 준비와 같다). 사이트 파일에는 발급자 둘이 든다. 끝까지 가는 시험이 첫 발급자(`ISSUER`)로 첫
 *   사이트를 등록하고, 파일에 없는 발급자로 둘째 사이트를 등록해 열리지 않음을 본다. 로그인 서버 시험은 둘째 발급자
 *   (`LOGIN_SITE_ISSUER`)로 사이트를 등록해, 사이트가 로그인 서버를 고르면 테스트 페이지가 여는 것까지 본다.
 * - 거두는 것은 `kill()` 이다. 앱의 시작 래퍼는 next CLI 를 같은 프로세스에서 부르고 `next start` 는 서버를 자식으로 띄우지
 *   않는다. 중계는 이 프로세스 안의 서버라 닫는다.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  accepts,
  AGENTS,
  createOperatorAccount,
  createStack,
  freePort,
  insertSite,
  interpreter,
  KEY_ID,
  MCP_FIXTURE_SERVER,
  prepareDatabase,
  publish,
  siteFileToml,
  siteKey,
  startRelay,
  startServe,
  startWidgetAdmin,
  until,
  writeFixturePlugins,
  type Launched,
  type SiteKey,
  type Stack,
} from "@agent-os/e2e-stack";
import {
  ACCOUNT_NAME_ENV,
  ACCOUNT_PASSWORD_ENV,
  ADMIN_URL_ENV,
  APP_URL_ENV,
  LOGIN_SITE_ISSUER,
  PORTAL_ORIGIN_ENV,
  PYTHON_ENV,
  SERVE_URL_ENV,
  SITE_ENV,
  WIDGET_ADMIN_DATABASE_ENV,
  WIDGET_ADMIN_URL_ENV,
} from "./env.ts";

const APP = dirname(import.meta.dirname);
const APPS = dirname(APP);
const ADMIN = join(APPS, "admin");
const WIDGET = join(APPS, "widget");
const PORTAL = join(APPS, "portal");
const LOGS = join(APP, "test-results");
const QUIET = { NEXT_TELEMETRY_DISABLED: "1" };
// 앱이 위젯 관리 서버의 주소를 읽는 환경 변수(`tools/loopback.ts` 의 `UPSTREAM_ENV` 와 같은 이름. 앱의 시작 래퍼를 이 프로세스가
// import 하지 않고 프로세스로만 부른다).
const UPSTREAM_ENV = "WIDGET_ADMIN_UI_SERVER_URL";
// 앱이 링크로 쓰는 두 주소의 시작 값(`lib/start-values.ts` 의 이름과 같다).
const ADMIN_ADDRESS_ENV = "WIDGET_ADMIN_UI_ADMIN_URL";
const PORTAL_ADDRESS_ENV = "WIDGET_ADMIN_UI_PORTAL_URL";
// 관리 화면 앱이 serve 의 주소를 읽는 환경 변수(빌드에 박힌다. `apps/admin/e2e/stack.ts` 의 `nextEnv` 와 같다).
const ADMIN_UPSTREAM_ENV = "AGENT_OS_UPSTREAM";
// 위젯 테스트 페이지가 서면 찍는 시작 로그의 가운데 글(`server/diagnostics.ts` 의 `listenLine`).
const LISTENING = "에 섰다";
// 위젯을 빌드할 때만 주는 미끼 사이트 파일의 허용 출처. 어느 사이트도 아니다.
const DECOY_ORIGIN = "http://decoy.localhost:9";
// 이 준비가 만드는 운영자 계정의 이름(소문자 3~32자).
const ACCOUNT_NAME = "e2e-operator";
// 위젯 관리 서버의 데이터베이스에 위젯 설정을 넣어 두는 사이트의 이름.
const SITE = "e2e-site";

export default async function globalSetup(): Promise<() => Promise<void>> {
  const stack = createStack({ prefix: "agent-os-widget-admin-ui-e2e-", logs: LOGS });
  try {
    const [relayPort, portalPort, nextPort] = [
      await freePort(),
      await freePort(),
      await freePort(),
    ];
    // 방문자용 주소. 위젯 테스트 페이지와 위젯이 이 한 출처 아래 서고, 허용 출처도 이것이다.
    const portalOrigin = `http://127.0.0.1:${String(relayPort)}`;

    const python = interpreter();
    const plugins = join(stack.work, "plugins");
    const gates = join(stack.work, "gates");
    mkdirSync(gates);
    writeFixturePlugins(plugins, python, MCP_FIXTURE_SERVER, gates);
    // `serve` 는 사이트 파일이 있어야 뜬다. 발급자 둘(`ISSUER` 와 `LOGIN_SITE_ISSUER`)이 들고 허용 출처는 방문자용 주소다.
    const key = siteKey();
    const siteFile = join(stack.work, "sites.toml");
    writeFileSync(
      siteFile,
      siteFileToml(portalOrigin, key.publicPem, [...AGENTS], {
        extraIssuers: [LOGIN_SITE_ISSUER],
      }),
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

    const widgetAdmin = await startWidgetAdmin(
      stack,
      python,
      serveUrl,
      "widget-admin",
      `http://127.0.0.1:${String(portalPort)}`,
    );
    insertSite(python, widgetAdmin.databaseUrl, SITE, {
      agent: "echo",
      heading: "e2e 사이트",
      theme: "jacho",
      notice_full: "e2e 의 고지 글입니다.",
    });

    // 관리 화면 앱(운영자가 로그인하는 화면). serve 의 주소로 빌드하고 띄운다.
    await buildAdmin(stack, serveUrl);
    const adminPort = await freePort();
    const admin = stack.launch(
      "admin",
      process.execPath,
      [join(ADMIN, "tools", "start.ts"), "start", "--port", String(adminPort)],
      ADMIN,
      { ...process.env, ...QUIET, [ADMIN_UPSTREAM_ENV]: serveUrl },
    );
    await until(admin, "관리 화면이 서지 않았다", async () =>
      (await accepts(adminPort)) ? adminPort : null,
    );
    const adminUrl = `http://127.0.0.1:${String(adminPort)}`;

    // 위젯 Next. 미끼 사이트 파일로 빌드하고 진짜 사이트 파일로 띄운다.
    const decoyFile = join(stack.work, "decoy-sites.toml");
    writeFileSync(decoyFile, siteFileToml(DECOY_ORIGIN, key.publicPem, [...AGENTS]));
    await buildWidget(stack, decoyFile);
    const widget = stack.launch(
      "widget",
      process.execPath,
      [join(WIDGET, "tools", "start.ts"), "start", "--port", String(nextPort)],
      WIDGET,
      { ...process.env, ...QUIET, AGENT_OS_SITE_FILE: siteFile },
    );
    await until(widget, "위젯 Next 가 서지 않았다", async () =>
      (await accepts(nextPort)) ? nextPort : null,
    );

    await startPortal(stack, {
      portalOrigin,
      portalPort,
      adminUrl,
      widgetAdminUrl: widgetAdmin.url,
      serveUrl,
      siteFile,
      key,
    });
    stack.own(
      await startRelay(relayPort, {
        serve: serveUrl,
        next: `http://127.0.0.1:${String(nextPort)}`,
        portal: `http://127.0.0.1:${String(portalPort)}`,
        widgetAdmin: widgetAdmin.url,
      }),
    );

    // 위젯 관리 화면 앱. 위젯 관리 서버의 주소는 빌드 뒤에 받고, 링크로 쓰는 두 주소도 시작 값으로 받는다.
    await buildApp(stack);
    const port = await freePort();
    const app = stack.launch(
      "widget-admin-ui",
      process.execPath,
      [join(APP, "tools", "start.ts"), "start", "--port", String(port)],
      APP,
      appEnv({
        [UPSTREAM_ENV]: widgetAdmin.url,
        [ADMIN_ADDRESS_ENV]: adminUrl,
        [PORTAL_ADDRESS_ENV]: `${portalOrigin}/portal/`,
      }),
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
    publish(ADMIN_URL_ENV, adminUrl);
    publish(PORTAL_ORIGIN_ENV, portalOrigin);
    publish(PYTHON_ENV, python);
    publish(WIDGET_ADMIN_DATABASE_ENV, widgetAdmin.databaseUrl);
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
  await finish(
    stack.launch(
      "build",
      process.execPath,
      [join(APP, "tools", "start.ts"), "build"],
      APP,
      appEnv(),
    ),
    "위젯 관리 화면",
  );
}

/**
 * 관리 화면을 serve 의 주소로 빌드한다. 관리 화면의 시작 래퍼는 `dev` 와 `start` 만 받아 빌드는 next CLI 를 직접 부른다(관리 화면
 * e2e 의 준비와 같다). 빌드 때의 주소가 `rewrites` 에 박힌다.
 */
async function buildAdmin(stack: Stack, serveUrl: string): Promise<void> {
  const next = createRequire(join(ADMIN, "package.json")).resolve("next/dist/bin/next");
  await finish(
    stack.launch("admin-build", process.execPath, [next, "build"], ADMIN, {
      ...process.env,
      ...QUIET,
      [ADMIN_UPSTREAM_ENV]: serveUrl,
    }),
    "관리 화면",
  );
}

/**
 * 미끼 사이트 파일을 주고 위젯을 빌드한다. 빌드는 사이트 파일을 읽지 않고, 허용 출처는 뒤이은 `start` 가 쓰는 사본에 들어간다.
 * 위젯의 시작 래퍼로 빌드해 글꼴 파일의 복사와 페이지 안 번들의 빌드까지 운영과 같은 길을 지난다.
 */
async function buildWidget(stack: Stack, decoyFile: string): Promise<void> {
  await finish(
    stack.launch(
      "widget-build",
      process.execPath,
      [join(WIDGET, "tools", "start.ts"), "build"],
      WIDGET,
      { ...process.env, ...QUIET, AGENT_OS_SITE_FILE: decoyFile },
    ),
    "위젯",
  );
}

/** 빌드 프로세스가 끝나기를 기다린다. 0 이 아니면 그 출력과 함께 던진다. */
async function finish(built: Launched, label: string): Promise<void> {
  const code = await new Promise<number | null>((resolve) => {
    built.child.once("exit", resolve);
  });
  if (code !== 0) {
    throw new Error(`${label} 을 빌드하지 못했다(종료 ${String(code)}):\n${built.output()}`);
  }
}

interface PortalLaunch {
  readonly portalOrigin: string;
  readonly portalPort: number;
  readonly adminUrl: string;
  readonly widgetAdminUrl: string;
  readonly serveUrl: string;
  readonly siteFile: string;
  readonly key: SiteKey;
}

/**
 * 위젯 테스트 페이지를 띄우고 서는 것을 기다린다. 설정(판 "4")과 개인 키는 작업 폴더에 쓴다. 설정에는 사이트가 없고
 * 위젯 관리 서버가 든다. 문의 로그인 링크가 관리 화면 앱을 가리키도록 `admin_url` 을 적는다.
 */
async function startPortal(stack: Stack, launch: PortalLaunch): Promise<void> {
  const dir = join(stack.work, "portal");
  mkdirSync(join(dir, "keys"), { recursive: true });
  const config = join(dir, "portal.toml");
  writeFileSync(
    config,
    [
      'schema_version = "4"',
      "",
      "[portal]",
      `public_origin = ${JSON.stringify(launch.portalOrigin)}`,
      'private_key = "keys/portal.pem"',
      `kid = ${JSON.stringify(KEY_ID)}`,
      `port = ${String(launch.portalPort)}`,
      `agent_os_url = ${JSON.stringify(launch.serveUrl)}`,
      `widget_admin_url = ${JSON.stringify(launch.widgetAdminUrl)}`,
      `admin_url = ${JSON.stringify(launch.adminUrl)}`,
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(dir, "keys", "portal.pem"),
    launch.key.privateKey.export({ type: "pkcs8", format: "pem" }),
  );
  const portal = stack.launch(
    "portal",
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      join(PORTAL, "tools", "start.ts"),
      "--config",
      config,
      "--site-file",
      launch.siteFile,
    ],
    PORTAL,
    process.env,
  );
  await until(portal, "위젯 테스트 페이지가 서지 않았다", () =>
    portal.output().includes(LISTENING) ? true : null,
  );
}
