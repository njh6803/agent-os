// e2e 의 준비가 진짜 위젯 관리 서버(`widget-admin serve`)와 그 데이터베이스를 띄우는 길(widget-login-state 티켓 03).
// 위젯이 `GET /widget-settings/{site}` 로 받는 위젯 설정을 이 서버가 표 `sites` 에서 읽어 준다. 시험이 사이트를 넣는 길은 둘이다.
// 위젯 설정만 필요한 시험은 줄 하나를 데이터베이스에 직접 넣고(`insertSite`), 위젯 테스트 페이지에 담는 사이트는 운영자의 저장
// 경로로 등록한다(`saveSite`. 담는 칸 둘의 검사와 위젯 테스트 페이지가 받는 길을 함께 지난다). 로그인을 받는 사이트가 고를 로그인
// 서버도 저장 경로로 등록한다(`saveLoginServer`. 비밀 값의 암호화를 위젯 테스트 페이지 서버에 맡기므로 그 서버가 떠 있어야 한다).
//
// - 데이터베이스는 `serve` 의 것과 따로 만든다. 접두가 `widget_admin` 이고 테스트 컨테이너에 만들어 `widget-admin migrate` 로
//   표를 올린다. 주소는 환경 변수 `WIDGET_ADMIN_DATABASE_URL` 로만 준다. 부모의 환경에 같은 변수가 있어도 이 값으로 덮는다.
//   거둘 때 지운다(`createDatabase`).
// - 서버는 포트 0 으로 띄우고 로그의 주소를 읽는다. 위젯 e2e 가 같은 출처의 중계로 `/widget-settings/` 아래를 이 주소에
//   넘긴다(`relay.ts`).

import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDatabase, succeed } from "./database.ts";
import type { LoginCookie } from "./operator.ts";
import { until } from "./process.ts";
import type { Stack } from "./stack.ts";

/** 위젯 관리 서버의 데이터베이스 이름의 접두. 도구가 `<접두>_e2e_<32자>` 로 짓는다. */
export const WIDGET_ADMIN_DATABASE_PREFIX = "widget_admin";
/** 위젯 관리 서버가 주소를 읽는 환경 변수. */
export const WIDGET_ADMIN_DATABASE_URL_ENV = "WIDGET_ADMIN_DATABASE_URL";
/** 위젯 관리 서버가 운영자의 로그인을 확인하러 부를 Agent OS 서버의 주소를 읽는 환경 변수. */
export const WIDGET_ADMIN_AGENT_OS_URL_ENV = "WIDGET_ADMIN_AGENT_OS_URL";
/** 위젯 관리 서버가 사이트가 열리는지 물으러 부를 위젯 테스트 페이지 서버의 주소를 읽는 환경 변수. 없어도 뜬다. */
export const WIDGET_ADMIN_PORTAL_URL_ENV = "WIDGET_ADMIN_PORTAL_URL";

const LISTENING = /Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/;
/** 표 `sites` 의 칸 이름. 소문자와 밑줄뿐이다. 글자 하나라도 다르면 SQL 에 싣지 않는다. */
const COLUMN = /^[a-z][a-z_]*$/;

export interface WidgetAdmin {
  /** 서버의 주소(`http://127.0.0.1:<포트>`). */
  readonly url: string;
  /** 서버가 닿는 데이터베이스의 주소. 시험이 줄을 넣을 때 쓴다. */
  readonly databaseUrl: string;
}

/**
 * 데이터베이스를 만들어 표를 올리고 서버를 띄워 서는 것을 기다린다. `agentOsUrl` 은 먼저 뜬 Agent OS 서버의 주소이고,
 * 위젯 관리 서버는 이 주소가 없으면 뜨지 않는다. `name` 은 프로세스와 백업 폴더의 이름이고, 한 묶음에 서버를 여럿 띄울 때 가른다.
 * `portalUrl` 은 사이트가 열리는지 물으러 부를 위젯 테스트 페이지 서버의 주소다. 주지 않으면 비워서 묻지 않는다.
 */
export async function startWidgetAdmin(
  stack: Stack,
  python: string,
  agentOsUrl: string,
  name = "widget-admin",
  portalUrl?: string,
): Promise<WidgetAdmin> {
  const databaseUrl = createDatabase(stack, python, WIDGET_ADMIN_DATABASE_PREFIX);
  // 서버와 같은 길로 표를 올린다. 작업 폴더는 임시 폴더의 루트다.
  succeed(
    python,
    ["-m", "widget_admin.main", "migrate"],
    tmpdir(),
    { [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl },
    "표를 올리지 못했다",
  );
  const serve = stack.launch(
    name,
    python,
    // 서버는 백업 폴더의 `.server.lock` 을 쥔다. 묶음마다 자기 폴더를 써야 나란히 도는 세션의 서버와 다투지 않고, 한 묶음이
    // 서버를 여럿 띄우면(`name` 으로 가른다) 서버마다 자기 폴더를 쓴다.
    [
      "-m",
      "widget_admin.main",
      "serve",
      "--port",
      "0",
      "--backups",
      join(stack.work, `${name}-backups`),
    ],
    tmpdir(),
    {
      ...process.env,
      PYTHONUTF8: "1",
      [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl,
      [WIDGET_ADMIN_AGENT_OS_URL_ENV]: agentOsUrl,
      // 주소를 주지 않은 묶음의 위젯 관리 서버는 위젯 테스트 페이지 서버에 묻지 않는다. 부모의 환경에 같은 변수가 있어도 비운다.
      [WIDGET_ADMIN_PORTAL_URL_ENV]: portalUrl,
    },
  );
  const url = await until(
    serve,
    "위젯 관리 서버가 서지 않았다",
    () => LISTENING.exec(serve.output())?.[1] ?? null,
  );
  return { url, databaseUrl };
}

/** 저장 경로로 사이트를 등록할 때 시험이 정하는 값. 정하지 않은 칸은 위젯 관리 화면의 처음 값(값 없음, 기본 모양)이다. */
export interface SiteSave {
  readonly name: string;
  readonly agent: string;
  readonly heading: string;
  readonly intro?: string;
  readonly theme: string;
  readonly mode?: string;
  readonly noticeFull: string;
  /** 있으면 위젯이 그 주소를 새 창으로 여는 로그인 단추를 그린다. */
  readonly loginUrl?: string;
  readonly logoutUrl?: string;
  /** 위젯이 로그아웃 주소를 부르는 방법. 없으면 창 없이 부른다. */
  readonly logoutMethod?: "background" | "new_window";
  /** 로그인 전 화면의 모양. 없으면 대화 안의 카드다. */
  readonly loginPromptStyle?: "card" | "input_button" | "intro_button";
  /** 있으면 위젯 테스트 페이지에 담는다. 담을 때만 발급자와 신원 확인 방식이 필요하다. */
  readonly portal?: {
    readonly issuer: string;
    readonly assurance: "anonymous" | "login" | "both";
    readonly reportUrl?: string;
    /** 고른 로그인 서버의 이름. 로그인을 받는 사이트가 이 값이 없으면 위젯 테스트 페이지가 닫는다. */
    readonly loginServer?: string;
  };
}

/** `POST /operator/sites` 의 본문. 요청은 이름과 모든 칸을 보내야 하고, 모양 칸은 위젯 관리 서버의 기본값을 쓴다. */
export function siteSaveBody(site: SiteSave): Record<string, unknown> {
  return {
    name: site.name,
    agent: site.agent,
    heading: site.heading,
    intro: site.intro ?? null,
    theme: site.theme,
    mode: site.mode ?? null,
    placeholder: null,
    notice_summary: null,
    notice_full: site.noticeFull,
    login_url: site.loginUrl ?? null,
    login_label: null,
    logout_url: site.logoutUrl ?? null,
    logout_method: site.logoutMethod ?? "background",
    expiry_notice_style: "card",
    tab_title: null,
    contact_url: null,
    example_questions: [],
    example_questions_style: "list",
    hide_mode_switch: false,
    login_prompt_style: site.loginPromptStyle ?? "card",
    notice_full_style: "inline",
    portal_enabled: site.portal !== undefined,
    issuer: site.portal?.issuer ?? null,
    assurance: site.portal?.assurance ?? null,
    login_server: site.portal?.loginServer ?? null,
    report_url: site.portal?.reportUrl ?? null,
  };
}

/** 로그인 쿠키를 `Cookie` 요청 머리의 글로 이어 붙인다. */
export function cookieHeaderOf(cookies: readonly LoginCookie[]): string {
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
}

/** 로그인 서버 항목에서 시험이 정할 수 있는 칸. 정하지 않은 칸은 `loginServerBody` 의 처음 값이다. */
export interface LoginServerSave {
  readonly issuer?: string;
  readonly client_id?: string;
  readonly client_auth?: "basic" | "post";
  readonly subject_claim?: string;
  readonly scopes?: readonly string[];
  readonly session?: "fixed" | "id_token";
  readonly session_minutes?: number;
  readonly logout?: "local" | "login_server";
}

/**
 * `POST /operator/login-servers` 의 본문. 등록 화면이 채우는 처음 값(portal-login-admin 명세 "항목의 칸")이고 회사에서 받는 셋은
 * 시험 값이다. 발급자를 주지 않으면 아무도 답하지 않는 주소이고, 로그인 서버를 실제로 부르는 시험은 발급자를 준다. 비밀 값은
 * 부르는 쪽이 준다.
 */
export function loginServerBody(
  name: string,
  clientSecret: string,
  values: LoginServerSave = {},
): Record<string, unknown> {
  return {
    name,
    method: "oidc",
    issuer: "https://idp.e2e.example",
    client_id: "agent-os-portal",
    client_secret: clientSecret,
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid", "profile"],
    session: "fixed",
    session_minutes: 480,
    logout: "local",
    ...values,
  };
}

/** 위젯 관리 서버의 저장 경로(`POST /operator/sites`)로 사이트를 등록한다. */
export function saveSite(
  widgetAdminUrl: string,
  cookies: readonly LoginCookie[],
  site: SiteSave,
): Promise<void> {
  return register(
    widgetAdminUrl,
    cookies,
    "/operator/sites",
    siteSaveBody(site),
    `사이트 ${site.name}`,
  );
}

/**
 * 위젯 관리 서버의 저장 경로(`POST /operator/login-servers`)로 로그인 서버를 등록한다. 위젯 관리 서버가 위젯 테스트 페이지 서버에
 * 비밀 값의 암호화를 맡기므로, 그 서버가 떠 있고 위젯 관리 서버가 주소를 받았어야 한다(아니면 502).
 */
export function saveLoginServer(
  widgetAdminUrl: string,
  cookies: readonly LoginCookie[],
  name: string,
  clientSecret: string,
  values?: LoginServerSave,
): Promise<void> {
  return register(
    widgetAdminUrl,
    cookies,
    "/operator/login-servers",
    loginServerBody(name, clientSecret, values),
    `로그인 서버 ${name}`,
  );
}

/**
 * 운영자의 로그인 쿠키를 싣고 등록을 부른다. 등록되지 않으면(201 이 아니면) 던진다. 요청은 `Sec-Fetch-Site` 도 `Origin` 도 달지
 * 않아 요청 출처 검사를 지난다. 응답 본문은 오류에 싣지 않는다.
 */
function register(
  widgetAdminUrl: string,
  cookies: readonly LoginCookie[],
  path: string,
  payload: Record<string, unknown>,
  what: string,
): Promise<void> {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const call = request(
      new URL(path, widgetAdminUrl),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Cookie: cookieHeaderOf(cookies),
        },
      },
      (response) => {
        response.resume();
        response.once("error", reject);
        response.on("end", () => {
          if (response.statusCode === 201) {
            resolve();
            return;
          }
          reject(new Error(`${what} 를 등록하지 못했다(${String(response.statusCode)})`));
        });
      },
    );
    call.once("error", reject);
    call.end(body);
  });
}

/**
 * 표 `site_changes` 의 한 줄(바꾼 기록). `changes` 는 칸 이름을 열쇠로 하는 객체다. 등록에서는 값이 있는 칸마다 `{ after }`,
 * 지움에서는 `{ before }` 한 쪽만 있고, 고침에서는 바뀐 칸마다 `{ before, after }` 쌍이다.
 */
export interface SiteChange {
  readonly account: string;
  readonly action: string;
  readonly changes: Readonly<Record<string, unknown>>;
}

/** 그 사이트의 바꾼 기록을 오래된 것부터 JSON 한 줄씩 찍는 파이썬. 사이트 이름은 환경 변수로 받는다. */
const READ_CHANGES = `
import asyncio, json, os, sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

async def main():
    url = os.environ["${WIDGET_ADMIN_DATABASE_URL_ENV}"].replace("postgresql://", "postgresql+asyncpg://", 1)
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.begin() as connection:
            rows = await connection.execute(
                text("SELECT account, action, changes FROM site_changes WHERE site = :site ORDER BY id"),
                {"site": os.environ["E2E_SITE"]},
            )
            for account, action, changes in rows:
                print(json.dumps({"account": account, "action": action, "changes": changes}, ensure_ascii=False))
    finally:
        await engine.dispose()

asyncio.run(main())
`;

/** 위젯 관리 서버의 데이터베이스에서 그 사이트의 바꾼 기록을 오래된 것부터 읽는다. */
export function readSiteChanges(
  python: string,
  databaseUrl: string,
  site: string,
): readonly SiteChange[] {
  const printed = succeed(
    python,
    ["-c", READ_CHANGES],
    tmpdir(),
    { [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl, E2E_SITE: site },
    "바꾼 기록을 읽지 못했다",
  );
  return printed === "" ? [] : printed.split("\n").map((line): SiteChange => parseChange(line));
}

function parseChange(line: string): SiteChange {
  const parsed: unknown = JSON.parse(line);
  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "account" in parsed &&
    typeof parsed.account === "string" &&
    "action" in parsed &&
    typeof parsed.action === "string" &&
    "changes" in parsed &&
    typeof parsed.changes === "object" &&
    parsed.changes !== null &&
    !Array.isArray(parsed.changes)
  ) {
    return {
      account: parsed.account,
      action: parsed.action,
      changes: Object.fromEntries(Object.entries(parsed.changes)),
    };
  }
  throw new Error(`바꾼 기록의 꼴이 기대와 다르다: ${line}`);
}

/** 로그인 서버의 비밀 값이 남으면 안 되는 표들. 바꾼 기록 둘과 항목의 표다. */
export type SecretFreeTable = "login_servers" | "login_server_changes" | "site_changes";

/** 그 표의 모든 줄을 JSON 글 한 줄씩 찍는 파이썬. 표 이름은 위 타입의 글자만 온다. */
const readRowsScript = (table: SecretFreeTable): string => `
import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

async def main():
    url = os.environ["${WIDGET_ADMIN_DATABASE_URL_ENV}"].replace("postgresql://", "postgresql+asyncpg://", 1)
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.begin() as connection:
            rows = await connection.execute(text("SELECT row_to_json(t)::text FROM ${table} AS t"))
            for (row,) in rows:
                print(row)
    finally:
        await engine.dispose()

asyncio.run(main())
`;

/** 위젯 관리 서버의 데이터베이스에서 그 표의 모든 줄을 글로 읽는다. 어느 값이 글자 그대로 남았는지 찾는 데 쓴다. */
export function readRowTexts(
  python: string,
  databaseUrl: string,
  table: SecretFreeTable,
): readonly string[] {
  const printed = succeed(
    python,
    ["-c", readRowsScript(table)],
    tmpdir(),
    { [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl },
    "표의 줄을 읽지 못했다",
  );
  return printed === "" ? [] : printed.split("\n");
}

/** 칸 이름이 표의 것으로 쓸 수 있는 꼴인가. 아니면 던진다. */
export function assertColumns(settings: Readonly<Record<string, unknown>>): void {
  for (const column of Object.keys(settings)) {
    if (!COLUMN.test(column)) {
      throw new Error(`위젯 설정의 칸 이름이 올바르지 않다: ${JSON.stringify(column)}`);
    }
  }
}

/** 표에 줄을 넣는 파이썬. 값은 표준 입력의 JSON 으로 받고 칸 이름만 SQL 글에 싣는다. */
const INSERT = `
import asyncio, json, os, re, sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

async def main():
    values = json.loads(sys.stdin.read())
    if not all(re.fullmatch(r"[a-z][a-z_]*", key) for key in values):
        raise SystemExit("칸 이름이 올바르지 않다")
    columns = ", ".join(values)
    marks = ", ".join(":" + key for key in values)
    url = os.environ["${WIDGET_ADMIN_DATABASE_URL_ENV}"].replace("postgresql://", "postgresql+asyncpg://", 1)
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.begin() as connection:
            await connection.execute(text("INSERT INTO sites (" + columns + ") VALUES (" + marks + ")"), values)
    finally:
        await engine.dispose()

asyncio.run(main())
`;

/**
 * 사이트 하나의 위젯 설정을 표에 직접 넣는다. `settings` 의 열쇠는 표의 칸 이름(`agent`, `heading`, `theme`, …)이고, 넣지
 * 않은 칸은 표의 기본값(값 없음)이다. 이름은 표가 사이트 이름의 꼴(`^[a-z][a-z0-9-]{1,62}$`)을 검사한다.
 */
export function insertSite(
  python: string,
  databaseUrl: string,
  name: string,
  settings: Readonly<Record<string, unknown>> = {},
): void {
  assertColumns(settings);
  succeed(
    python,
    ["-c", INSERT],
    tmpdir(),
    { [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl },
    "위젯 설정의 줄을 넣지 못했다",
    JSON.stringify({ name, ...settings }),
  );
}
