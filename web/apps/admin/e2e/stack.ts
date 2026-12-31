/**
 * e2e 의 준비(globalSetup). 실제 `serve` 와 평가를 돌리는 실제 `worker`, 시작 래퍼로 띄운 실제 관리 화면을 띄운다
 * (web-admin 명세 "e2e", answer-eval 명세 Testing Decisions 3). 이 e2e 는 모델을 부르지 않고 실제 `serve` 를 띄운다. 실제 `serve` 를 띄우는 것은 이것과 위젯 e2e
 * (`apps/widget/e2e/stack.ts`)와 위젯 테스트 페이지 e2e(`apps/portal/e2e/stack.ts`)(둘의 몸통은 패키지 `@agent-os/e2e-stack`),
 * `tests/test_main.py` 의 `-m llm` 테스트다.
 * 이 준비는 그 패키지를 쓰지 않고 따로 둔다(ADR 0050 의 결정 "함께 쓰는 코드").
 *
 * - 픽스처 플러그인 루트는 임시 디렉터리에 쓴다. MCP 매니페스트가 이 기계의 파이썬 인터프리터 경로를 들어야 해서
 *   커밋할 수 없다. 인터프리터는 `uv run` 이 쓰는 가상 환경의 것이다(`tests/test_main.py` 가 `sys.executable` 로
 *   짓는 것과 같다). 목록에 종류마다 행이 서고, 표지 행 둘(읽을 수 없는 매니페스트, 이름이 패턴 밖인 디렉터리)과
 *   꺼진 행 하나, 접속 확인 장면의 서버 둘(아래)이 서게 채운다. 켜고 끄기 흐름이 그 루트의 운영자 파일을 읽도록 경로를 워커의 환경에 넘긴다.
 * - 결정 흐름의 에이전트 둘은 모델 없이 승인 대상 도구(MCP 픽스처 서버의 add)를 `ctx.tool()` 로 직접 부른다. 그래서
 *   결정 뒤의 재개가 모델 없이 끝까지 간다. 멈춘 실행은 흐름이 계정의 로그인 쿠키로 만든다(`channel.ts`).
 * - 접속 확인 장면(`connection-check.e2e.ts`)이 볼 서버 둘은 어느 에이전트도 쓰지 않는다. 다른 장면의 실행이 거기 기대지 않게
 *   하려는 것이다. 하나는 저장소의 시험용 원격 MCP 서버(`tests/mcp_http_server.py`)를 이 준비가 따로 띄워 그 주소를 가리키는
 *   원격 MCP 픽스처(`remote-docs`)다. 다른 하나는 이 준비가 잠깐 열었다 닫은 포트, 곧 지금 이 기계에서 닫혀 있는 포트를 가리키는
 *   `openai-compatible` 모델 픽스처(`offline-model`)다. 정해 둔 번호에 기대지 않는다. 가짜 서버도 다른 프로세스처럼 끝에 거두고
 *   그 출력을 `test-results/` 에 남긴다. 이 준비에만 두므로 위젯·위젯 테스트 페이지·단독 배포 e2e 는 영향을 받지 않는다.
 * - 판정 모델 `fake-judge` 는 `openai-compatible` 모델 픽스처이고 주소는 이 준비가 연 루프백의 작은 HTTP 다. 어떤 답이든
 *   틀림으로 판정하는 JSON 을 돌려준다. 판정 화면 흐름(answer-eval 티켓 22)이 실제 모델 없이 판정을 받고 사람이 고친다.
 *   접속 확인이 읽는 `/models` 도 답해 그 모델의 행은 붙음이다.
 * - 읽기 흐름이 볼 트레이스는 serve 를 띄우기 전에 트레이스 디렉터리에 쓴다(`traces.ts`).
 * - `serve` 의 환경에서는 모델 제공사의 키·주소·프록시를 벗긴다(`serveEnv`). 플러그인 화면의 접속 확인이 실제 제공사에
 *   닿지 않게 하려는 것이다.
 * - 시스템 관리자 계정 하나를 서버 명령(`agent-os operator system-admin`)으로 만든다. 비밀번호는 여기서 무작위로 짓고 테스트가
 *   로그인하도록 워커의 환경에 넘긴다. 관리 화면(Next)은 무상태 중계라 자격을 모른다(ADR 0019). 어느 것도 커밋하지 않는다.
 * - `worker`(`agent-os worker`)는 `serve` 와 같은 플러그인 루트, 트레이스 폴더, 백업 폴더, 데이터베이스를 받는다. 서버가
 *   worker 가 떠 있는지를 백업 폴더의 `.worker.lock` 으로 알기 때문이다. 뜰 때 아무것도 찍지 않아, 평가 목록의
 *   `worker_running` 이 참이 될 때까지 기다린다. 뒤의 평가 화면 흐름이 이 worker 를 쓴다(answer-eval 티켓 19·21·22·23).
 *   `serve` 처럼 환경에서 모델 제공사의 키를 벗긴다. worker 가 떠 있지 않은 장면(티켓 19)을 위해 테스트가 루프백의 작은
 *   HTTP(`WORKER_CONTROL_URL_ENV`)로 worker 를 끄고 다시 켠다. 테스트는 다른 프로세스에서 돌아 자식을 직접 잡지 못한다.
 *   끈 테스트는 끝나기 전에 다시 켠다.
 * - `serve` 는 `--port 0` 으로 띄우고 기동 줄에서 주소를 읽는다(`tests/test_main.py` 의 `_serving` 과 같다). 그 주소를
 *   상류로 관리 화면을 빌드한 뒤 `start` 로 띄운다. `rewrites` 는 빌드 산출물에 박히므로 상류는 빌드 전에 정해야 하고,
 *   `dev` 는 설정을 바로 읽어 운영과 다른 길을 잰다. 빌드는 앱의 `.next/` 를 다시 쓴다.
 * - 거두는 것은 `kill()` 이다(제때 끝나지 않을 때만 SIGKILL). 운영체제별 명령(taskkill, 프로세스 그룹)에 기대지
 *   않는다. 래퍼는 next CLI 를 같은 프로세스에서 부르고 `next start` 는 서버를 자식으로 띄우지 않는다. 윈도우 가상
 *   환경의 python.exe 는 기반 인터프리터를 자식으로 띄우지만 부모와 함께 죽는다
 *   (`.scratch/web-admin/probes/e2e_process_tree.mjs`, 쟀다).
 * - 띄운 프로세스(`serve`, `worker`, 관리 화면, 가짜 원격 MCP 서버)의 출력은 끝에 `test-results/` 에 남긴다. 실패를 서버 쪽 원인과 함께 보기 위해서다. 토큰은 싣지 않는다.
 */

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { request, type APIRequestContext } from "@playwright/test";
import { cookieOf } from "./channel";
import {
  ACCOUNT_NAME_ENV,
  ACCOUNT_PASSWORD_ENV,
  ADMIN_URL_ENV,
  PLUGINS_ROOT_ENV,
  WORKER_CONTROL_URL_ENV,
} from "./env";
import { writeReadTraces } from "./traces";

const APP = dirname(import.meta.dirname);
const REPO = join(APP, "..", "..", "..");
const MCP_FIXTURE_SERVER = join(REPO, "tests", "adapters", "mcp_fixture_server.py");
// 어댑터 시험과 core 시험이 함께 쓰는 시험용 원격 MCP 서버(streamable HTTP). `<포트> <기록 파일>` 로 띄운다.
const REMOTE_MCP_SERVER = join(REPO, "tests", "mcp_http_server.py");
const LOGS = join(APP, "test-results");
const LISTENING = /Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/;
const STARTUP_MS = 60_000;
const QUIET = { NEXT_TELEMETRY_DISABLED: "1" };
// 이 준비가 만드는 시스템 관리자 계정의 이름(소문자 3~32자).
const ACCOUNT_NAME = "e2e-operator";
// 모델 제공사의 키와 주소와 프록시를 정하는 변수, 그리고 HTTP 클라이언트가 읽는 환경 프록시. `serve` 의 환경에서 벗긴다
// (`serveEnv`). 환경 프록시를 벗기는 것은 닫힌 포트를 가리키는 모델 행의 확인이 프록시를 타고 연결 거부 대신 프록시의
// 응답으로 끝나지 않게 하려는 것이다(`tests/adapters/test_model_check.py` 의 `AMBIENT` 가 같은 이름을 벗긴다).
const PROVIDER_VARIABLES = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_API_URL",
  "ANTHROPIC_PROXY",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
];
// 기본 모델 플러그인의 이름. 임시 루트에 같은 이름의 모델 매니페스트를 쓰고 `--model` 로 명시해 넘긴다.
const DEFAULT_MODEL = "claude-opus-5";

interface Launched {
  readonly name: string;
  readonly child: ChildProcess;
  /** 지금까지의 표준 출력과 표준 에러. */
  readonly output: () => string;
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const work = mkdtempSync(join(tmpdir(), "agent-os-e2e-"));
  const launched: Launched[] = [];
  // 이 준비가 만든 시험용 데이터베이스의 이름. 만들었으면 거둘 때 지운다.
  const databases: { readonly python: string; readonly name: string }[] = [];
  // 이 준비가 연 작은 HTTP 들(worker 를 끄고 켜는 것, 가짜 판정 모델). 뜬 뒤에만 있다.
  const controls: Server[] = [];
  const teardown = async (): Promise<void> => {
    try {
      for (const control of controls) {
        control.closeAllConnections();
        control.close();
      }
      for (const { child } of launched.toReversed()) {
        await stop(child);
      }
      mkdirSync(LOGS, { recursive: true });
      for (const { name, output } of launched) {
        writeFileSync(join(LOGS, `${name}.log`), output());
      }
    } finally {
      try {
        for (const { python, name } of databases) {
          dropDatabase(python, name);
        }
      } finally {
        rmSync(work, { recursive: true, force: true, maxRetries: 5 });
      }
    }
  };
  try {
    const python = interpreter();
    // `serve` 는 표의 판이 맞는 데이터베이스가 있어야 뜬다. 이 준비만의 데이터베이스를 만들어 표를 올려 넘긴다.
    const databaseUrl = createDatabase(python, work);
    databases.push({ python, name: databaseName(databaseUrl) });
    // 접속 확인 장면의 서버 둘. 원격 MCP 서버는 서기를 기다린 뒤 주소를 받고, 모델 쪽은 닫힌 포트를 가리킨다.
    const remotePort = await freePort();
    const remote = launch(
      "remote-mcp",
      python,
      [REMOTE_MCP_SERVER, String(remotePort), join(work, "remote-mcp-record.jsonl")],
      work,
      { ...process.env, PYTHONUTF8: "1" },
    );
    launched.push(remote);
    await until(remote, "가짜 원격 MCP 서버가 서지 않았다", async () =>
      (await accepts(remotePort)) ? remotePort : null,
    );
    const closedPort = await freePort();
    const judge = await fakeJudge();
    controls.push(judge.server);
    const plugins = join(work, "plugins");
    writeFixturePlugins(plugins, python, {
      remoteMcpUrl: `http://127.0.0.1:${String(remotePort)}/mcp`,
      closedModelUrl: `http://127.0.0.1:${String(closedPort)}/v1`,
      judgeModelUrl: judge.url,
    });
    const traces = join(work, "traces");
    writeReadTraces(traces);
    // 관리 화면은 토큰 없이 로그인으로 들어간다. 이 serve 만의 시스템 관리자 계정을 만들어 둔다. 비밀번호는 규칙(대문자,
    // 숫자, 특수문자 하나씩, 8자 이상)을 채우는 머리에 무작위 꼬리를 붙인다.
    const accountPassword = `Aa1!${randomBytes(12).toString("hex")}`;
    createAccount(python, work, databaseUrl, ACCOUNT_NAME, accountPassword);

    const serve = launch(
      "serve",
      python,
      [
        "-m",
        "agent_os.main",
        "serve",
        "--port",
        "0",
        "--plugins-root",
        plugins,
        "--traces",
        traces,
        // 서버는 백업 폴더의 `.server.lock` 을 쥔다. 이 준비만의 폴더를 써야 나란히 도는 세션의 서버와 다투지 않는다.
        "--backups",
        join(work, "serve-backups"),
        "--model",
        DEFAULT_MODEL,
      ],
      work,
      serveEnv({
        PYTHONUTF8: "1",
        // 부모의 환경에 같은 변수가 있어도 이 준비의 데이터베이스로 덮는다.
        AGENT_OS_DATABASE_URL: databaseUrl,
      }),
    );
    launched.push(serve);
    const upstream = await until(serve, "serve 가 서지 않았다", () => {
      return LISTENING.exec(serve.output())?.[1] ?? null;
    });

    let started = 0;
    const startWorker = async (): Promise<Launched> => {
      started += 1;
      const worker = launch(
        started === 1 ? "worker" : `worker-${String(started)}`,
        python,
        [
          "-m",
          "agent_os.main",
          "worker",
          "--plugins-root",
          plugins,
          "--traces",
          traces,
          "--backups",
          join(work, "serve-backups"),
        ],
        work,
        serveEnv({ PYTHONUTF8: "1", AGENT_OS_DATABASE_URL: databaseUrl }),
      );
      launched.push(worker);
      await untilWorkerRunning(worker, upstream, ACCOUNT_NAME, accountPassword);
      return worker;
    };
    let worker = await startWorker();
    const control = await workerControl({
      stop: () => stop(worker.child),
      start: async () => {
        worker = await startWorker();
      },
    });
    controls.push(control.server);

    await build(upstream);
    const port = await freePort();
    const admin = launch(
      "admin",
      process.execPath,
      [join(APP, "tools", "start.ts"), "start", "--port", String(port)],
      APP,
      nextEnv(upstream),
    );
    launched.push(admin);
    await until(admin, "관리 화면이 서지 않았다", async () =>
      (await accepts(port)) ? port : null,
    );

    process.env[ADMIN_URL_ENV] = `http://127.0.0.1:${String(port)}`;
    process.env[ACCOUNT_NAME_ENV] = ACCOUNT_NAME;
    process.env[ACCOUNT_PASSWORD_ENV] = accountPassword;
    process.env[PLUGINS_ROOT_ENV] = plugins;
    process.env[WORKER_CONTROL_URL_ENV] = control.url;
    return teardown;
  } catch (error: unknown) {
    await teardown();
    throw error;
  }
}

/**
 * worker 를 끄고(`POST /stop`) 다시 켜는(`POST /start`) 루프백 HTTP. 켜기는 서버가 worker 를 떠 있다고 답한 뒤에 돌아온다.
 * 실패하면 500 에 그 글을 싣는다.
 */
async function workerControl(worker: {
  readonly stop: () => Promise<void>;
  readonly start: () => Promise<void>;
}): Promise<{ readonly url: string; readonly server: Server }> {
  const server = createHttpServer((incoming, outgoing) => {
    const action = incoming.url === "/stop" ? worker.stop : worker.start;
    action().then(
      () => {
        outgoing.writeHead(204).end();
      },
      (error: unknown) => {
        outgoing.writeHead(500).end(String(error));
      },
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const bound = server.address();
  if (bound === null || typeof bound === "string") {
    throw new Error("worker 제어의 주소를 얻지 못했다");
  }
  return { url: `http://127.0.0.1:${String(bound.port)}`, server };
}

/**
 * OpenAI 호환 가짜 판정 모델. `POST /v1/chat/completions` 에 틀림이라는 판정 JSON 을 답하고, 접속 확인의
 * `GET /v1/models` 에 그 모델 하나를 답한다. 요청의 본문은 읽지 않는다.
 */
async function fakeJudge(): Promise<{ readonly url: string; readonly server: Server }> {
  const completion = JSON.stringify({
    id: "chatcmpl-e2e",
    object: "chat.completion",
    created: 0,
    model: "fake-judge",
    choices: [
      {
        index: 0,
        finish_reason: "stop",
        message: {
          role: "assistant",
          content: JSON.stringify({ correct: false, reason: "e2e 의 가짜 판정이다." }),
        },
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
  const models = JSON.stringify({
    object: "list",
    data: [{ id: "fake-judge", object: "model" }],
  });
  const server = createHttpServer((incoming, outgoing) => {
    incoming.resume();
    incoming.on("end", () => {
      const body = incoming.method === "GET" ? models : completion;
      outgoing.writeHead(200, { "Content-Type": "application/json" }).end(body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const bound = server.address();
  if (bound === null || typeof bound === "string") {
    throw new Error("가짜 판정 모델의 주소를 얻지 못했다");
  }
  return { url: `http://127.0.0.1:${String(bound.port)}/v1`, server };
}

/** 서버가 worker 를 떠 있다고 답할 때까지 기다린다. 운영자 경로라 계정으로 로그인한 쿠키를 싣는다. */
async function untilWorkerRunning(
  worker: Launched,
  upstream: string,
  name: string,
  password: string,
): Promise<void> {
  const api = await request.newContext({ baseURL: upstream });
  try {
    const cookie = cookieOf(await api.post("/auth/login", { data: { name, password } }));
    await until(worker, "worker 가 서지 않았다", async () =>
      (await workerRunning(api, cookie)) ? true : null,
    );
  } finally {
    await api.dispose();
  }
}

async function workerRunning(api: APIRequestContext, cookie: string): Promise<boolean> {
  const listed = await api.get("/evaluations", { headers: { Cookie: cookie } });
  if (!listed.ok()) {
    throw new Error(`평가 목록을 읽지 못했다(${String(listed.status())})`);
  }
  const body: unknown = await listed.json();
  return (
    typeof body === "object" &&
    body !== null &&
    "worker_running" in body &&
    body.worker_running === true
  );
}

/** `uv run` 이 쓰는 가상 환경의 파이썬 인터프리터. */
function interpreter(): string {
  const found = spawnSync("uv", ["run", "python", "-c", "import sys; print(sys.executable)"], {
    cwd: REPO,
    encoding: "utf-8",
  });
  const path = found.stdout.trim();
  if (found.status !== 0 || path === "") {
    throw new Error(`파이썬 인터프리터를 찾지 못했다(uv run python):\n${found.stderr}`);
  }
  return path;
}

const DATABASE_TOOL = join(REPO, "tools", "database_for_tests.py");
const DATABASE_CALL_MS = 120_000;

/**
 * 테스트 컨테이너에 이 준비만의 빈 데이터베이스를 만들고 같은 주소로 `agent-os migrate` 를 돌려 표를 올린 뒤 그 주소를 준다.
 * 부모의 환경에 같은 변수가 있어도 이 값으로 덮는다. 컨테이너가 떠 있지 않으면 도구가 띄우는 명령을 표준 오류에 찍고 1 로 끝나
 * 그 글이 오류에 실린다. 주소에는 비밀번호가 있어 오류에 싣지 않는다.
 */
function createDatabase(python: string, work: string): string {
  const url = runPython(python, [DATABASE_TOOL, "create", "agent_os"], REPO, {}, "만들지 못했다");
  // 표를 올리다 실패하면 부르는 쪽이 이름을 받기 전에 던지므로, 여기서 지우고 던진다.
  try {
    runPython(
      python,
      ["-m", "agent_os.main", "migrate"],
      work,
      { AGENT_OS_DATABASE_URL: url },
      "표를 올리지 못했다",
    );
  } catch (error: unknown) {
    dropDatabase(python, databaseName(url));
    throw error;
  }
  return url;
}

function databaseName(url: string): string {
  const name = new URL(url).pathname.replace(/^\//, "");
  if (name === "") {
    throw new Error("데이터베이스 주소에 이름이 없다");
  }
  return name;
}

function dropDatabase(python: string, name: string): void {
  runPython(python, [DATABASE_TOOL, "drop", name], REPO, {}, "지우지 못했다");
}

/**
 * 그 데이터베이스에 시스템 관리자 계정 하나를 만든다. 운영자가 서버를 처음 띄운 뒤 치는 명령(`agent-os operator
 * system-admin <계정 이름>`)과 같은 길이다. 비밀번호는 표준 입력의 첫 줄로 받는다(터미널이 아니면 한 번만 읽는다).
 * 비밀번호는 오류에 싣지 않는다.
 */
function createAccount(
  python: string,
  work: string,
  databaseUrl: string,
  name: string,
  password: string,
): void {
  runPython(
    python,
    ["-m", "agent_os.main", "operator", "system-admin", name],
    work,
    { AGENT_OS_DATABASE_URL: databaseUrl },
    "계정을 만들지 못했다",
    `${password}\n`,
  );
}

function runPython(
  python: string,
  args: readonly string[],
  cwd: string,
  extra: Readonly<Record<string, string>>,
  failure: string,
  input?: string,
): string {
  const found = spawnSync(python, args, {
    cwd,
    encoding: "utf-8",
    timeout: DATABASE_CALL_MS,
    env: { ...process.env, PYTHONUTF8: "1", ...extra },
    ...(input === undefined ? {} : { input }),
  });
  const stdout: unknown = found.stdout;
  const stderr: unknown = found.stderr;
  if (found.status !== 0) {
    const reason = found.error?.message ?? (typeof stderr === "string" ? stderr.trim() : "");
    throw new Error(`테스트 데이터베이스를 ${failure}:\n${reason}`);
  }
  return typeof stdout === "string" ? stdout.trim() : "";
}

/**
 * `serve` 의 환경. 이 셸의 환경에 `extra` 를 얹고 모델 제공사에 닿는 변수를 벗긴다. 플러그인 화면을 여는 장면마다 켜 둔
 * 모델 행(제공사가 `anthropic`)이 30초마다 접속 확인을 보내는데, 키가 있는 셸에서는 그 요청이 실제 제공사로 간다. 키를 벗기면
 * 어댑터가 요청을 보내지 않고 `키가 없다`로 답한다(`connection-check.e2e.ts` 가 그 글을 본다). CI 의 `e2e` 잡은 키를 주지
 * 않으므로 이 환경이 CI 와 같다. 주소와 프록시도 함께 벗겨, 키를 다른 길로 다시 주어도 실제 제공사로 가지 않게 한다.
 */
function serveEnv(extra: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  // Windows 의 환경 변수는 이름의 대소문자를 가리지 않지만 펼친 객체의 키는 가린다. 대소문자만 다른 이름도 벗긴다.
  for (const name of Object.keys(env)) {
    if (PROVIDER_VARIABLES.includes(name.toUpperCase())) {
      Reflect.deleteProperty(env, name);
    }
  }
  return env;
}

/** 관리 화면(빌드와 start)의 환경. 이 셸의 환경에 상류를 얹는다. */
function nextEnv(upstream: string): NodeJS.ProcessEnv {
  return { ...process.env, ...QUIET, AGENT_OS_UPSTREAM: upstream };
}

/** 접속 확인 장면이 가리킬 두 주소. 원격 MCP 서버는 떠 있고 모델 서버의 주소는 닫힌 포트다. */
interface CheckTargets {
  readonly remoteMcpUrl: string;
  readonly closedModelUrl: string;
  readonly judgeModelUrl: string;
}

/**
 * 종류 넷의 행, 표지 행 둘, 꺼진 행 하나, 결정 흐름의 에이전트 둘, 접속 확인 장면의 서버 둘. TOML 기본 문자열은 JSON
 * 문자열과 이스케이프가 같아 경로를 `JSON.stringify` 로 적는다(윈도우 경로의 역슬래시).
 */
function writeFixturePlugins(root: string, python: string, targets: CheckTargets): void {
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const manifest = (kind: string, name: string, extra = ""): string =>
    `schema_version = "1"\nkind = "${kind}"\nname = "${name}"\nversion = "0.1.0"\n${extra}`;
  // MCP 픽스처 서버의 add 를 승인 대상으로 두는 에이전트. `tests/test_main.py` 의 `_gated_manifest` 와 같다.
  const gated = (name: string, body: readonly string[]): void => {
    write(
      `agents/${name}/plugin.toml`,
      manifest(
        "agent",
        name,
        'entrypoint = "agent:Agent"\nmcp = ["fixture"]\nrequires_approval = ["add"]\n',
      ),
    );
    write(
      `agents/${name}/agent.py`,
      [
        "import asyncio",
        "from collections.abc import AsyncIterator",
        "",
        "from agent_os.sdk import AgentContext, Event, RunFinished",
        "",
        "",
        "class Agent:",
        "    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:",
        ...body.map((line) => `        ${line}`),
        "",
      ].join("\n"),
    );
  };

  write("agents/echo/plugin.toml", manifest("agent", "echo", 'entrypoint = "agent:Agent"\n'));
  write(
    "agents/echo/agent.py",
    [
      "from collections.abc import AsyncIterator",
      "",
      "from agent_os.sdk import AgentContext, Event, RunFinished",
      "",
      "",
      "class Agent:",
      "    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:",
      '        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"echo:{request}")',
      "",
    ].join("\n"),
  );
  // 승인하면 도구를 부르고 2초 뒤에 끝난다. 그 틈에 재개 스트림이 조각으로 오는지(첫 이벤트가 결말보다 먼저 화면에
  // 있는지) 결정 흐름이 본다. 켜고 끄기 흐름이 끄는 에이전트도 이것이다.
  gated("gated", [
    'total = await ctx.tool("add", a=2, b=3)',
    "await asyncio.sleep(2)",
    "yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=total)",
  ]);
  // 한 턴에 승인 대상이 둘이다. 오래된 화면 흐름이 첫 일시정지를 다른 곳에서 승인하면 둘째에서 다시 멈춘다.
  gated("twice", [
    'first = await ctx.tool("add", a=2, b=3)',
    'second = await ctx.tool("add", a=4, b=5)',
    'yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"{first}/{second}")',
  ]);
  write("agents/broken/plugin.toml", 'schema_version = "1"\nkind = \n');
  // 디렉터리 이름이 패턴 밖인 표지. 주소에서 인코딩해야 하는 글자(띄어쓰기)가 든다.
  write("agents/Old Calc/plugin.toml", manifest("agent", "old-calc"));
  write(
    "mcp/fixture/plugin.toml",
    manifest(
      "mcp",
      "fixture",
      `[server]\ncommand = ${JSON.stringify(python)}\nargs = [${JSON.stringify(MCP_FIXTURE_SERVER)}]\n`,
    ),
  );
  // 접속 확인 장면의 서버 둘(어느 에이전트도 쓰지 않는다). 이름에 다른 장면이 찾는 이름(`fixture`, `sonnet`)이 들지 않게 한다.
  write(
    "mcp/remote-docs/plugin.toml",
    manifest(
      "mcp",
      "remote-docs",
      `[server]\ntransport = "http"\nurl = ${JSON.stringify(targets.remoteMcpUrl)}\n`,
    ),
  );
  write(
    "models/offline-model/plugin.toml",
    manifest(
      "model",
      "offline-model",
      `provider = "openai-compatible"\nmodel_id = "offline-model"\nbase_url = ${JSON.stringify(targets.closedModelUrl)}\n`,
    ),
  );
  write(
    "models/fake-judge/plugin.toml",
    manifest(
      "model",
      "fake-judge",
      `provider = "openai-compatible"\nmodel_id = "fake-judge"\nbase_url = ${JSON.stringify(targets.judgeModelUrl)}\n`,
    ),
  );
  write("skills/summarize/plugin.toml", manifest("skill", "summarize"));
  // 기본 모델 플러그인. `serve` 가 `--model` 로 이 이름을 명시해 받는다. 저장소의 `plugins/models/claude-opus-5` 와 같다.
  write(
    `models/${DEFAULT_MODEL}/plugin.toml`,
    manifest(
      "model",
      DEFAULT_MODEL,
      `provider = "anthropic"\nmodel_id = "${DEFAULT_MODEL}"\nmax_tokens = 16000\n`,
    ),
  );
  write(
    "models/sonnet/plugin.toml",
    manifest("model", "sonnet", 'provider = "anthropic"\nmodel_id = "claude-sonnet-5-5"\n'),
  );
  write(
    "disabled.toml",
    'schema_version = "1"\nagent = []\nmcp = []\nskill = ["summarize"]\nmodel = []\n',
  );
}

function launch(
  name: string,
  command: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Launched {
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  // 비우는 쪽이 없는 파이프는 차면 서버를 쓰기에서 세운다. 받는 대로 모은다.
  child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString("utf-8")));
  child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString("utf-8")));
  return { name, child, output: () => output };
}

/** `check` 가 값을 줄 때까지 기다린다. 그 전에 프로세스가 끝나거나 상한을 넘기면 그 출력과 함께 실패한다. */
async function until<T>(
  launched: Launched,
  failure: string,
  check: () => T | null | Promise<T | null>,
): Promise<T> {
  const deadline = Date.now() + STARTUP_MS;
  while (Date.now() < deadline) {
    const found = await check();
    if (found !== null) {
      return found;
    }
    if (launched.child.exitCode !== null) {
      break;
    }
    await sleep(100);
  }
  throw new Error(`${failure}:\n${launched.output()}`);
}

/** 그 상류로 관리 화면을 빌드한다. 빌드 때의 상류가 `rewrites` 에 박힌다. */
async function build(upstream: string): Promise<void> {
  const next = createRequire(join(APP, "package.json")).resolve("next/dist/bin/next");
  const built = launch("build", process.execPath, [next, "build"], APP, nextEnv(upstream));
  const code = await new Promise<number | null>((resolve) => {
    built.child.once("exit", resolve);
  });
  if (code !== 0) {
    throw new Error(`관리 화면을 빌드하지 못했다(종료 ${String(code)}):\n${built.output()}`);
  }
}

/** 비어 있는 루프백 포트. 닫은 뒤 곧바로 그 번호를 쓸 쪽(가짜 원격 MCP 서버, 닫힌 모델 주소, 관리 화면)이 가져간다. */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const bound = server.address();
  await new Promise<void>((resolve) =>
    server.close(() => {
      resolve();
    }),
  );
  if (bound === null || typeof bound === "string") {
    throw new Error("빈 포트를 얻지 못했다");
  }
  return bound.port;
}

function accepts(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      resolve(false);
    });
  });
}

/** 거두고 끝날 때까지 기다린다. 제때 끝나지 않으면 죽인다. */
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited = new Promise<void>((resolve) =>
    child.once("exit", () => {
      resolve();
    }),
  );
  child.kill();
  const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
  await exited;
  clearTimeout(timer);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
