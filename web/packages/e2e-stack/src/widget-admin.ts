// e2e 의 준비가 진짜 위젯 관리 서버(`widget-admin serve`)와 그 데이터베이스를 띄우는 길(widget-login-state 티켓 03).
// 위젯이 `GET /widget-settings/{site}` 로 받는 위젯 설정을 이 서버가 표 `sites` 에서 읽어 준다. 위젯 설정을 저장하는 길은
// 아직 없어(명세 Testing Decisions "이음매") 시험이 줄 하나를 데이터베이스에 직접 넣는다(`insertSite`).
//
// - 데이터베이스는 `serve` 의 것과 따로 만든다. 접두가 `widget_admin` 이고 테스트 컨테이너에 만들어 `widget-admin migrate` 로
//   표를 올린다. 주소는 환경 변수 `WIDGET_ADMIN_DATABASE_URL` 로만 준다. 부모의 환경에 같은 변수가 있어도 이 값으로 덮는다.
//   거둘 때 지운다(`createDatabase`).
// - 서버는 포트 0 으로 띄우고 로그의 주소를 읽는다. 위젯 e2e 가 같은 출처의 중계로 `/widget-settings/` 아래를 이 주소에
//   넘긴다(`relay.ts`).

import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDatabase, succeed } from "./database.ts";
import { until } from "./process.ts";
import type { Stack } from "./stack.ts";

/** 위젯 관리 서버의 데이터베이스 이름의 접두. 도구가 `<접두>_e2e_<32자>` 로 짓는다. */
export const WIDGET_ADMIN_DATABASE_PREFIX = "widget_admin";
/** 위젯 관리 서버가 주소를 읽는 환경 변수. */
export const WIDGET_ADMIN_DATABASE_URL_ENV = "WIDGET_ADMIN_DATABASE_URL";
/** 위젯 관리 서버가 운영자의 로그인을 확인하러 부를 Agent OS 서버의 주소를 읽는 환경 변수. */
export const WIDGET_ADMIN_AGENT_OS_URL_ENV = "WIDGET_ADMIN_AGENT_OS_URL";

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
 * 위젯 관리 서버는 이 주소가 없으면 뜨지 않는다.
 */
export async function startWidgetAdmin(
  stack: Stack,
  python: string,
  agentOsUrl: string,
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
    "widget-admin",
    python,
    // 서버는 백업 폴더의 `.server.lock` 을 쥔다. 묶음마다 자기 폴더를 써야 나란히 도는 세션의 서버와 다투지 않는다.
    [
      "-m",
      "widget_admin.main",
      "serve",
      "--port",
      "0",
      "--backups",
      join(stack.work, "widget-admin-backups"),
    ],
    tmpdir(),
    {
      ...process.env,
      PYTHONUTF8: "1",
      [WIDGET_ADMIN_DATABASE_URL_ENV]: databaseUrl,
      [WIDGET_ADMIN_AGENT_OS_URL_ENV]: agentOsUrl,
    },
  );
  const url = await until(
    serve,
    "위젯 관리 서버가 서지 않았다",
    () => LISTENING.exec(serve.output())?.[1] ?? null,
  );
  return { url, databaseUrl };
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
