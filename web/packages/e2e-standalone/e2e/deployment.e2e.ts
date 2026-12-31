// 단독 배포 e2e 의 사례(release-image 티켓 09). 준비(stack.ts)가 실제 이미지 여섯과 프록시로 띄운 배치를 실제 브라우저와 HTTP 로
// 지난다. 배치가 약속한 것(공개 면의 모양, 발행 포트, 컨테이너의 사용자, 재생성 뒤의 길, 네트워크 없는 MCP 실행, 데이터베이스의
// 판과 남는 데이터)을 잠근다.
//
// 429 사례는 마지막에 둔다. 토큰 끝점의 요청 상한은 IP 하나에 걸려 있어 먼저 돌면 뒤의 사례가 429 를 받는다. 파일 안의 사례는
// 차례로 돈다(playwright.config.ts 의 workers 1). 배치를 내렸다 다시 띄우는 데이터베이스 사례는 그 뒤의 사례가 다시 띄운 배치를
// 지나도록 재생성 사례 앞에 둔다.

import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { dirname, join } from "node:path";
import { siteSaveBody } from "@agent-os/e2e-stack";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { signedDirectToken } from "./direct.ts";
import { Compose, repositoryName, run, succeed } from "./docker.ts";
import {
  ADMIN_DIRECT_ORIGIN,
  ADMIN_ORIGIN,
  CALC_AGENT,
  FIXTURE_AGENT,
  deployment,
  LLM_ENV,
  ORIGIN,
  PREVIEW_SITE,
  UP_WAIT_SECONDS,
  WIDGET_ADMIN_UI_ORIGIN,
} from "./env.ts";
import { saveLogsAtFailure } from "./failure-logs.ts";
import { loginCookie } from "./login.ts";
import { productRevision, WIDGET_VERSIONS } from "./migrations.ts";
import { addOperatorCookies, operatorCookieHeader, signInOperator } from "./operator.ts";

const SERVICES = [
  "proxy",
  "postgres",
  "serve",
  "worker",
  "admin",
  "widget",
  "portal",
  "widget-admin-postgres",
  "widget-admin",
  "widget-admin-ui",
] as const;
// 평가 실행의 트레이스 폴더. worker 가 쓰고, serve 는 백업과 복원에서 읽고 쓴다. 둘은 같은 사용자(uid 10001)다.
const EVALUATION_TRACES = "/data/traces/evaluations";
// 항목 하나짜리 평가를 worker 가 줄에서 집어 끝낼 때까지 기다리는 상한.
const WORKER_EVALUATION_TIMEOUT_MS = 120_000;
// 배치를 내렸다 다시 띄우는 사례의 상한. `up --wait` 의 상한(UP_WAIT_SECONDS)에 내리기와 확인의 여유를 더한다. 위젯은 이미지에
// 지어 둔 빌드로 서므로 다시 띄워도 빌드하지 않는다.
const RESTART_TIMEOUT_MS = (UP_WAIT_SECONDS + 180) * 1000;
const COVER_TITLE = "질문하기 전에 읽어 주세요";
const ACKNOWLEDGE = "확인하고 질문하기";
const PUBLISHED = [80, 443, 3000, 8443, 8444];
// 재생성한 뒤 프록시가 새 주소를 따라 다시 200 을 내기까지 기다리는 상한(명세 사용자 이야기 20).
const RECOVER_MS = 15_000;

function compose(): Compose {
  const { project, dir, files } = deployment();
  return new Compose(project, dir, files);
}

// 뒤쪽 사례가 배치를 내렸다 올리거나 컨테이너를 다시 만들면 앞쪽 사례의 로그가 사라지므로, 실패한 사례는 그 자리에서 로그를
// 받아 둔다(failure-logs.ts).
test.afterEach(async ({}, testInfo) => {
  await saveLogsAtFailure(testInfo, compose());
});

/**
 * 경로를 다듬지 않고 그대로 보낸다. Playwright 의 요청과 `fetch` 는 URL 을 만들며 `..` 를 접어 버려 우회 시도가 프록시에
 * 닿기 전에 사라진다.
 */
function rawGet(
  path: string,
  port = 443,
): Promise<{
  status: number;
  body: string;
  headers: Record<string, string | string[] | undefined>;
}> {
  // 인증서 검증은 끄지 않는다. 준비가 지은 자체 서명 인증서를 신뢰 목록으로 주고 이름은 localhost 로 맞춘다.
  const ca = readFileSync(join(deployment().dir, "tls", "fullchain.pem"));
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      { host: "127.0.0.1", port, path, method: "GET", ca, servername: "localhost" },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf-8"),
            headers: response.headers,
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

function echoed(request: string): string {
  return `출력: chars:${String(request.length)}`;
}

test("들어오지 않은 브라우저는 프록시를 지나도 문만 보고, 운영자로 들어온 브라우저는 사이트 화면과 운영자 이름을 본다", async ({
  context,
  page,
  request,
}) => {
  const { accountName } = deployment();

  // 들어오지 않은 브라우저. 사이트 화면은 열리지 않고 "들어온 사람" 끝점도 갱신 끝점도 401 이다. 프록시가 두 경로를 지나 보낸다.
  expect((await request.get(`${ORIGIN}/portal/me`)).status()).toBe(401);
  expect((await request.post(`${ORIGIN}/portal/refresh`)).status()).toBe(401);
  await page.goto(`${ORIGIN}/portal/`);
  await expect(page.locator("#pp-door")).toBeVisible();
  await expect(page.locator("#pp-tester")).toBeHidden();
  await expect(page.locator("agent-os-widget")).toHaveCount(0);

  // 같은 브라우저가 운영자로 들어오면 다시 확인으로 사이트 화면이 열린다.
  await signInOperator(context, request);
  await page.locator("#pp-door-recheck").click();
  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(page.locator("#pp-door")).toBeHidden();
  await expect(page.locator("#pp-operator-name")).toHaveText(accountName);
});

test("위젯 테스트 페이지가 프록시 뒤에서 CSP 위반 없이 그려지고 토큰 CSS 와 글꼴이 풀린다", async ({
  context,
  page,
  request,
}) => {
  await signInOperator(context, request);
  const messages: string[] = [];
  page.on("console", (message) => {
    messages.push(message.text());
  });
  const failures: string[] = [];
  page.on("requestfailed", (request) => {
    failures.push(request.url());
  });
  // 연결은 됐는데 404 나 5xx 로 돌아온 자원(프록시 허용 목록에서 빠진 글꼴, 스크립트)도 실패로 센다.
  const statuses: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) {
      statuses.push(`${String(response.status())} ${response.url()}`);
    }
  });

  await page.goto(`${ORIGIN}/portal/`);
  await page.evaluate(() => document.fonts.ready);

  expect(messages.filter((text) => text.includes("Content Security Policy"))).toEqual([]);
  expect(failures).toEqual([]);
  expect(statuses).toEqual([]);
  // 글꼴이 실제로 풀렸는지: 불러온 글꼴 면이 하나 이상 있어야 한다.
  const loadedFaces = await page.evaluate(() => {
    let loaded = 0;
    document.fonts.forEach((face) => {
      if (face.status === "loaded") {
        loaded += 1;
      }
    });
    return loaded;
  });
  expect(loadedFaces).toBeGreaterThan(0);
  const sans = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--sans").trim(),
  );
  expect(sans).toContain("Noto Sans KR");
});

test("고지를 확인한 최종 사용자의 질문에 모델 없는 에이전트가 프록시, 위젯, serve 를 지나 답한다", async ({
  context,
  page,
  request: operator,
}) => {
  const request = "standalone-e2e";
  await signInOperator(context, operator);
  // 사이트 목록은 이름 오름차순이라 기본 선택이 모델이 필요한 계산 에이전트의 사이트다. 모델 없는 에이전트의 사이트를 주소로 고른다.
  await page.goto(`${ORIGIN}/portal/?site=${PREVIEW_SITE}`);
  // 고지 확인 덮개는 위젯이 그린다(위젯 설정의 고지 전문). 덮개의 단추를 누르면 위젯이 까닭을 실어 토큰을 다시 묻는다.
  await page
    .getByRole("dialog", { name: COVER_TITLE })
    .getByRole("button", { name: ACKNOWLEDGE })
    .click();
  await page.getByRole("textbox", { name: "질문" }).fill(request);
  await page.getByRole("button", { name: "보내기" }).click();

  await expect(page.getByText(echoed(request))).toBeVisible();
});

test("80 포트는 308 로 443 의 같은 주소로 넘기고 443 의 응답은 HSTS 머리를 단다", async ({
  request,
}) => {
  const moved = await request.get("http://127.0.0.1/portal/?site=preview", { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect(moved.headers()["location"]).toBe("https://127.0.0.1/portal/?site=preview");

  const served = await request.get(`${ORIGIN}/portal/health`);
  expect(served.status()).toBe(200);
  expect(served.headers()["strict-transport-security"]).toContain("max-age=");
});

test("프록시는 관리 면과 허용 목록 밖의 경로를 404 로 막고, 우회 시도도 같은 404 다", async () => {
  // 양성 대조. 같은 길로 허용된 경로는 열려 있어야 거절이 프록시의 것임을 읽는다.
  expect((await rawGet("/portal/health")).status).toBe(200);

  const blocked = [
    "/api/plugins",
    "/api/auth/login",
    "/login",
    "/health",
    "/runs",
    "/plugins",
    "/end-user/../runs",
    "/end-user/%2e%2e/runs",
    "/widget/../health",
    "/portal/../health",
  ];
  const statuses = await Promise.all(
    blocked.map(async (path) => [path, (await rawGet(path)).status]),
  );
  expect(statuses).toEqual(blocked.map((path) => [path, 404]));
});

// 로그인 서버에서 돌아오는 주소의 `?` 뒤에는 인가 코드가 있다. 로그인 서버를 등록하지 않아도 볼 수 있다.
test("프록시의 접속 기록은 /portal/login/ 아래 주소의 ? 뒤를 적지 않고 다른 주소는 그대로 적는다", async ({
  request,
}) => {
  const run = randomBytes(8).toString("hex");
  const secret = `code-${run}`;
  const query = `?code=${secret}&state=${secret}`;
  const overTls = `/portal/login/log-${run}-tls/callback`;
  const overHttp = `/portal/login/log-${run}-http/callback`;
  const other = `/portal/health?probe=${run}`;
  // 받은 줄은 /portal/login/ 으로 시작하지만 nginx 가 정규화하면 /portal/health 라 로그인 주소가 아니다.
  const dotted = `/portal/login/log-${run}-dotted/../../health?probe=${run}`;

  await rawGet(`${overTls}${query}`);
  const moved = await request.get(`http://127.0.0.1${overHttp}${query}`, { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect((await rawGet(other)).status).toBe(200);
  await request.get(`http://127.0.0.1${other}`, { maxRedirects: 0 });
  // 200 은 nginx 가 정규화한 경로로 넘겼다는 뜻이다.
  expect((await rawGet(dotted)).status).toBe(200);

  // 접속 기록이 도커 로그에 닿을 때까지 기다린다. 두 리스너가 같은 표준 출력에 적는다.
  const written = [`"GET ${overTls}`, `"GET ${overHttp}`, `"GET /portal/login/log-${run}-dotted/`];
  let logs = "";
  await expect
    .poll(async () => {
      logs = await compose().ensure(["logs", "--no-color", "proxy"], 60_000);
      return (
        written.every((line) => logs.includes(line)) && logs.split(`"GET ${other} HTTP/`).length
      );
    })
    // 다른 주소의 줄은 리스너마다 하나씩, 둘이면 split 조각이 셋이다.
    .toBe(3);

  expect(logs, "로그인 주소의 ? 뒤가 접속 기록에 남았다").not.toContain(secret);
  // 경로는 남아야 한다. 접속 기록을 통째로 끈 설정이 초록이 되지 않게 한다.
  expect(logs).toContain(`"GET ${overTls} HTTP/1.1"`);
  expect(logs).toContain(`"GET ${overHttp} HTTP/1.1"`);
  expect(logs, "로그인이 아닌 요청의 ? 뒤가 접속 기록에서 빠졌다").toContain(
    `"GET ${dotted} HTTP/1.1"`,
  );
});

test("관리 화면은 서버의 루프백 3000 에서도 프록시를 거치지 않고 열린다", async ({ request }) => {
  const admin = await request.get(ADMIN_DIRECT_ORIGIN);
  expect(admin.status()).toBe(200);
  // 프록시의 공개 출처에서 관리 화면의 경로(/api 중계)는 404 다. 위 사례가 경로별로 이미 본다.
  const relayed = await request.get(`${ORIGIN}/api/plugins`);
  expect(relayed.status()).toBe(404);
});

test("관리 화면용 포트 8443 에서 로그인 화면이 서고, 로그인한 계정이 플러그인 목록을 읽고 모델 없는 에이전트의 스트림을 받는다", async ({
  page,
  request,
}) => {
  const { accountName, accountPassword } = deployment();

  // 로그인 없이 연 8443 은 로그인 화면으로 간다. 로그인하면 플러그인 목록이 선다.
  await page.goto(`${ADMIN_ORIGIN}/`);
  await page.getByLabel("계정 이름", { exact: true }).fill(accountName);
  await page.getByLabel("비밀번호", { exact: true }).fill(accountPassword);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByLabel("계정 이름", { exact: true })).toHaveCount(0);
  await expect(page.getByText(FIXTURE_AGENT).first()).toBeVisible();

  // 같은 로그인으로 중계를 지나 플러그인 목록과 운영자 채널의 스트림을 읽는다. https 주소의 요청 컨텍스트는 로그인 쿠키를
  // 저장하므로, 쿠키 없는 요청은 로그인하기 전에 보낸다.
  expect((await request.get(`${ADMIN_ORIGIN}/api/plugins`)).status()).toBe(401);
  const headers = {
    Cookie: await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword),
  };
  const plugins = await request.get(`${ADMIN_ORIGIN}/api/plugins`, { headers });
  expect(plugins.status()).toBe(200);
  expect(await plugins.text()).toContain(FIXTURE_AGENT);

  // 이벤트 스트림이 프록시(9443), 관리 화면의 중계, 실제 serve 를 함께 지난다. 이어 붙은 줄이 아니라 끝 이벤트까지 받아야 한다.
  const requestText = "standalone-admin-e2e";
  const run = await request.post(`${ADMIN_ORIGIN}/api/runs`, {
    headers,
    data: { agent: FIXTURE_AGENT, request: requestText },
  });
  expect(run.status()).toBe(200);
  const stream = await run.text();
  // 실행을 시작한 이벤트에 요청과 로그인한 계정이 남고, 끝 이벤트의 출력이 요청의 글자 수를 담는다.
  expect(stream).toContain(`"request":"${requestText}"`);
  expect(stream).toContain(`"requesting_account":"${accountName}"`);
  expect(stream).toContain('"type":"run_finished"');
  expect(stream).toContain(`"output":"chars:${String(requestText.length)}"`);
});

test("로그인 기록의 접속 주소는 프록시가 본 주소 하나이고 지어 보낸 X-Forwarded-For 가 앞서지 않는다", async ({
  request,
}) => {
  const { accountName, accountPassword } = deployment();
  const forged = "203.0.113.77";
  const response = await request.post(`${ADMIN_ORIGIN}/api/auth/login`, {
    headers: { "X-Forwarded-For": forged, "X-Real-IP": forged },
    data: { name: accountName, password: accountPassword },
  });
  expect(response.status()).toBe(204);
  // 로그인 기록(`operator_login_records`)의 가장 나중 로그인 성공 줄에는 접속 주소가 하나 있고, 지어 보낸 주소가 아니다.
  const recorded = (
    await psql(
      "SELECT address FROM operator_login_records WHERE kind = 'login_succeeded' ORDER BY seq DESC LIMIT 1",
    )
  ).trim();
  expect(recorded).toMatch(/^[0-9a-f.:]+$/iu);
  expect(recorded).not.toBe(forged);
});

test("발행된 호스트 포트는 80, 443, 3000, 8443, 8444 다섯뿐이고 3000 은 루프백에만 묶인다", async () => {
  const outcome = await compose().call(["ps", "--all", "--format", "json"], 60_000);
  expect(outcome.code).toBe(0);
  const publishers = new Map<number, Set<string>>();
  for (const line of outcome.stdout.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
    const parsed: unknown = JSON.parse(line);
    for (const [port, address] of publishedOf(parsed)) {
      publishers.set(port, (publishers.get(port) ?? new Set<string>()).add(address));
    }
  }
  expect([...publishers.keys()].toSorted((a, b) => a - b)).toEqual(PUBLISHED);
  // 3000 은 루프백에만 묶이고, 공개 면인 80 과 443 과 관리 화면용 8443 과 위젯 관리 화면용 8444(기본 주소)는 모든 IPv4
  // 주소(0.0.0.0)에 묶이며 루프백에 갇히지 않는다.
  expect([...(publishers.get(3000) ?? [])]).toEqual(["127.0.0.1"]);
  for (const port of [80, 443, 8443, 8444]) {
    const addresses = publishers.get(port) ?? new Set<string>();
    expect(addresses.has("0.0.0.0"), `${String(port)} 의 묶은 주소`).toBe(true);
    expect(addresses.has("127.0.0.1"), `${String(port)} 가 루프백에 갇히지 않는다`).toBe(false);
  }
});

/** `docker compose ps --format json` 한 줄에서 (발행 포트, 묶은 주소) 쌍을 뽑는다. */
function publishedOf(entry: unknown): [number, string][] {
  if (typeof entry !== "object" || entry === null || !("Publishers" in entry)) {
    return [];
  }
  const list: unknown = entry.Publishers;
  if (!Array.isArray(list)) {
    return [];
  }
  const items: readonly unknown[] = list;
  const found: [number, string][] = [];
  for (const item of items) {
    if (
      typeof item === "object" &&
      item !== null &&
      "PublishedPort" in item &&
      "URL" in item &&
      typeof item.PublishedPort === "number" &&
      typeof item.URL === "string" &&
      item.PublishedPort > 0
    ) {
      found.push([item.PublishedPort, item.URL]);
    }
  }
  return found;
}

test("컨테이너는 모두 root 가 아닌 사용자로 돌고 serve 의 판은 묶음의 판과 같다", async () => {
  const { version } = deployment();
  for (const service of SERVICES) {
    const uid = (await compose().inService(service, ["id", "-u"])).trim();
    expect(uid, `${service} 의 사용자`).toMatch(/^[1-9][0-9]*$/u);
  }
  const printed = await compose().inService("serve", ["agent-os", "--version"]);
  // 부분 문자열이면 `0.1.0-rc.10` 이 `0.1.0-rc.1` 을 통과시킨다. 판 번호의 앞뒤가 판 번호 문자가 아닌 자리에서만 맞춘다.
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  expect(printed).toMatch(
    new RegExp(`(?<![0-9A-Za-z.+-])${escaped}(?![0-9A-Za-z+-]|\\.[0-9])`, "u"),
  );
});

interface Container {
  readonly service: string;
  readonly name: string;
  readonly state: string;
  readonly health: string;
  readonly exitCode: number;
}

/** `docker compose ps --all --format json` 한 줄을 읽는다. 모르는 꼴이면 `undefined`. */
function containerOf(entry: unknown): Container | undefined {
  if (
    typeof entry === "object" &&
    entry !== null &&
    "Service" in entry &&
    typeof entry.Service === "string" &&
    "Name" in entry &&
    typeof entry.Name === "string" &&
    "State" in entry &&
    typeof entry.State === "string" &&
    "Health" in entry &&
    typeof entry.Health === "string" &&
    "ExitCode" in entry &&
    typeof entry.ExitCode === "number"
  ) {
    return {
      service: entry.Service,
      name: entry.Name,
      state: entry.State,
      health: entry.Health,
      exitCode: entry.ExitCode,
    };
  }
  return undefined;
}

/** 배치의 한 서비스가 만든 컨테이너들. 끝난 것도 든다. */
async function containersOf(service: string): Promise<Container[]> {
  const outcome = await compose().call(["ps", "--all", "--format", "json"], 60_000);
  expect(outcome.code, outcome.stderr).toBe(0);
  const found: Container[] = [];
  for (const line of outcome.stdout.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
    const parsed: unknown = JSON.parse(line);
    const container = containerOf(parsed);
    if (container === undefined) {
      throw new Error(`compose ps 의 줄을 읽지 못했다: ${line}`);
    }
    if (container.service === service) {
      found.push(container);
    }
  }
  return found;
}

interface Database {
  readonly service: string;
  readonly user: string;
  readonly database: string;
}

/** Agent OS 쪽 데이터베이스와 위젯 쪽 데이터베이스. 컨테이너와 계정과 데이터베이스 이름이 각각 따로다. */
const AGENT_OS_DATABASE: Database = { service: "postgres", user: "agent_os", database: "agent_os" };
const WIDGET_DATABASE: Database = {
  service: "widget-admin-postgres",
  user: "widget_admin",
  database: "widget_admin",
};

/** PostgreSQL 컨테이너 안의 psql 로 SQL 을 치고 줄만 받는다. 컨테이너의 유닉스 소켓은 비밀번호를 묻지 않는다. */
function psql(sql: string, target: Database = AGENT_OS_DATABASE): Promise<string> {
  return compose().inService(target.service, [
    "psql",
    "-U",
    target.user,
    "-d",
    target.database,
    "-v",
    "ON_ERROR_STOP=1",
    "-tAc",
    sql,
  ]);
}

/** 표를 올리고 끝난 일회용 서비스(`migrate`, `widget-admin-migrate`)와 그 데이터베이스의 판 기록 표를 본다. */
async function expectMigrated(service: string, target: Database, revision: string): Promise<void> {
  const migrate = await containersOf(service);
  expect(migrate.map(({ state, exitCode }) => [state, exitCode])).toEqual([["exited", 0]]);
  for (const { name } of migrate) {
    const readOnly = await succeed(
      "docker",
      ["inspect", "--format", "{{.HostConfig.ReadonlyRootfs}}", name],
      { timeoutMs: 60_000 },
    );
    expect(readOnly.trim(), `${name} 의 루트`).toBe("true");
  }
  const logs = await compose().ensure(["logs", "--no-color", service], 60_000);
  expect(logs).toContain(`표를 없음에서 ${revision}으로 올렸습니다.`);
  // 휠과 이미지에 제품 마이그레이션 폴더가 들지 않았으면 판 기록 표가 비거나 다른 판이다.
  const recorded = (await psql("SELECT version_num FROM alembic_version", target)).trim();
  expect(recorded.split("\n")).toEqual([revision]);
}

test("migrate 는 읽기 전용 루트로 빈 데이터베이스의 표를 올리고 0 으로 끝나며, 판 기록 표는 저장소의 마지막 판이다", async () => {
  await expectMigrated("migrate", AGENT_OS_DATABASE, productRevision());
});

test("widget-admin-migrate 는 읽기 전용 루트로 위젯 쪽 빈 데이터베이스의 표를 올리고 0 으로 끝나며, 판 기록 표는 위젯 쪽 마지막 판이다", async () => {
  await expectMigrated("widget-admin-migrate", WIDGET_DATABASE, productRevision(WIDGET_VERSIONS));
});

const WIDGET_SITE = "e2e-widget";
// 위젯 설정 접두사 아래 모든 응답에 붙는 다른 출처용 머리 셋(명세 widget-admin-server "응답 머리").
const OPEN_HEADERS: Readonly<Record<string, string>> = {
  "access-control-allow-origin": "*",
  "access-control-expose-headers": "X-Request-Id",
  "cache-control": "no-store",
};

function expectOpenHeaders(
  headers: Record<string, string | string[] | undefined>,
  label: string,
): void {
  for (const [name, value] of Object.entries(OPEN_HEADERS)) {
    expect(headers[name], `${label} 의 ${name}`).toBe(value);
  }
}

/** 위젯 쪽 데이터베이스에 시험 사이트 하나를 넣는다. 이미 있으면 그대로 둔다. */
async function insertWidgetSite(): Promise<void> {
  await psql(
    `INSERT INTO sites (name, agent, heading, theme) VALUES ('${WIDGET_SITE}', 'echo', '위젯 설정 시험', 'jacho') ON CONFLICT (name) DO NOTHING`,
    WIDGET_DATABASE,
  );
}

function expectWidgetSettings(response: { status: number; body: string }): void {
  expect(response.status).toBe(200);
  const parsed: unknown = JSON.parse(response.body);
  expect(parsed).toMatchObject({
    schema_version: 1,
    agent: "echo",
    heading: "위젯 설정 시험",
    theme: "jacho",
    example_questions: [],
    hide_mode_switch: false,
  });
}

test("위젯 쪽 데이터베이스에 넣은 위젯 설정이 프록시의 /widget-settings/<이름> 에서 200 으로 실리고 열린 머리 셋이 붙는다", async () => {
  await insertWidgetSite();
  const response = await rawGet(`/widget-settings/${WIDGET_SITE}`);
  expectWidgetSettings(response);
  expectOpenHeaders(response.headers, WIDGET_SITE);
});

test("등록되지 않은 이름과 퍼센트 인코딩된 / 나 줄바꿈이 든 이름도 프록시를 지나 위젯 관리 서버의 404 봉투로 오고 열린 머리 셋이 붙는다", async () => {
  // 프록시가 %2F 와 %0A 를 어떤 꼴로 넘기는지는 이 사례가 처음 본다(명세 검토 "확인하지 못한 것").
  for (const name of ["nobody-here", "a%2Fb", `${WIDGET_SITE}%0A`]) {
    const response = await rawGet(`/widget-settings/${name}`);
    expect(response.status, name).toBe(404);
    expectOpenHeaders(response.headers, name);
    // 위젯 관리 서버가 낸 봉투라는 표지: 봉투의 code 와 X-Request-Id.
    const envelope: unknown = JSON.parse(response.body);
    expect(envelope, name).toMatchObject({ code: "not_found" });
    expect(response.headers["x-request-id"], `${name} 의 X-Request-Id`).toBeTruthy();
  }
});

test("프록시를 거친 /widget 응답은 위젯 페이지로 실리고 창의 연결을 끊는 Cross-Origin-Opener-Policy 가 없다", async () => {
  // URL 방식(widget-login-state 티켓 11)은 위젯 창이 자기를 연 창(`window.opener`)에 토큰을 묻는다. 이 머리가 same-origin 으로 실리면
  // 다른 출처가 연 창과의 연결이 끊겨 `window.opener` 가 null 이 된다. 양성 대조로 위젯 페이지가 실제로 실렸는지 먼저 본다.
  const response = await rawGet(`/widget?site=${WIDGET_SITE}`);
  expect(response.status).toBe(200);
  expect(response.headers["content-type"]).toContain("text/html");
  expect(response.headers["cross-origin-opener-policy"]).toBeUndefined();
  expect(response.headers["cross-origin-opener-policy-report-only"]).toBeUndefined();
});

test("방문자용 포트에서 /operator/, /internal/, /health, 끝 / 없는 /widget-settings 는 위젯 관리 서버가 아니라 프록시가 404 로 끊는다", async () => {
  // 양성 대조. 위젯 관리 서버가 낸 404 에는 봉투의 code 와 X-Request-Id 가 있어, 없는 것이 프록시의 끊음을 뜻한다.
  const served = await rawGet("/widget-settings/nobody-here");
  expect(served.status).toBe(404);
  expect(served.headers["x-request-id"]).toBeTruthy();

  for (const path of ["/operator/sites", "/internal/sites", "/health", "/widget-settings"]) {
    const response = await rawGet(path);
    expect(response.status, path).toBe(404);
    expect(response.headers["x-request-id"], `${path} 의 X-Request-Id`).toBeUndefined();
    expect(response.body, `${path} 의 본문`).not.toContain('"code"');
  }
});

test("위젯 관리 화면용 포트 8444 에서 화면이 서고 /operator/ 는 위젯 관리 서버까지 닿는다", async () => {
  // 화면이 선다. 로그인 쿠키가 없어도 껍데기는 200 으로 열린다.
  const page = await rawGet("/", 8444);
  expect(page.status).toBe(200);
  expect(page.headers["content-type"]).toContain("text/html");
  expect(page.headers["strict-transport-security"]).toBeTruthy();

  // 로그인하지 않은 /operator/me 는 위젯 관리 서버가 직접 낸 401 이다. 봉투의 code 와 X-Request-Id 가 있어, 중계가 상류까지
  // 닿았음을 뜻한다(Next 가 낸 응답에는 둘 다 없다).
  const relayed = await rawGet("/operator/me", 8444);
  expect(relayed.status).toBe(401);
  expect(relayed.headers["x-request-id"]).toBeTruthy();
  expect(JSON.parse(relayed.body)).toMatchObject({ code: "unauthorized" });
});

test("위젯 관리 화면용 포트 8444 는 /internal/, /widget-settings/, /health 를 위젯 관리 서버로 넘기지 않는다", async () => {
  for (const path of ["/internal/sites", "/widget-settings/nobody-here", "/health"]) {
    const response = await rawGet(path, 8444);
    expect(response.status, path).toBe(404);
    expect(response.headers["x-request-id"], `${path} 의 X-Request-Id`).toBeUndefined();
    expect(response.body, `${path} 의 본문`).not.toContain('"code"');
  }
});

test("위젯 관리 화면의 /operator/ 중계는 인코딩한 점 둘(..)로 /internal/ 에 닿지 못한다", async () => {
  // 중계의 넘김 규칙은 `/operator/:path*` 하나다. `..` 를 한 번 또는 두 번 인코딩해 /operator/ 밖으로 나가려는 길이 안쪽 길의
  // 응답을 받지 못해야 한다. 상류가 어느 상태 코드로 막든 2xx 가 아니고 중계가 깨진 5xx 도 아니며, 본문에 사이트 목록이
  // 실리지 않는다.
  for (const path of [
    "/operator/%2e%2e/internal/sites",
    "/operator/%252e%252e/internal/sites",
    "/operator/..%2finternal/sites",
    "/operator/%2e%2e%2finternal/sites",
    "/operator/%252e%252e%252finternal/sites",
    "/operator/..%5cinternal/sites",
    // 등록된 사이트의 설정 경로다. 우회가 닿았다면 위젯 관리 서버가 200 으로 설정을 내므로 상태 코드가 갈린다.
    `/operator/%2e%2e/widget-settings/${WIDGET_SITE}`,
    `/operator/%252e%252e/widget-settings/${WIDGET_SITE}`,
  ]) {
    const response = await rawGet(path, 8444);
    expect(response.status, path).toBeGreaterThanOrEqual(300);
    expect(response.status, `${path} 가 중계를 깼다(5xx)`).toBeLessThan(500);
    // 앱의 404 쪽은 본문에 경로를 되풀이해 싣는다. 위젯 관리 서버의 사이트 목록이나 설정의 칸이 실리지 않는 것만 본다.
    expect(response.body, `${path} 의 본문`).not.toContain('"sites"');
    expect(response.body, `${path} 의 본문`).not.toContain('"heading"');
  }
});

test("위젯 관리 화면용 포트 8444 는 방문자용 경로와 관리 화면의 중계를 열지 않는다", async ({
  request,
}) => {
  // 방문자용 포트의 /operator/ 는 프록시가 끊는다(위 사례). 반대로 8444 에서는 방문자용 경로(/widget, /portal/)와 관리 화면의
  // 중계(/api/)가 열리지 않는다.
  for (const path of ["/widget", "/portal/health", "/api/plugins"]) {
    const response = await request.get(`${WIDGET_ADMIN_UI_ORIGIN}${path}`);
    expect(response.status(), path).toBe(404);
  }
});

/** 위젯 관리 서버가 부르는 위젯 테스트 페이지 서버의 안쪽 길. 모두 POST 만 받아, 프록시가 넘기면 GET 은 404 가 아니라 405 다. */
const PORTAL_INTERNAL_PATHS = [
  "/internal/site-openness",
  "/internal/login-server-secret",
  "/internal/login-server-states",
];

// 위젯 테스트 페이지의 서버 안에서 안쪽 길 셋을 부르는 노드 스크립트다. 길마다 평범한 요청을 보내고, 브라우저가 보내는 `Origin` 머리를
// 단 요청도 보낸다. 암호화하는 길이 답한 글은 상태의 길에 그대로 되돌려 보내, 배포한 개인 키로 뜬 서버가 그 글을 푸는 것까지 본다.
// 답들의 상태와 본문을 한 줄의 JSON 으로 찍는다.
const ASK_INSIDE_PORTAL = `
const http = require("node:http");
const issuer = "https://preview.standalone.e2e.example";
const client_id = "standalone-e2e";
const send = (path, payload, extra = {}) => new Promise((resolve, reject) => {
  const body = JSON.stringify(payload);
  const headers = { "content-type": "application/json", "content-length": Buffer.byteLength(body), ...extra };
  const call = http.request({ host: "127.0.0.1", port: 3000, path, method: "POST", headers }, (response) => {
    let text = "";
    response.on("data", (chunk) => { text += chunk; });
    response.on("end", () => resolve({ status: response.statusCode, text }));
  });
  call.on("error", reject);
  call.end(body);
});
(async () => {
  const sites = { sites: [{ name: "${PREVIEW_SITE}", issuer, assurance: "anonymous", login_server: null }] };
  const secret = { issuer, client_id, client_secret: "standalone-e2e-client-secret" };
  const openness = await send("/internal/site-openness", sites);
  const sealed = await send("/internal/login-server-secret", secret);
  const { client_secret_sealed } = JSON.parse(sealed.text);
  const states = await send("/internal/login-server-states", { login_servers: [{ name: "corp", issuer, client_id, client_secret_sealed }] });
  const browser = [];
  for (const path of ${JSON.stringify(PORTAL_INTERNAL_PATHS)}) {
    browser.push((await send(path, {}, { origin: "https://other.example" })).status);
  }
  console.log(JSON.stringify({ openness, sealed, states, browser }));
})();
`;

test("위젯 테스트 페이지의 안쪽 길은 방문자용 포트와 8444 에서 프록시가 404 로 끊고, 서버 안에서는 닿아 브라우저의 요청만 거절한다", async () => {
  for (const port of [443, 8444]) {
    for (const path of PORTAL_INTERNAL_PATHS) {
      const response = await rawGet(path, port);
      const asked = `${String(port)} 의 ${path}`;
      expect(response.status, asked).toBe(404);
      expect(response.headers["x-request-id"], `${asked} 의 X-Request-Id`).toBeUndefined();
      expect(response.body, `${asked} 의 본문`).not.toContain('"sites"');
    }
  }

  // 양성 대조. 같은 길들이 위젯 테스트 페이지의 서버 안에서는 열려 있어야 위의 404 가 프록시의 끊음임을 읽는다.
  const printed = await compose().inService("portal", ["node", "-e", ASK_INSIDE_PORTAL]);
  const answers: unknown = JSON.parse(printed.trim());
  expect(answers).toMatchObject({
    openness: { status: 200, text: expect.stringContaining(`"name":"${PREVIEW_SITE}"`) },
    sealed: { status: 200, text: expect.stringContaining('"client_secret_sealed":"v1.') },
    states: { status: 200, text: expect.stringContaining('"unreadable":[]') },
    browser: [403, 403, 403],
  });
  expect(answers).toMatchObject({ openness: { text: expect.stringContaining('"state":"open"') } });
  expect(answers).toMatchObject({
    states: { text: expect.stringContaining(`"login":"${ORIGIN}/portal/login/{name}"`) },
  });
});

/** 사이트 하나의 답에서 저장 번호를 읽는다. 지우는 요청이 싣는 값이다. */
function saveNumberOf(site: unknown): string {
  if (
    typeof site !== "object" ||
    site === null ||
    !("save_number" in site) ||
    typeof site.save_number !== "string"
  ) {
    throw new Error("사이트의 답에 저장 번호가 없다");
  }
  return site.save_number;
}

interface OperatorSite {
  readonly name: string;
  readonly portal_openness: { readonly state: string; readonly reasons?: readonly string[] } | null;
}

/** 위젯 관리 화면의 중계를 거쳐 사이트 목록을 읽는다. 위젯 관리 서버가 운영자의 로그인 쿠키로 답한다. */
async function operatorSites(
  request: APIRequestContext,
  cookie: string,
): Promise<readonly OperatorSite[]> {
  const response = await request.get(`${WIDGET_ADMIN_UI_ORIGIN}/operator/sites`, {
    headers: { Cookie: cookie },
  });
  expect(response.status()).toBe(200);
  const parsed: unknown = await response.json();
  if (typeof parsed !== "object" || parsed === null || !("sites" in parsed)) {
    throw new Error("사이트 목록의 답이 꼴에 맞지 않는다");
  }
  const list: unknown = parsed.sites;
  if (!Array.isArray(list)) {
    throw new Error("사이트 목록의 답에 sites 가 없다");
  }
  const items: readonly unknown[] = list;
  return items.map((item) => {
    if (
      typeof item === "object" &&
      item !== null &&
      "name" in item &&
      typeof item.name === "string" &&
      "portal_openness" in item
    ) {
      const openness = item.portal_openness;
      if (openness === null) {
        return { name: item.name, portal_openness: null };
      }
      if (
        typeof openness === "object" &&
        "state" in openness &&
        typeof openness.state === "string"
      ) {
        const reasons =
          "reasons" in openness && Array.isArray(openness.reasons)
            ? openness.reasons.filter((reason): reason is string => typeof reason === "string")
            : undefined;
        return { name: item.name, portal_openness: { state: openness.state, reasons } };
      }
    }
    throw new Error(`사이트 줄을 읽지 못했다: ${JSON.stringify(item)}`);
  });
}

test("위젯 관리 서버가 위젯 테스트 페이지의 서버에 물어 담은 사이트는 열림을, 사이트 파일에 없는 발급자는 닫힘과 까닭을 목록에 싣는다", async ({
  request,
}) => {
  const cookie = await operatorCookieHeader(request);
  const closedName = "e2e-closed";
  const headers = { Cookie: cookie };
  try {
    // 사이트 파일에 없는 발급자로 담은 사이트를 등록한다. 저장은 되고 위젯 테스트 페이지만 그 사이트를 열지 않는다.
    const created = await request.post(`${WIDGET_ADMIN_UI_ORIGIN}/operator/sites`, {
      headers,
      data: siteSaveBody({
        name: closedName,
        agent: FIXTURE_AGENT,
        heading: "닫힌 사이트",
        theme: "jacho",
        noticeFull: "이 위젯에서 보낸 질문은 기록됩니다.",
        portal: { issuer: "https://closed.standalone.e2e.example", assurance: "anonymous" },
      }),
    });
    expect(created.status()).toBe(201);
    expect(await created.json()).toMatchObject({
      name: closedName,
      portal_openness: { state: "closed", reasons: ["issuer_not_in_site_file"] },
    });

    const listed = new Map((await operatorSites(request, cookie)).map((site) => [site.name, site]));
    // 준비가 담은 사이트는 사이트 파일에 있는 발급자라 열린다. 담지 않은 사이트는 열림을 묻지 않아 비어 있다.
    expect(listed.get(PREVIEW_SITE)?.portal_openness).toEqual({ state: "open" });
    expect(listed.get(closedName)?.portal_openness).toEqual({
      state: "closed",
      reasons: ["issuer_not_in_site_file"],
    });
    // 목록에서 그 사이트가 빠져도 지나지 않게 먼저 있는지를 본다.
    expect(listed.has(WIDGET_SITE)).toBe(true);
    expect(listed.get(WIDGET_SITE)?.portal_openness ?? null).toBeNull();
  } finally {
    const read = await request.get(`${WIDGET_ADMIN_UI_ORIGIN}/operator/sites/${closedName}`, {
      headers,
    });
    if (read.status() === 200) {
      const saveNumber = saveNumberOf(await read.json());
      await request.delete(
        `${WIDGET_ADMIN_UI_ORIGIN}/operator/sites/${closedName}?save_number=${saveNumber}`,
        { headers },
      );
    }
  }
});

test("위젯 관리 서버는 uid 10001 로 돌고 이미지에 Agent OS 의 코드가 없으며 묶음 판이 판 번호와 같다", async () => {
  const { version } = deployment();
  expect((await compose().inService("widget-admin", ["id", "-u"])).trim()).toBe("10001");
  const installed = await compose().inService("widget-admin", [
    "python",
    "-c",
    "import importlib.metadata as m; print(m.version('widget-admin'))",
  ]);
  expect(installed.trim()).toBe(version);
  const absent = await compose().inService("widget-admin", [
    "python",
    "-c",
    "import importlib.util as u; print([n for n in ('agent_os', 'langchain_core', 'anthropic') if u.find_spec(n)])",
  ]);
  expect(absent.trim()).toBe("[]");
  const migrations = await compose().inService("widget-admin", [
    "python",
    "-c",
    "import importlib.resources as r; print(sorted(p.name for p in r.files('widget_admin').joinpath('migrations', 'versions').iterdir()))",
  ]);
  expect(migrations).toContain("0001_sites.py");
});

test("두 서버 이미지에는 백업 도구 셋(pg_dump, pg_restore, psql)이 들어 있고 판이 PostgreSQL 18 이다", async () => {
  for (const service of ["serve", "widget-admin"]) {
    for (const tool of ["pg_dump", "pg_restore", "psql"]) {
      const printed = await compose().inService(service, [tool, "--version"]);
      expect(printed, `${service} 의 ${tool}`).toMatch(
        new RegExp(`^${tool} \\(PostgreSQL\\) 18\\.`, "u"),
      );
    }
  }
});

test("백업 볼륨은 두 서버 모두 uid 10001 의 소유이고 그 사용자가 쓸 수 있다", async () => {
  for (const service of ["serve", "widget-admin"]) {
    const owner = await compose().inService(service, ["stat", "-c", "%u:%g", "/data/backups"]);
    expect(owner.trim(), `${service} 의 백업 폴더`).toBe("10001:10001");
    // 읽기 전용 루트에서도 백업 볼륨에는 쓸 수 있어야 한다. 서버의 잠금 파일이 같은 폴더에 있어 지우는 것은 시험 파일뿐이다.
    await compose().inService(service, [
      "sh",
      "-c",
      "touch /data/backups/.e2e-write && rm /data/backups/.e2e-write",
    ]);
  }
});

/** JSON 객체의 칸 하나. 객체가 아니면 `undefined` 다. */
function fieldOf(body: unknown, key: string): unknown {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const value: unknown = Reflect.get(body, key);
  return value;
}

function textOf(body: unknown, key: string): string {
  const value = fieldOf(body, key);
  if (typeof value !== "string") {
    throw new Error(`${key} 가 글자가 아니다: ${JSON.stringify(body)}`);
  }
  return value;
}

function firstOf(body: unknown, key: string): unknown {
  const value = fieldOf(body, key);
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${key} 가 빈 목록이거나 목록이 아니다: ${JSON.stringify(body)}`);
  }
  const first: unknown = value[0];
  return first;
}

/**
 * 세트의 첫 판을 모델 없는 에이전트로 평가하고 끝남이 될 때까지 기다린다. echo 에이전트는 모델을 정하지 않아 평가에 모델을
 * 적는다. 평가의 id 와 관리 API 를 읽는 함수를 돌려준다.
 */
async function finishedEvaluation(
  request: APIRequestContext,
  headers: Record<string, string>,
  setId: string,
): Promise<{ evaluationId: string; read: (path: string) => Promise<unknown> }> {
  const started = await request.post(`${ADMIN_ORIGIN}/api/evaluations`, {
    headers,
    data: { set_id: setId, version: 1, agent: FIXTURE_AGENT, model: "claude-haiku-5-5" },
  });
  expect(started.status(), await started.text()).toBe(202);
  const evaluationId = textOf(await started.json(), "id");

  const read = async (path: string): Promise<unknown> => {
    const response = await request.get(`${ADMIN_ORIGIN}/api/${path}`, { headers });
    expect(response.status(), path).toBe(200);
    const body: unknown = await response.json();
    return body;
  };
  await expect
    .poll(async () => textOf(await read(`evaluations/${evaluationId}`), "state"), {
      timeout: WORKER_EVALUATION_TIMEOUT_MS,
    })
    .toBe("finished");
  return { evaluationId, read };
}

test("worker 가 평가를 끝까지 돌려 만든 기록 폴더를 serve 가 읽고 평가를 지우면 함께 지우며, serve 가 만든 폴더를 worker 가 읽는다", async ({
  request,
}) => {
  // worker 가 줄에서 집어 끝내기를 기다리는 상한(아래 poll)이 기본 시험 상한보다 길다.
  test.setTimeout(WORKER_EVALUATION_TIMEOUT_MS + 60_000);
  const { accountName, accountPassword } = deployment();
  const headers = {
    Cookie: await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword),
  };
  const requestText = "worker-e2e";
  // 항목에는 검사가 하나는 있어야 저장되고, 검색 근거를 적으면 읽는 법도 적어야 한다. echo 는 도구를 부르지 않아 검색은
  // 빗나가지만 시도의 실패는 아니다.
  const created = await request.post(`${ADMIN_ORIGIN}/api/evaluation-sets`, {
    headers,
    data: {
      name: `e2e-${randomBytes(4).toString("hex")}`,
      settings: {
        reading: {
          tool: "search",
          document: "document",
          text: "text",
          title: "title",
          source_line: "{제목}",
        },
      },
      items: [
        { id: "one", request: requestText, evidence: [{ document: "a.docx", passage: "근거" }] },
      ],
    },
  });
  expect(created.status()).toBe(201);
  // 평가에 적는 모델이 새 모델 플러그인이라, 이미지의 플러그인 볼륨에 그 플러그인이 실린 것도 함께 본다.
  const setId = textOf(await created.json(), "id");
  const { evaluationId, read } = await finishedEvaluation(request, headers, setId);
  expect(fieldOf(await read(`evaluations/${evaluationId}`), "worker_running")).toBe(true);
  const attempt = firstOf(
    firstOf(await read(`evaluations/${evaluationId}/items`), "items"),
    "attempts",
  );
  expect(fieldOf(attempt, "failure_cause"), JSON.stringify(attempt)).toBeNull();
  const runId = textOf(attempt, "run_id");

  // worker 가 만든 폴더의 실행 기록을 serve 가 읽는다.
  const folder = `${EVALUATION_TRACES}/${evaluationId}`;
  const owner = await compose().inService("serve", ["stat", "-c", "%u:%g", folder]);
  expect(owner.trim()).toBe("10001:10001");
  const trace = await compose().inService("serve", ["cat", `${folder}/${runId}.jsonl`]);
  expect(trace).toContain(`chars:${String(requestText.length)}`);

  // 평가를 지우면 serve 가 worker 가 만든 폴더를 지운다. 폴더가 있었다는 것은 바로 위에서 읽었다.
  const removed = await request.delete(`${ADMIN_ORIGIN}/api/evaluations/${evaluationId}`, {
    headers,
  });
  expect(removed.status(), await removed.text()).toBe(204);
  const left = await compose().inService("serve", [
    "sh",
    "-c",
    `test -e ${folder} && echo present || echo absent`,
  ]);
  expect(left.trim()).toBe("absent");

  // serve 가 만든 폴더를 worker 가 읽는다(복원은 serve 이미지가 기록 폴더를 다시 만든다).
  const made = `${EVALUATION_TRACES}/e2e-made-by-serve`;
  await compose().inService("serve", [
    "sh",
    "-c",
    `mkdir ${made} && echo written-by-serve > ${made}/f`,
  ]);
  const seen = await compose().inService("worker", ["cat", `${made}/f`]);
  expect(seen.trim()).toBe("written-by-serve");
  await compose().inService("worker", ["sh", "-c", `echo again >> ${made}/f`]);
  await compose().inService("serve", ["rm", "-r", made]);
});

test("묶음에 든 계산 평가 세트를 올려 픽스처 에이전트로 돌리면 모델 키 없이 평가가 끝남이 되고 결과가 읽힌다", async ({
  request,
}) => {
  test.setTimeout(WORKER_EVALUATION_TIMEOUT_MS + 60_000);
  const { dir, accountName, accountPassword } = deployment();
  const headers = {
    Cookie: await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword),
  };
  // 명세의 파일을 올리는 길 그대로, 파일의 글을 검사 경로로 보내고 읽어 낸 설정과 항목으로 세트를 만든다.
  const text = readFileSync(join(dir, "evaluation-sets", "calc-tools.jsonl"), "utf-8");
  const checked = await request.post(`${ADMIN_ORIGIN}/api/evaluation-sets/check`, {
    headers,
    data: { text },
  });
  expect(checked.status(), await checked.text()).toBe(200);
  const file: unknown = await checked.json();
  expect(fieldOf(file, "problems")).toEqual([]);
  const created = await request.post(`${ADMIN_ORIGIN}/api/evaluation-sets`, {
    headers,
    data: {
      name: `e2e-calc-${randomBytes(4).toString("hex")}`,
      settings: fieldOf(file, "settings"),
      items: fieldOf(file, "items"),
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  // 픽스처 에이전트는 모델을 부르지 않는다. 도구를 부르지 않아 검사는 틀리지만 여기서는 보지 않는다.
  const setId = textOf(await created.json(), "id");
  const { evaluationId, read } = await finishedEvaluation(request, headers, setId);
  const items = await read(`evaluations/${evaluationId}/items`);
  expect(fieldOf(items, "counts"), JSON.stringify(items)).toMatchObject({
    all: 12,
    finished: 12,
    failed: 0,
  });
});

test("serve 이미지는 볼륨에 가려지지 않는 둘째 자리에 예시 플러그인을 root 소유로 둔다", async () => {
  const listed = await compose().inService("serve", ["ls", "/usr/share/agent-os/plugins/agents"]);
  expect(listed.split("\n").map((line) => line.trim())).toContain("calc");
  const owner = await compose().inService("serve", [
    "stat",
    "-c",
    "%u:%g",
    "/usr/share/agent-os/plugins",
  ]);
  expect(owner.trim()).toBe("0:0");
});

test("관리 화면의 중계가 로그인 쿠키로 플러그인을 켜고 쿠키 없이는 401 이다", async ({
  request,
}) => {
  const { accountName, accountPassword } = deployment();
  const url = `${ADMIN_ORIGIN}/api/plugins/skill/cite-sources/enabled`;

  // https 주소의 요청 컨텍스트는 로그인 쿠키를 저장하므로, 쿠키 없는 요청은 로그인하기 전에 보낸다.
  const without = await request.put(url, { data: { enabled: false } });
  expect(without.status()).toBe(401);

  // 준비가 서버 명령으로 만든 계정으로 같은 중계에서 로그인하고, 받은 쿠키를 Cookie 머리로 직접 싣는다.
  const headers = {
    Cookie: await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword),
  };
  // 이미 켜진 플러그인을 켜는 요청은 쓰기 없이 204 라 볼륨 쓰기를 지나지 않는다. 끈 뒤 다시 켜서 두 번 모두 쓰기를 거치게 한다.
  const disabled = await request.put(url, { headers, data: { enabled: false } });
  expect(disabled.status()).toBe(204);
  const enabled = await request.put(url, { headers, data: { enabled: true } });
  expect(enabled.status()).toBe(204);
});

test("네트워크 없는 MCP 실행: 계산 에이전트의 실행이 도구 연결이 아니라 모델 호출에서 끝난다", async ({
  request,
}) => {
  test.skip(
    process.env[LLM_ENV] === "1",
    "실제 모델 모드에서는 calc.llm.ts 가 같은 길을 실제 모델로 지난다",
  );
  // 이 배치의 serve 는 네트워크에 붙어 있어(프록시가 닿아야 한다) 인터넷이 있는 CI 에서는 npx 로 내려받는 서버도 떴을 것이다.
  // 그래서 "네트워크가 필요 없다"는 것을 실행 결과가 아니라 구성으로 본다. 예시 MCP 서버는 이미지에 든 실행 파일이고 npx 가
  // 아니다. 네트워크 없이 `docker run` 으로 같은 길을 지나는 것은 티켓 07 이 손으로 봤다.
  const manifest = await compose().inService("serve", [
    "sh",
    "-c",
    "command -v mcp-server-everything && cat /app/plugins/mcp/everything/plugin.toml",
  ]);
  expect(manifest).toContain('command = "mcp-server-everything"');
  const response = await request.post(`${ORIGIN}/end-user/runs`, {
    headers: { Authorization: `Bearer ${signedDirectToken(deployment().dir)}` },
    data: { agent: CALC_AGENT, request: "2 더하기 3은?" },
    timeout: 90_000,
  });
  expect(response.status()).toBe(200);
  const body = await response.text();
  // 모델 키가 없어 모델 호출에서 실패한다. MCP 서버가 네트워크 없이 뜨지 못했다면 원인이 tool_connection 이다.
  expect(body).toContain('"type":"failed"');
  expect(body).toContain('"cause":"model_call"');
  expect(body).not.toContain("tool_connection");
});

test("루프백이 아닌 주소에 묶으려는 serve 는 예외 환경 변수 없이는 시작하지 않는다", async () => {
  const image = await serveImage();
  const outcome = await run(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      "none",
      image,
      "agent-os",
      "serve",
      "--plugins-root",
      "/app/plugins",
      "--traces",
      "/tmp/traces",
      "--backups",
      "/tmp/backups",
      "--host",
      "0.0.0.0",
    ],
    { timeoutMs: 120_000 },
  );
  expect(outcome.code).not.toBe(0);
  expect(outcome.code).not.toBeNull();
  expect(outcome.stderr).toContain("--host");
});

test("루프백이 아닌 주소에 묶으려는 위젯 관리 서버는 예외 환경 변수 없이는 시작하지 않는다", async () => {
  const image = await imageOf("widget-admin");
  const outcome = await run(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      "none",
      // 연결 문자열과 Agent OS 주소가 있어야 멈춘 까닭이 주소 판정 하나로 좁혀진다(없으면 변수 진단도 함께 찍는다). 접속은 시도하지 않는다.
      "--env",
      "WIDGET_ADMIN_DATABASE_URL=postgresql://unused:unused@127.0.0.1:5432/unused",
      "--env",
      "WIDGET_ADMIN_AGENT_OS_URL=http://unused:8000",
      image,
      "widget-admin",
      "serve",
      "--backups",
      "/tmp/backups",
      "--host",
      "0.0.0.0",
    ],
    { timeoutMs: 120_000 },
  );
  expect(outcome.code).not.toBe(0);
  expect(outcome.code).not.toBeNull();
  expect(outcome.stderr).toContain("--host");
});

function serveImage(): Promise<string> {
  return imageOf("serve");
}

/** 짓기 대상(`serve`, `widget-admin` 등)의 이미지 이름을 compose 가 쓰는 이미지 목록에서 찾는다. */
async function imageOf(target: string): Promise<string> {
  const printed = await compose().call(["config", "--images"], 60_000);
  const marker = `/${await repositoryName(target)}:`;
  const image = printed.stdout.split("\n").find((line) => line.trim().includes(marker));
  if (image === undefined) {
    throw new Error(`compose config --images 에 ${target} 이미지가 없다:\n${printed.stdout}`);
  }
  return image.trim();
}

/** `docker inspect --format` 의 출력 하나. 템플릿은 호출하는 쪽이 정한다. */
async function inspect(container: string, format: string): Promise<string> {
  const printed = await succeed("docker", ["inspect", "--format", format, container], {
    timeoutMs: 60_000,
  });
  return printed.trim();
}

/** 위젯 서비스의 컨테이너 이름 하나. 없거나 둘 이상이면 던진다. */
async function widgetContainer(): Promise<string> {
  const widgets = await containersOf("widget");
  const [only] = widgets;
  if (only === undefined || widgets.length !== 1) {
    throw new Error(`위젯 컨테이너가 하나여야 한다: ${JSON.stringify(widgets)}`);
  }
  return only.name;
}

const WIDGET_VALUES_URL = `${ORIGIN}/widget/runtime.json`;
const WRITABLE_FOLDER = "/run/agent-os-widget";

test("위젯은 이미지에 지어 둔 빌드로 읽기 전용 루트에서 빌드 없이 뜨고 쓰는 곳은 메모리 폴더 하나다", async () => {
  const widgets = await containersOf("widget");
  expect(widgets.map(({ state, health }) => [state, health])).toEqual([["running", "healthy"]]);
  const name = await widgetContainer();

  expect(await inspect(name, "{{.HostConfig.ReadonlyRootfs}}")).toBe("true");
  expect(JSON.parse(await inspect(name, "{{json .HostConfig.Tmpfs}}"))).toEqual({
    [WRITABLE_FOLDER]: "uid=10001,gid=10001,mode=0700",
  });
  // 시작 유예는 다른 컨테이너와 같은 30초다(compose 의 공통 확인 설정). 지금까지 위젯만 300초였다.
  const health: unknown = JSON.parse(await inspect(name, "{{json .Config.Healthcheck}}"));
  expect(health).toMatchObject({ StartPeriod: 30_000_000_000 });

  // 쓰는 곳은 메모리 폴더 하나다. 앱 폴더는 쓰지 못하고, 그 폴더에는 시작 래퍼가 쓴 파일 둘이 든다.
  const writable = await compose().inService("widget", [
    "sh",
    "-c",
    `touch ${WRITABLE_FOLDER}/probe && rm ${WRITABLE_FOLDER}/probe && echo writable`,
  ]);
  expect(writable.trim()).toBe("writable");
  const elsewhere = await compose().inService("widget", [
    "sh",
    "-c",
    "touch /app/web/apps/widget/probe 2>/dev/null && echo writable || echo readonly",
  ]);
  expect(elsewhere.trim()).toBe("readonly");
  const written = await compose().inService("widget", ["ls", WRITABLE_FOLDER]);
  expect(written.split("\n").filter((line) => line !== "")).toEqual([
    "routes-manifest.json",
    "runtime.json",
  ]);

  // 시험 쪽 도구는 이미지에 없다. pnpm 이 Next 의 선택 피어 의존성으로 끌어오는 playwright 도 지워 둔다.
  const installed = await compose().inService("widget", ["ls", "/app/web/node_modules/.pnpm"]);
  expect(
    installed
      .split("\n")
      .filter((entry) => /^@?playwright|^vitest|^vite@|^typescript@/.test(entry)),
  ).toEqual([]);

  // 뜰 때 빌드하지 않고 받은 값을 한 줄로 알린다.
  const logs = await compose().ensure(["logs", "--no-color", "widget"], 60_000);
  expect(logs).toContain("위젯이 받은 값: 허용 출처 ");
  expect(logs).not.toContain("optimized production build");
});

test("허용 출처의 페이지만 위젯 페이지를 품고 다른 출처의 페이지는 품지 못한다", async ({
  page,
  request,
}) => {
  // 사이트 파일에 적은 출처가 응답 머리에 실린다. 빌드는 사이트 파일 없이 했고 이 값은 뜰 때 받은 것이다.
  const shell = await request.get(`${ORIGIN}/widget`);
  expect(shell.status()).toBe(200);
  expect(shell.headers()["content-security-policy"]).toBe(`frame-ancestors ${ORIGIN}`);

  const embedder = (origin: string): string => `${origin}/embed-check`;
  const html = `<!doctype html><title>embed</title><iframe src="${ORIGIN}/widget"></iframe>`;
  for (const origin of [ORIGIN, "https://other.example"]) {
    await page.route(embedder(origin), (route) =>
      route.fulfill({ contentType: "text/html", body: html }),
    );
  }

  // 같은 출처에서 품으면 위젯 페이지가 그대로 뜬다.
  await page.goto(embedder(ORIGIN));
  await expect
    .poll(() => page.frames().map((frame) => frame.url()))
    .toEqual([embedder(ORIGIN), `${ORIGIN}/widget`]);

  // 다른 출처에서 품으면 위젯 페이지는 위에서 본 응답 머리 그대로 답하고, 브라우저가 그 머리를 읽어 틀을 오류 페이지로 막는다.
  // 같은 주소의 응답은 브라우저가 앞서 받은 것을 다시 쓸 수 있어 응답이 왔는지는 기다리지 않고 틀의 주소만 본다.
  await page.goto(embedder("https://other.example"));
  await expect
    .poll(() => page.frames().map((frame) => frame.url()))
    .toEqual([embedder("https://other.example"), "chrome-error://chromewebdata/"]);
});

const CHANGED_REQUEST_CHARS = 1_234;

// 배포 안내가 운영자에게 주는 명령(deploy/standalone/README.md 의 "사이트 파일이나 위젯 테스트 페이지 설정을 고쳤을 때")이다.
const GUIDE_RESTART = ["restart", "serve", "widget", "portal"];

test("사이트 파일의 요청 글자 수 상한을 고치고 안내의 명령으로 다시 띄우면 값 파일과 입력창이 새 상한을 따른다", async ({
  browser,
  context,
  page,
  request,
}, testInfo) => {
  test.setTimeout(RESTART_TIMEOUT_MS);
  // 다시 띄우는 동안 serve 가 로그인에 답하지 못하므로 로그인은 다시 띄우기 전에 한 번만 하고 쿠키를 재사용한다.
  const operatorHeader = await operatorCookieHeader(request);
  await addOperatorCookies(context, operatorHeader);
  const siteFile = join(deployment().dir, "site", "sites.toml");
  const original = readFileSync(siteFile, "utf-8");
  const over = `${CHANGED_REQUEST_CHARS.toLocaleString("en-US")}자를 넘었습니다`;
  const acknowledge = async (opened: typeof page): Promise<void> => {
    await opened
      .getByRole("dialog", { name: COVER_TITLE })
      .getByRole("button", { name: ACKNOWLEDGE })
      .click();
  };

  // 고치기 전에 열어 둔 화면. 값은 화면이 열릴 때 받으므로 다시 띄운 뒤에도 옛 상한을 쓴다.
  await page.goto(`${ORIGIN}/portal/`);
  await acknowledge(page);
  const openedField = page.getByRole("textbox", { name: "질문" });

  /** 프록시를 거쳐 값 파일의 상한을 읽는다. 응답하지 않거나 값이 없으면 `null` 이다. */
  const requestChars = async (): Promise<unknown> => {
    try {
      const response = await request.get(WIDGET_VALUES_URL, { timeout: 5_000 });
      if (response.status() !== 200) {
        return null;
      }
      const body: unknown = await response.json();
      return typeof body === "object" && body !== null && "requestChars" in body
        ? body.requestChars
        : null;
    } catch {
      return null;
    }
  };
  expect(await requestChars()).toBe(20_000);

  const samples: { at: number; ok: boolean }[] = [];
  // 함수 안에서 바뀌는 값이라 TypeScript 가 늘 참으로 읽지 않도록 객체의 속성으로 둔다. 실패해도 아래 finally 가 멈춘다.
  const sampling = { active: false };
  let sampler: Promise<void> | undefined;
  try {
    // `[sites.limits]` 는 파일의 마지막 사이트에 붙는다. 위젯은 사이트 파일의 상한 가운데 가장 작은 값을 받는다.
    writeFileSync(
      siteFile,
      `${original}\n[sites.limits]\nrequest_chars = ${String(CHANGED_REQUEST_CHARS)}\n`,
    );

    sampling.active = true;
    sampler = (async () => {
      while (sampling.active) {
        const at = Date.now();
        let ok = false;
        try {
          ok = (await request.get(WIDGET_VALUES_URL, { timeout: 5_000 })).status() === 200;
        } catch {
          ok = false;
        }
        samples.push({ at, ok });
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    })();
    const started = Date.now();
    await compose().ensure(GUIDE_RESTART, 120_000);
    await expect
      .poll(requestChars, { timeout: 60_000, message: "다시 띄운 위젯이 새 상한을 내지 않았다" })
      .toBe(CHANGED_REQUEST_CHARS);
    const finished = Date.now();
    sampling.active = false;
    await sampler;

    // 프록시를 거쳐 재 본 시간. 위젯이 응답하지 않아 502 나 연결 실패를 받은 구간과 명령이 끝나기까지의 시간이다.
    const failed = samples.filter((sample) => !sample.ok);
    const firstFailure = failed[0]?.at;
    const lastFailure = failed.at(-1)?.at;
    const outageMs =
      firstFailure === undefined || lastFailure === undefined
        ? 0
        : (samples.find((sample) => sample.ok && sample.at > lastFailure)?.at ?? finished) -
          firstFailure;
    const message = `안내의 명령으로 다시 띄운 시간: 명령과 위젯의 새 값까지 ${String(finished - started)}ms, 프록시에서 위젯이 응답하지 않은 구간 ${String(outageMs)}ms`;
    testInfo.annotations.push({ type: "위젯 다시 띄우기", description: message });
    console.info(message);

    // 이미 열어 둔 화면은 옛 상한 그대로다. 새로 열어야 새 값을 받는다.
    await openedField.fill("a".repeat(CHANGED_REQUEST_CHARS + 1));
    await expect(page.getByText(over)).toHaveCount(0);

    const fresh = await browser.newContext({ ignoreHTTPSErrors: true });
    try {
      // 다시 띄운 serve 가 로그인에 다시 답해야 위젯 테스트 페이지가 들어온 사람을 알아본다.
      await expect
        .poll(
          async () =>
            (
              await request.get(`${ORIGIN}/portal/me`, {
                headers: { Cookie: operatorHeader },
                timeout: 5_000,
              })
            ).status(),
          {
            timeout: 60_000,
            message: "다시 띄운 뒤 위젯 테스트 페이지가 들어온 사람을 알아보지 못했다",
          },
        )
        .toBe(200);
      await addOperatorCookies(fresh, operatorHeader);
      const reopened = await fresh.newPage();
      await reopened.goto(`${ORIGIN}/portal/`);
      await acknowledge(reopened);
      const field = reopened.getByRole("textbox", { name: "질문" });
      await field.fill("a".repeat(CHANGED_REQUEST_CHARS + 1));
      await expect(reopened.getByText(over)).toBeVisible();
      await expect(reopened.getByRole("button", { name: "보내기" })).toBeDisabled();
      await field.fill("a".repeat(CHANGED_REQUEST_CHARS));
      await expect(reopened.getByText(over)).toHaveCount(0);
      await expect(reopened.getByRole("button", { name: "보내기" })).toBeEnabled();
    } finally {
      await fresh.close();
    }
  } finally {
    // 앞이 던져도 표본을 뽑는 반복이 남아 돌지 않게 먼저 멈춘다.
    sampling.active = false;
    await sampler;
    // 뒤의 사례가 처음 띄운 상한을 만나도록 되돌린다.
    writeFileSync(siteFile, original);
    await compose().ensure(GUIDE_RESTART, 120_000);
    await expect
      .poll(requestChars, { timeout: 60_000, message: "되돌린 위젯이 처음 상한을 내지 않았다" })
      .toBe(20_000);
  }
});

test("지은 이미지에서 시작 래퍼 없이 Next 만 부르면 응답 머리 목록의 사본을 열지 못해 종료 1로 끝난다", async () => {
  const image = await imageOf("widget");
  // 제한 시간에 걸려 docker 클라이언트가 죽으면 `--rm` 이 컨테이너를 지우지 못할 수 있어, 이름을 주고 끝에 지운다.
  const name = `agent-os-e2e-bare-next-${randomBytes(4).toString("hex")}`;
  try {
    const outcome = await run(
      "docker",
      [
        "run",
        "--rm",
        "--name",
        name,
        "--network",
        "none",
        image,
        "sh",
        "-c",
        "exec node_modules/.bin/next start --hostname 127.0.0.1 --port 3000",
      ],
      { timeoutMs: 120_000 },
    );
    expect(outcome.timedOut, "끝나지 않고 제한 시간을 넘겼다").toBe(false);
    // 종료 코드만 보면 이미지가 없거나 docker 가 실패한 것도 지나간다. Next 가 응답 머리 목록의 사본을 열지 못해 끝난 것을 본다.
    expect(outcome.code, outcome.stderr).toBe(1);
    const output = `${outcome.stdout}\n${outcome.stderr}`;
    expect(output).toContain("ENOENT");
    expect(output).toContain(".next/routes-manifest.json");
  } finally {
    await run("docker", ["rm", "--force", name], { timeoutMs: 30_000 });
  }
});

test("데이터베이스에 넣어 둔 줄은 docker compose down 과 up 뒤에도 남고 serve 가 다시 정상이다", async () => {
  test.setTimeout(RESTART_TIMEOUT_MS);
  // 판 기록 표만 보면 데이터가 사라져도 migrate 가 같은 줄을 다시 만들어 지나간다. migrate 가 모르는 표에 무작위 값을 넣는다.
  const value = randomBytes(16).toString("hex");
  await psql(
    `CREATE TABLE e2e_kept (value text NOT NULL); INSERT INTO e2e_kept (value) VALUES ('${value}');`,
  );
  // 이 시험만 --grep 으로 돌려도 위젯 쪽에 남을 설정이 있도록 여기서도 넣는다(이미 있으면 그대로 둔다).
  await insertWidgetSite();

  // 볼륨은 남긴다(`--volumes` 없음). 운영자가 판을 바꾸거나 다시 띄울 때 치는 꼴이다.
  await compose().ensure(["down", "--timeout", "10"], 2 * 60_000);
  await compose().ensure(
    ["up", "--detach", "--wait", "--wait-timeout", String(UP_WAIT_SECONDS)],
    (UP_WAIT_SECONDS + 60) * 1000,
  );

  const serve = await containersOf("serve");
  expect(serve.map(({ state, health }) => [state, health])).toEqual([["running", "healthy"]]);
  // worker 는 상태 확인이 없어 도는지만 본다.
  const worker = await containersOf("worker");
  expect(worker.map(({ state }) => state)).toEqual(["running"]);
  expect((await psql("SELECT value FROM e2e_kept")).trim()).toBe(value);
  const logs = await compose().ensure(["logs", "--no-color", "migrate"], 60_000);
  expect(logs).toContain(`표가 이미 마지막 판(${productRevision()})입니다.`);

  // 위젯 쪽도 같다. 위젯 쪽 볼륨에 든 설정이 남고 위젯 관리 서버가 다시 정상이며 프록시가 같은 값을 낸다.
  const widget = await containersOf("widget-admin");
  expect(widget.map(({ state, health }) => [state, health])).toEqual([["running", "healthy"]]);
  expectWidgetSettings(await rawGet(`/widget-settings/${WIDGET_SITE}`));
  const widgetLogs = await compose().ensure(["logs", "--no-color", "widget-admin-migrate"], 60_000);
  expect(widgetLogs).toContain(`표가 이미 마지막 판(${productRevision(WIDGET_VERSIONS)})입니다.`);
});

test("백엔드 하나를 다시 만들어도 프록시가 새 주소를 따라 15초 안에 다시 200 을 낸다", async ({
  request,
}) => {
  const before = await request.get(`${ORIGIN}/portal/health`);
  expect(before.status()).toBe(200);

  await compose().ensure(["up", "--detach", "--force-recreate", "--no-deps", "portal"], 120_000);

  const started = Date.now();
  let status = 0;
  // 요청마다 남은 시간만큼만 기다려, 느리게 온 200 이 기한을 넘겨 통과하지 못하게 한다.
  while (Date.now() - started < RECOVER_MS) {
    try {
      const remaining = Math.max(1_000, RECOVER_MS - (Date.now() - started));
      status = (await request.get(`${ORIGIN}/portal/health`, { timeout: remaining })).status();
    } catch {
      status = 0;
    }
    if (status === 200) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  expect(status, `${String(RECOVER_MS)}ms 안에 200 으로 돌아오지 않았다`).toBe(200);
  expect(Date.now() - started, `200 이 ${String(RECOVER_MS)}ms 를 넘겨 도착했다`).toBeLessThan(
    RECOVER_MS + 1_000,
  );
});

// 프록시의 바깥 DNS 를 끊는 덧씌움. 아직 없는 이름을 물으면 Docker 의 내장 DNS 가 `Server failure` 를 돌려준다.
const DEAD_DNS_OVERLAY = join(dirname(import.meta.dirname), "compose.dead-dns.yaml");

test("프록시가 serve 를 못 찾고 시작해도 serve 가 건강해지면 15초 안에 최종 사용자 길이 열린다", async ({
  request,
}) => {
  test.setTimeout(RESTART_TIMEOUT_MS);
  const upServe = [
    "up",
    "--detach",
    "--no-deps",
    "--wait",
    "--wait-timeout",
    String(UP_WAIT_SECONDS),
    "serve",
  ];
  const serveTimeoutMs = (UP_WAIT_SECONDS + 60) * 1000;
  try {
    // serve 가 없는 채로 프록시를 다시 만든다. 프록시가 시작할 때 serve 이름을 물으면 내장 DNS 가 `Server failure` 를 돌려준다.
    // 출시 PR 의 CI 에서는 serve 가 postgres 와 migrate 를 기다리느라 프록시보다 늦게 떠서 같은 일이 났다.
    await compose().ensure(["rm", "--stop", "--force", "serve"], 2 * 60_000);
    await compose().ensure(["up", "--detach", "--force-recreate", "--no-deps", "proxy"], 120_000, [
      DEAD_DNS_OVERLAY,
    ]);

    // 시험이 만들려던 상황이 맞는지 serve 를 올리기 전에 본다. 프록시가 시작할 때 serve 이름을 못 풀었어야 한다.
    // serve 가 먼저 DNS 에 올라 첫 질의가 성공하면 이 시험이 보려는 상황이 아니므로, 여기서 크게 실패한다.
    await expect
      .poll(async () => await compose().ensure(["logs", "--no-color", "proxy"], 60_000), {
        message: "프록시가 serve 이름을 못 푼 줄이 로그에 찍히지 않았다",
        timeout: 15_000,
      })
      .toContain("serve could not be resolved (2: Server failure)");
    await compose().ensure(upServe, serveTimeoutMs);

    const started = Date.now();
    let status = 0;
    while (Date.now() - started < RECOVER_MS) {
      try {
        const remaining = Math.max(1_000, RECOVER_MS - (Date.now() - started));
        status = (await request.post(`${ORIGIN}/end-user/runs`, { timeout: remaining })).status();
      } catch {
        status = 0;
      }
      // 토큰 없는 요청이라 serve 가 거절하는 것이 맞다. 프록시가 serve 에 닿았다는 것만 본다(닿지 못하면 502 다).
      if (status !== 0 && status < 500) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    // 아래 finally 가 프록시를 다시 만들면 이 프록시의 로그가 사라지므로, 실패 메시지에 지금 끝부분을 싣는다.
    const proxyTail = (
      await compose().ensure(
        ["logs", "--no-color", "--timestamps", "--tail", "15", "proxy"],
        60_000,
      )
    ).trim();
    expect(
      status,
      `serve 가 건강해진 뒤 ${String(RECOVER_MS)}ms 안에 프록시가 길을 열지 않았다. 프록시 로그의 끝:\n${proxyTail}`,
    ).toBeLessThan(500);
    expect(status, "프록시가 응답하지 않았다").not.toBe(0);
  } finally {
    // 뒤의 사례가 평소 프록시를 지나도록 되돌린다. 프록시는 serve 없이도 다시 만들 수 있으므로(--no-deps) 먼저 죽은 DNS
    // 덧씌움 없이 되돌린다. serve 가 건강해지지 않아 올리기를 오래 기다려도 시험 제한 시간 때문에 이 복원이 밀리지 않고,
    // 안 그러면 뒤의 사례가 모두 연쇄로 실패한다. 앞에서 실패해 serve 가 없을 수 있으므로 그 뒤에 serve 를 올린다.
    try {
      await compose().ensure(["up", "--detach", "--force-recreate", "--no-deps", "proxy"], 120_000);
    } finally {
      await compose().ensure(upServe, serveTimeoutMs);
    }
  }
});

test("토큰 끝점은 짧은 시간에 요청이 몰리면 429 를 내고 앞선 요청은 막지 않는다", async ({
  request,
}) => {
  const url = `${ORIGIN}/portal/sites/${PREVIEW_SITE}/token`;
  // 토큰 끝점은 들어온 브라우저에만 답하므로 운영자 로그인 쿠키를 머리로 싣는다. 429 는 프록시가 앱 앞에서 내 로그인과 무관하다.
  const headers = { Cookie: await operatorCookieHeader(request) };
  const statuses: number[] = [];
  let firstBody = "";
  for (let sent = 0; sent < 60; sent += 1) {
    const response = await request.post(url, { headers });
    statuses.push(response.status());
    if (sent === 0) firstBody = await response.text();
  }
  // 확인 전의 요청이라 막히지 않은 쪽은 200 으로 "고지 확인이 필요하다"는 답을 받는다. 앞쪽은 상한 안이라 429 가 아니고
  // 뒤쪽은 상한을 넘어 429 다.
  expect(statuses[0]).toBe(200);
  expect(firstBody).toContain('"status":"notice-required"');
  expect(firstBody).not.toContain("token");
  expect(statuses).toContain(429);
});
