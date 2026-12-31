/**
 * 위젯 테스트 페이지 e2e 의 준비(globalSetup, pilot-portal 티켓 06). 실제 `serve`(픽스처 플러그인), 실제 위젯 관리 서버와
 * 그 데이터베이스(운영자의 저장 경로로 로그인 서버와 사이트를 등록한다. 사이트 하나만 담은 둘째 서버와 하나도 담지 않은 셋째 서버도 띄운다),
 * 실제 위젯 Next, 실제 위젯 테스트 페이지, 넷을 한 출처 아래에 모으는 같은 출처의 중계, 폼으로 확인 끝점을 부르는 다른 출처의
 * 페이지와 https 의 가짜 로그인 서버(`testing/fake-idp.ts`)를 띄운다. 프로세스와 서버를 띄우고 거두는 몸통은 패키지 `@agent-os/e2e-stack` 이 내고, 여기에는 위젯 테스트 페이지만의 몫(설정과
 * 사이트 파일, 두 번째 앱 프로세스, 출처의 모양)이 남는다. 선례는 위젯 e2e 의 준비(`apps/widget/e2e/stack.ts`)다.
 *
 * 기본은 모델을 부르지 않는다. 실제 모델 e2e(티켓 09)를 감싸는 파이썬 시험이 `LLM_ENV` 를 `1` 로 주면 둘이 더해진다. 임시
 * 플러그인 루트에 저장소의 플러그인 루트를 먼저 옮기고(`copyRepoPlugins`) 로그인 요구가 걸린 계산 에이전트의 사본을 더하며
 * (`addLoginCalc`), `llmAgent` 를 적은 사이트(`sites.ts`)가 그 에이전트를 연다(설정의 에이전트가 그것이고 사이트 파일의
 * 에이전트에도 든다). 그 에이전트들만 모델을 부르고, 키는 serve 환경이 물려준다. 그 시험이
 * `TRACES_ENV` 로 준 자리에 serve 가 트레이스를 남기고, 주지 않으면 작업 폴더에 남겨 끝에 지운다.
 *
 * - 출처는 모두 `*.localhost` 호스트 이름이다. 위젯 테스트 페이지는 `portal.localhost`(중계의 포트), 다른 출처의 페이지는
 *   `other.localhost`, 사이트 하나만 적은 둘째 위젯 테스트 페이지는 `second.localhost` 이고 포트로 가른다. 이름 풀기는 Playwright
 *   설정이 맡는다. 첫 위젯 테스트 페이지의 `public_origin` 은 중계의 주소이고 사이트 파일의 모든 사이트가 그것과 둘째 출처를 허용
 *   출처로 든다. 둘째 위젯 테스트 페이지는 중계를 거치지 않고 제 주소로 열고, 그 `public_origin` 이 둘째 출처다.
 * - 사이트는 아홉이다(`sites.ts`). 키 쌍은 `node:crypto` 가 짓고 개인 키는 작업 폴더의 파일로만 간다. 위젯 테스트 페이지의 `kid` 는
 *   사이트 파일의 모든 사이트가 같은 공개 키로 든다.
 * - 가짜 로그인 서버의 인증서는 이 준비가 `openssl` 로 만든 사설 인증 기관이 서명하고, 위젯 테스트 페이지의 서버에는
 *   `NODE_EXTRA_CA_CERTS` 로 그 기관을 알린다. 로그인 서버 항목은 다섯이다. 넷은 같은 가짜 로그인 서버를 가리키고(둘은
 *   이름만 다르고, 하나는 로그인 서버에서도 함께 로그아웃하고, 하나는 로그인 상태가 ID 토큰의 만료에 끝난다) 하나는 아무도
 *   듣지 않는 포트를 가리킨다.
 * - 위젯 Next 는 미끼 사이트 파일로 빌드하고 위젯 테스트 페이지가 쓰는 사이트 파일로 띄운다. 빌드는 사이트 파일을 읽지 않고,
 *   허용 출처는 띄울 때 받는다(widget-runtime-values 티켓 02). 위젯의 시작 래퍼는 이 앱이 import 하지 않고 프로세스로만
 *   부른다(앱 사이 import 는 층 경계가 막는다).
 * - 위젯 테스트 페이지 프로세스의 출력은 러너가 받는 대로 작업 폴더의 파일에 이어 쓰고 그 경로를 시험에 넘긴다(`env.ts` 의
 *   `portalOutput()`). 끝에 `test-results/` 의 로그로도 남는다. 쿠키와 토큰이 출력에 없는지는 시험(티켓 07)이 본다.
 * - 거두는 것은 위젯 e2e 와 같이 `kill()` 이다. 중계와 다른 출처의 페이지는 이 프로세스 안의 서버라 닫는다.
 */

import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  accepts,
  addLoginCalc,
  AUDIENCE,
  createOperatorAccount,
  createStack,
  copyRepoPlugins,
  freePort,
  interpreter,
  KEY_ID,
  loginOperator,
  MCP_FIXTURE_SERVER,
  prepareDatabase,
  publish,
  REPO,
  saveLoginServer,
  saveSite,
  siteKey,
  startRelay,
  startServe,
  startWidgetAdmin,
  until,
  writeFixturePlugins,
  type SiteKey,
  type SiteSave,
  type Stack,
} from "@agent-os/e2e-stack";
import { COOKIE_LIFETIME_DAYS, initialNoticeFull } from "@agent-os/portal-policy";
import { stringify } from "smol-toml";
import { createCertificates, IDP_HOST, startFakeIdp } from "../testing/fake-idp.ts";
import {
  ACCOUNT_NAME_ENV,
  ACCOUNT_PASSWORD_ENV,
  CLIENT_SECRET_ENV,
  EMPTY_ORIGIN_ENV,
  IDP_ORIGIN_ENV,
  LLM_ENV,
  OTHER_ORIGIN_ENV,
  PORTAL_ORIGIN_ENV,
  PORTAL_OUTPUT_ENV,
  SECOND_ORIGIN_ENV,
  SERVE_URL_ENV,
  TRACES_DIR_ENV,
  TRACES_ENV,
} from "./env.ts";
import { startOtherPage } from "./other-page.ts";
import {
  AGENT,
  DOWN_SERVER,
  ID_TOKEN_SERVER,
  LOGIN_SERVER,
  SITES,
  TOGETHER_SERVER,
  TWIN_SERVER,
  type E2eSite,
} from "./sites.ts";

const APP = dirname(import.meta.dirname);
const WIDGET = join(dirname(APP), "widget");
const LOGS = join(APP, "test-results");
const QUIET = { NEXT_TELEMETRY_DISABLED: "1" };
// 위젯 테스트 페이지가 서면 찍는 시작 로그의 가운데 글(`server/diagnostics.ts` 의 `listenLine`).
const LISTENING = "에 섰다";
// 위젯을 빌드할 때만 주는 미끼 사이트 파일의 허용 출처. 어느 사이트도 아니다.
const DECOY_ORIGIN = "http://decoy.localhost:9";
// 이 준비가 만드는 운영자 계정의 이름(소문자 3~32자).
const ACCOUNT_NAME = "e2e-operator";
// 로그인 서버 항목의 클라이언트 식별자. `loginServerBody` 의 처음 값과 같고 가짜 로그인 서버는 이 값만 받는다.
const CLIENT_ID = "agent-os-portal";

export default async function globalSetup(): Promise<() => Promise<void>> {
  const stack = createStack({ prefix: "agent-os-portal-e2e-", logs: LOGS });
  try {
    const [relayPort, portalPort, otherPort, secondPort, emptyPort, nextPort, downPort] = [
      await freePort(),
      await freePort(),
      await freePort(),
      await freePort(),
      await freePort(),
      await freePort(),
      await freePort(),
    ];
    const portalOrigin = `http://portal.localhost:${String(relayPort)}`;
    const otherOrigin = `http://other.localhost:${String(otherPort)}`;
    const secondOrigin = `http://second.localhost:${String(secondPort)}`;
    const emptyOrigin = `http://empty.localhost:${String(emptyPort)}`;

    const llm = process.env[LLM_ENV] === "1";
    const mode: AgentMode = llm ? "llm" : "fixture";
    const python = interpreter();
    const plugins = join(stack.work, "plugins");
    const gates = join(stack.work, "gates");
    mkdirSync(gates);
    if (llm) {
      copyRepoPlugins(REPO, plugins);
    }
    writeFixturePlugins(plugins, python, MCP_FIXTURE_SERVER, gates);
    if (llm) {
      addLoginCalc(plugins);
    }
    const key = siteKey();
    const siteFile = join(stack.work, "sites.toml");
    writeFileSync(siteFile, siteFileToml([portalOrigin, secondOrigin], key, mode));
    const traces = process.env[TRACES_ENV] ?? join(stack.work, "traces");

    // `serve` 는 표의 판이 맞는 데이터베이스가 있어야 뜬다. 이 준비만의 데이터베이스를 만들어 표를 올려 넘긴다.
    const databaseUrl = prepareDatabase(stack, python);
    // 위젯 테스트 페이지는 운영자로 로그인한 브라우저에만 열린다. 계정은 여기서 만들고 로그인은 시험이 한다(`e2e/fixtures.ts`의 `signIn`).
    const accountPassword = createOperatorAccount(python, databaseUrl, ACCOUNT_NAME);
    const serveUrl = await startServe(stack, { plugins, traces, siteFile, python, databaseUrl });

    // 위젯 테스트 페이지의 서버가 https 로 부르는 로그인 서버다. 위젯 테스트 페이지를 띄우기 전에 인증 기관이 있어야 한다.
    const certificates = createCertificates(join(stack.work, "idp-tls"));
    const clientSecret = randomUUID();
    const idp = await startFakeIdp({
      clientId: CLIENT_ID,
      clientSecret,
      portalOrigin,
      openUrl: `${portalOrigin}/portal/login/${LOGIN_SERVER}`,
      certificates,
    });
    stack.own(idp.server);

    // 위젯은 사이트 이름만으로 위젯 설정을 받고, 위젯 테스트 페이지는 담은 사이트의 목록을 요청마다 위젯 관리 서버에서 받는다
    // (portal-admin 티켓 15). 위젯 관리 서버와 그 데이터베이스를 띄우고 운영자의 로그인 쿠키로 저장 경로를 불러 사이트마다
    // 등록한다. 설정 파일에는 사이트가 없다.
    const cookies = await loginOperator(serveUrl, ACCOUNT_NAME, accountPassword);
    // 로그인을 받는 사이트는 로그인 서버를 골라야 열린다. 등록은 비밀 값의 암호화를 위젯 테스트 페이지 서버에 맡기므로 그 서버를
    // 먼저 띄우고, 위젯 관리 서버에는 그 주소를 준다. 위젯 테스트 페이지는 사이트를 요청마다 받으므로 저장보다 먼저 떠도 된다.
    const portalUrl = `http://127.0.0.1:${String(portalPort)}`;
    const widgetAdmin = await startWidgetAdmin(stack, python, serveUrl, "widget-admin", portalUrl);
    const output = join(stack.work, "portal-output.log");
    writeFileSync(output, "");
    await startPortal(stack, {
      name: "portal",
      portalOrigin,
      portalPort,
      widgetAdminUrl: widgetAdmin.url,
      siteFile,
      key,
      serveUrl,
      caFile: certificates.caFile,
      output,
    });
    // 식별자 주장을 `sub` 가 아닌 것으로 둔다. 그 주장이 없는 계정이 거절되는 것과 트레이스의 주체가 그 값인 것을 시험이 본다.
    // `sub` 를 식별자로 두면 `sub` 가 없는 ID 토큰은 거절이 아니라 라이브러리의 검증 실패가 된다.
    for (const name of [LOGIN_SERVER, TWIN_SERVER]) {
      await saveLoginServer(widgetAdmin.url, cookies, name, clientSecret, {
        issuer: idp.issuer,
        subject_claim: "employee_id",
      });
    }
    await saveLoginServer(widgetAdmin.url, cookies, TOGETHER_SERVER, clientSecret, {
      issuer: idp.issuer,
      subject_claim: "employee_id",
      logout: "login_server",
    });
    await saveLoginServer(widgetAdmin.url, cookies, ID_TOKEN_SERVER, clientSecret, {
      issuer: idp.issuer,
      subject_claim: "employee_id",
      session: "id_token",
    });
    await saveLoginServer(widgetAdmin.url, cookies, DOWN_SERVER, randomUUID(), {
      issuer: `https://${IDP_HOST}:${String(downPort)}`,
    });
    for (const site of SITES) {
      await saveSite(widgetAdmin.url, cookies, siteSaveOf(site, mode, portalOrigin));
    }
    // 둘째 위젯 테스트 페이지가 받는 위젯 관리 서버는 사이트 하나만 담고, 셋째는 하나도 담지 않는다. 서버마다 데이터베이스가 따로다.
    const [onlySite] = SITES;
    if (onlySite === undefined) {
      throw new Error("e2e 사이트 목록이 비었다");
    }
    const singleAdmin = await startWidgetAdmin(stack, python, serveUrl, "widget-admin-single");
    await saveSite(singleAdmin.url, cookies, siteSaveOf(onlySite, mode, secondOrigin));
    const emptyAdmin = await startWidgetAdmin(stack, python, serveUrl, "widget-admin-empty");

    // 빌드는 미끼 사이트 파일로, 띄우기는 진짜 사이트 파일로 한다(위젯 e2e 의 준비와 같다). 빌드가 사이트 파일을 읽어 값을
    // 산출물에 굳히면 응답 머리의 자리가 미끼 출처로 차 있어 아래 `start` 가 바꿀 자리를 찾지 못하고 준비가 멈춘다.
    const decoyFile = join(stack.work, "decoy-sites.toml");
    writeFileSync(decoyFile, siteFileToml([DECOY_ORIGIN], key, mode));
    await buildWidget(stack, decoyFile);
    const widget = stack.launch(
      "widget",
      process.execPath,
      [join(WIDGET, "tools", "start.ts"), "start", "--port", String(nextPort)],
      WIDGET,
      widgetEnv(siteFile),
    );
    await until(widget, "위젯 Next 가 서지 않았다", async () =>
      (await accepts(nextPort)) ? nextPort : null,
    );

    // 둘째 인스턴스. 사이트 하나만 담은 위젯 관리 서버를 보는 위젯 테스트 페이지가 제 루프백 주소에 선다(중계 뒤가 아니다). 위젯
    // 번들은 그 출처에 없어 위젯은 그리지 않고, 사이트가 하나일 때 셀렉트와 라벨이 숨는 것만 본다(명세 "Playwright e2e").
    await startPortal(stack, {
      name: "portal-second",
      portalOrigin: secondOrigin,
      portalPort: secondPort,
      widgetAdminUrl: singleAdmin.url,
      siteFile,
      key,
      serveUrl,
      caFile: certificates.caFile,
    });
    // 셋째 인스턴스. 하나도 담지 않은 위젯 관리 서버를 보아 열 사이트가 없다는 안내가 서는 것을 본다.
    await startPortal(stack, {
      name: "portal-empty",
      portalOrigin: emptyOrigin,
      portalPort: emptyPort,
      widgetAdminUrl: emptyAdmin.url,
      siteFile,
      key,
      serveUrl,
      caFile: certificates.caFile,
    });

    stack.own(
      await startRelay(relayPort, {
        serve: serveUrl,
        next: `http://127.0.0.1:${String(nextPort)}`,
        portal: `http://127.0.0.1:${String(portalPort)}`,
        widgetAdmin: widgetAdmin.url,
      }),
    );
    const [first] = SITES;
    if (first === undefined) {
      throw new Error("e2e 사이트 목록이 비었다");
    }
    stack.own(await startOtherPage(otherPort, { portalOrigin, siteName: first.name }));

    publish(PORTAL_ORIGIN_ENV, portalOrigin);
    publish(OTHER_ORIGIN_ENV, otherOrigin);
    publish(SECOND_ORIGIN_ENV, secondOrigin);
    publish(EMPTY_ORIGIN_ENV, emptyOrigin);
    publish(IDP_ORIGIN_ENV, idp.issuer);
    publish(CLIENT_SECRET_ENV, clientSecret);
    publish(TRACES_DIR_ENV, traces);
    publish(PORTAL_OUTPUT_ENV, output);
    publish(SERVE_URL_ENV, serveUrl);
    publish(ACCOUNT_NAME_ENV, ACCOUNT_NAME);
    publish(ACCOUNT_PASSWORD_ENV, accountPassword);
    return () => stack.teardown();
  } catch (error: unknown) {
    await stack.teardown();
    throw error;
  }
}

/** 준비가 도는 방식. `llm` 은 실제 모델 e2e(`LLM_ENV`)다. */
type AgentMode = "fixture" | "llm";

/** 그 사이트가 설정에서 여는 에이전트. 실제 모델 모드에서 `llmAgent` 를 적은 사이트만 그 에이전트이고 나머지는 픽스처 에이전트다. */
function agentOf(site: E2eSite, mode: AgentMode): string {
  return (mode === "llm" ? site.llmAgent : undefined) ?? site.agent ?? AGENT;
}

/**
 * 사이트마다 항목 하나. 모두 같은 공개 키와 같은 허용 출처를 들고 상한만 사이트가 정한다. 에이전트는 픽스처 에이전트이고,
 * 사이트가 다른 에이전트를 열면(실제 모델 모드의 계산 에이전트) 그것도 든다.
 */
function siteFileToml(origins: readonly string[], key: SiteKey, mode: AgentMode): string {
  return stringify({
    schema_version: "1",
    sites: SITES.map((site) => ({
      issuer: site.issuer,
      audience: AUDIENCE,
      allowed_origins: [...origins],
      agents: [...new Set([AGENT, agentOf(site, mode)])],
      public_keys: [{ kid: KEY_ID, pem: key.publicPem }],
      ...(site.hourlyRunsPerSite === undefined
        ? {}
        : { limits: { hourly_runs_per_site: site.hourlyRunsPerSite } }),
    })),
  });
}

/**
 * 위젯 테스트 페이지 설정(판 "4"). 개인 키는 설정 파일 옆 `keys/` 에 둔다. `agent_os_url` 은 로그인을 묻는 Agent OS 서버의
 * 주소이고 `widget_admin_url` 은 사이트의 목록을 요청마다 받아 오는 위젯 관리 서버의 주소다. 관리 화면 주소(`admin_url`)는 적지
 * 않아 기본값(공개 출처의 호스트와 8443)이 든다. 사이트는 설정에 없고 위젯 관리 서버가 든다(`siteSaveOf`).
 */
function configToml(
  publicOrigin: string,
  port: number,
  agentOsUrl: string,
  widgetAdminUrl: string,
): string {
  return stringify({
    schema_version: "4",
    portal: {
      public_origin: publicOrigin,
      private_key: "keys/portal.pem",
      kid: KEY_ID,
      port,
      agent_os_url: agentOsUrl,
      widget_admin_url: widgetAdminUrl,
    },
  });
}

/**
 * 사이트 하나를 저장 경로로 등록하는 값. 위젯 설정(에이전트, 제목, 소개 글, 테마, 모드, 고지 전문)과 위젯 테스트 페이지에 담는
 * 칸(발급자, 신원 확인 방식, 로그인을 받으면 로그인 서버, 보고서 주소)을 함께 든다. 위젯에 로그인 단추를 둘 사이트에는
 * `portalOrigin` 아래의 로그인 주소와 로그아웃 주소를 적는다. 고지 전문이 비면 위젯이 질문을 막으므로 늘 적는다.
 */
function siteSaveOf(site: E2eSite, mode: AgentMode, portalOrigin: string): SiteSave {
  const loginServer = site.loginButton ?? LOGIN_SERVER;
  return {
    name: site.name,
    agent: agentOf(site, mode),
    heading: site.heading,
    ...(site.intro === undefined ? {} : { intro: site.intro }),
    theme: site.theme,
    ...(site.mode === undefined ? {} : { mode: site.mode }),
    ...(site.logoutMethod === undefined ? {} : { logoutMethod: site.logoutMethod }),
    ...(site.loginPromptStyle === undefined ? {} : { loginPromptStyle: site.loginPromptStyle }),
    noticeFull: site.notice ?? initialNoticeFull(COOKIE_LIFETIME_DAYS),
    ...(site.loginButton === undefined
      ? {}
      : {
          loginUrl: `${portalOrigin}/portal/login/${site.loginButton}`,
          logoutUrl: `${portalOrigin}/portal/logout/${site.loginButton}`,
        }),
    portal: {
      issuer: site.issuer,
      assurance: site.assurance,
      ...(site.assurance === "anonymous" ? {} : { loginServer }),
      ...(site.reportUrl === undefined ? {} : { reportUrl: site.reportUrl }),
    },
  };
}

interface PortalLaunch {
  /** 프로세스와 설정 파일의 이름. 같은 작업 폴더에서 위젯 테스트 페이지가 여럿 서므로 가른다. */
  readonly name: string;
  readonly portalOrigin: string;
  readonly portalPort: number;
  /** 사이트의 목록을 요청마다 받아 오는 위젯 관리 서버의 주소. */
  readonly widgetAdminUrl: string;
  readonly siteFile: string;
  readonly key: SiteKey;
  /** 로그인을 묻는 Agent OS 서버의 주소. */
  readonly serveUrl: string;
  /** 가짜 로그인 서버의 인증서를 서명한 사설 인증 기관의 인증서 파일. */
  readonly caFile: string;
  /** 프로세스의 출력을 받는 대로 이어 쓸 파일. 없으면 모으지 않는다. */
  readonly output?: string;
}

/** 위젯 테스트 페이지를 띄우고 서는 것을 기다린다. 설정과 개인 키는 작업 폴더에 쓴다. */
async function startPortal(stack: Stack, launch: PortalLaunch): Promise<void> {
  const dir = join(stack.work, launch.name);
  mkdirSync(join(dir, "keys"), { recursive: true });
  const config = join(dir, "portal.toml");
  writeFileSync(
    config,
    configToml(launch.portalOrigin, launch.portalPort, launch.serveUrl, launch.widgetAdminUrl),
  );
  writeFileSync(
    join(dir, "keys", "portal.pem"),
    launch.key.privateKey.export({ type: "pkcs8", format: "pem" }),
  );
  const portal = stack.launch(
    launch.name,
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      join(APP, "tools", "start.ts"),
      "--config",
      config,
      "--site-file",
      launch.siteFile,
    ],
    APP,
    { ...process.env, NODE_EXTRA_CA_CERTS: launch.caFile },
  );
  const { output } = launch;
  if (output !== undefined) {
    for (const stream of [portal.child.stdout, portal.child.stderr]) {
      stream?.on("data", (chunk: Buffer) => {
        appendFileSync(output, chunk);
      });
    }
  }
  await until(portal, "위젯 테스트 페이지가 서지 않았다", () =>
    portal.output().includes(LISTENING) ? true : null,
  );
}

/** 위젯 Next(빌드와 start)의 환경. 이 셸의 환경에 사이트 파일을 얹는다. */
function widgetEnv(siteFile: string): NodeJS.ProcessEnv {
  return { ...process.env, ...QUIET, AGENT_OS_SITE_FILE: siteFile };
}

/**
 * 미끼 사이트 파일을 주고 위젯을 빌드한다. 빌드는 사이트 파일을 읽지 않는다(응답 머리의 `frame-ancestors` 는 `'none'` 으로
 * 지어지고 원본이 남는다). 허용 출처는 뒤이은 `start` 가 쓰는 사본에 들어간다. 위젯의 시작 래퍼로 빌드해 글꼴 파일의 복사와
 * 페이지 안 번들의 빌드까지 운영과 같은 길을 지난다. 빌드는 위젯 앱의 `.next/`, `public/fonts/`, `public/element.js` 를 다시 쓴다.
 */
async function buildWidget(stack: Stack, decoyFile: string): Promise<void> {
  const built = stack.launch(
    "build",
    process.execPath,
    [join(WIDGET, "tools", "start.ts"), "build"],
    WIDGET,
    widgetEnv(decoyFile),
  );
  const code = await new Promise<number | null>((resolve) => {
    built.child.once("exit", resolve);
  });
  if (code !== 0) {
    throw new Error(`위젯을 빌드하지 못했다(종료 ${String(code)}):\n${built.output()}`);
  }
}
