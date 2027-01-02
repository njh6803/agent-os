// 통합 배포 e2e 의 사례(deploy-package 티켓 13, 14). 준비(stack.ts)가 설치부터 문서 넣기까지 친 배포를, 운영자의 "1시간의
// 길"의 브라우저 단계(첫 사이트 등록과 질문)로 지난 뒤, 두 서버가 이어진 모습을 보고, 그 뒤에 운영자가 치는 일(백업, 진단,
// 열린 포트, 토큰 거부와 바꾸기, 끄기)을 같은 배치에서 이어 친다. 파일 안의 사례는 차례로 돈다(playwright.config.ts 의
// workers 1). 끄기 사례는 컨테이너를 없애므로 맨 끝에 둔다.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loginCookie, addLoginCookies } from "@agent-os/e2e-standalone/login";
import { succeed } from "@agent-os/e2e-standalone/docker";
import { expect, test, type APIRequestContext } from "@playwright/test";
import {
  ADMIN_ORIGIN,
  AGENT,
  ANSWER_SENTENCE,
  deployment,
  DOCUMENT_TITLE,
  JOIN_NETWORK,
  ORIGIN,
  QUESTION,
  SITE_NAME,
  WIDGET_ADMIN_ORIGIN,
} from "./env.ts";
import { field, publishedPorts, textsContaining } from "./checks.ts";
import { Folder } from "./folder.ts";
import { saveLogs } from "./logs.ts";
import {
  BACKUP_PLACES,
  backupFiles,
  callSearch,
  allContainerIds,
  deploymentSecrets,
  logLines,
  manage,
  manageOutcome,
  runningContainerIds,
  secretValue,
  volumeNames,
} from "./operations.ts";
import { redact } from "./redact.ts";

const ANSWER_TIMEOUT_MS = 120_000;
const HEALTHY_TIMEOUT_MS = 120_000;
const MINUTE_MS = 60_000;
// 두 구성 파일의 이름 붙은 볼륨. 끄기 뒤에도 남아야 한다.
const DATA_VOLUMES = [
  "agent-os_backups",
  "agent-os_database",
  "agent-os_plugins",
  "agent-os_traces",
  "agent-os_widget-backups",
  "agent-os_widget-database",
  "rag-engine_backups",
  "rag-engine_data",
  "rag-engine_diag",
  "rag-engine_postgres",
  "rag-engine_qdrant",
];

// 검색 토큰 확인과 같은 요청(MCP 의 첫 인사)을 컨테이너가 환경 변수로 받은 값으로 보내고 상태 코드만 찍는다. 값은 이 글의
// 인자와 출력에 실리지 않는다. 프록시를 따르지 않는다.
const CHECK_TOKEN = `
import json, os, urllib.error, urllib.request
body = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
    "protocolVersion": "2025-06-18", "capabilities": {},
    "clientInfo": {"name": "e2e-reference", "version": "0"}}}
request = urllib.request.Request("http://rag-engine:8000/mcp", data=json.dumps(body).encode(), headers={
    "Authorization": os.environ["DOC_SEARCH_AUTHORIZATION"],
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream"})
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
    with opener.open(request, timeout=10) as response:
        print(response.status)
except urllib.error.HTTPError as error:
    print(error.code)
`;

/** 가짜 모델 서버가 받은 대화 요청의 메시지들. 받은 차례다. */
async function chatRequests(request: APIRequestContext): Promise<readonly (readonly unknown[])[]> {
  const { modelPort } = deployment();
  const response = await request.get(`http://127.0.0.1:${String(modelPort)}/_fake/requests`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("가짜 모델 서버의 받은 요청이 목록이 아니다");
  }
  const chats: (readonly unknown[])[] = [];
  for (const row of rows) {
    const target = field(row, "target");
    const body = field(row, "body");
    if (typeof target !== "string" || !target.endsWith("/chat/completions")) {
      continue;
    }
    if (typeof body !== "string") {
      throw new Error("받은 대화 요청의 본문이 글자가 아니다");
    }
    const messages = field(JSON.parse(body), "messages");
    if (!Array.isArray(messages)) {
      throw new Error("받은 대화 요청에 messages 가 없다");
    }
    chats.push(messages);
  }
  return chats;
}

/** `serve` 가 건강해질 때까지 기다린다. 관리 명령은 `serve` 를 다시 만들고 기다리지 않을 수 있다(티켓 08 이 넘긴 것). */
async function waitServeHealthy(bundle: string): Promise<void> {
  const agentOs = new Folder(bundle, "agent-os");
  await expect
    .poll(
      async () => (await agentOs.ensure(["ps", "--format", "{{.Health}}", "serve"], 60_000)).trim(),
      { timeout: HEALTHY_TIMEOUT_MS },
    )
    .toBe("healthy");
}

/** 메시지 가운데 도구 결과의 글. */
function toolResults(messages: readonly unknown[]): readonly string[] {
  return messages
    .filter((message) => field(message, "role") === "tool")
    .map((message) => JSON.stringify(field(message, "content")));
}

test("위젯 관리 화면에서 첫 사이트를 등록하고 위젯 테스트 페이지에서 물으면, 넣은 문서를 검색해 출처가 붙은 답이 온다", async ({
  context,
  page,
  request,
}) => {
  test.setTimeout(ANSWER_TIMEOUT_MS + 120_000);
  const { accountName, accountPassword, marker } = deployment();
  // 로그인은 관리 화면의 중계로 하고 쿠키만 브라우저에 넣는다. 비밀번호를 화면에 채우면 실패한 실행의 로그에 그 값이 남는다.
  await addLoginCookies(
    context,
    ORIGIN,
    await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword),
  );

  // 4-9. 위젯 관리 화면에서 첫 사이트를 등록한다. 발급자는 처음 채우기가 알린 값(서버 이름의 https 주소)이다.
  await page.goto(`${WIDGET_ADMIN_ORIGIN}/`);
  await page.getByRole("link", { name: "사이트 등록" }).first().click();
  await page.getByRole("textbox", { name: /^사이트 이름/ }).fill(SITE_NAME);
  await page.getByRole("textbox", { name: /^에이전트/ }).fill(AGENT);
  await page.getByRole("tab", { name: /^글/ }).click();
  await page.getByRole("textbox", { name: /^위젯의 이름/ }).fill("문서 도우미");
  await page.getByRole("tab", { name: /^고지/ }).click();
  await expect(page.getByRole("textbox", { name: /^고지 전문/ })).not.toHaveValue("");
  await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
  await expect(page.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ })).toBeChecked();
  await page.getByRole("textbox", { name: /^발급자/ }).fill(ORIGIN);
  await page.getByRole("button", { name: "등록", exact: true }).click();
  await expect(page).toHaveURL(`${WIDGET_ADMIN_ORIGIN}/sites/${SITE_NAME}`);

  // 4-10. 위젯 테스트 페이지에서 고지를 확인하고 묻는다.
  await page.goto(`${ORIGIN}/`);
  await page.getByRole("button", { name: "확인하고 질문하기" }).click();
  await page.getByRole("textbox", { name: "질문" }).fill(QUESTION);
  await page.getByRole("button", { name: "보내기" }).click();
  await expect(page.getByText(ANSWER_SENTENCE).first()).toBeVisible({ timeout: ANSWER_TIMEOUT_MS });
  await expect(page.getByText("출처").first()).toBeVisible();
  await expect(page.getByText(`${DOCUMENT_TITLE}, 전문`).first()).toBeVisible();

  // 답은 대본이라, 진짜 검색이 돌았는지는 모델 서버가 받은 둘째 요청의 검색 결과로 본다. 표지 글자는 대본에 없다.
  const chats = await chatRequests(request);
  expect(chats).toHaveLength(2);
  const [first, second] = chats;
  expect(toolResults(first ?? [])).toEqual([]);
  const results = toolResults(second ?? []);
  expect(results).toHaveLength(1);
  expect(results[0]).toContain(marker);
  expect(results[0]).toContain(DOCUMENT_TITLE);
});

test("잇는 네트워크에 붙은 컨테이너는 serve, worker, server 셋뿐이고 worker 에서 보낸 토큰 확인도 받아들여진다", async () => {
  const docker = async (args: readonly string[]): Promise<string> =>
    succeed("docker", args, { timeoutMs: 60_000 });
  const attached = (
    await docker([
      "network",
      "inspect",
      JOIN_NETWORK,
      "--format",
      "{{range .Containers}}{{.Name}}{{println}}{{end}}",
    ])
  )
    .split("\n")
    .map((name) => name.trim())
    .filter((name) => name !== "");
  const services = await Promise.all(
    attached.map(async (name) =>
      (
        await docker([
          "inspect",
          "--format",
          '{{index .Config.Labels "com.docker.compose.project"}}/{{index .Config.Labels "com.docker.compose.service"}}',
          name,
        ])
      ).trim(),
    ),
  );
  expect(services.toSorted()).toEqual(["agent-os/serve", "agent-os/worker", "rag-engine/server"]);

  const worker = new Folder(deployment().bundle, "agent-os");
  const status = await worker.inService("worker", ["python", "-c", CHECK_TOKEN]);
  expect(status.trim()).toBe("200");
});

test("link-search 뒤의 status 는 종료 0 이고 검색 토큰이 이어져 있다고 찍는다", async () => {
  test.setTimeout(HEALTHY_TIMEOUT_MS + 60_000);
  const { bundle } = deployment();
  await waitServeHealthy(bundle);
  expect(await manage(bundle, ["status"], MINUTE_MS)).toContain("이어져 있습니다.");
});

test("backup 은 종료 0 이고 세 곳에 백업 파일이 새로 생긴다", async () => {
  test.setTimeout(15 * MINUTE_MS);
  const { bundle } = deployment();
  const before = await backupFiles(bundle);
  const printed = await manage(bundle, ["backup"]);
  const after = await backupFiles(bundle);
  for (const { name, side } of BACKUP_PLACES) {
    const added = (after.get(name) ?? []).filter(
      (file) => !(before.get(name) ?? []).includes(file),
    );
    expect(added, `${name} 의 새 백업 파일`).not.toEqual([]);
    expect(printed).toContain(`  ${name} (${side}/)  만들었습니다(종료 0)`);
  }
});

test("diag 의 폴더에는 정해진 셋만 있고 두 .env 의 비밀 값과 컨테이너 로그의 글이 없다", async () => {
  test.setTimeout(15 * MINUTE_MS);
  const { bundle, accountPassword } = deployment();
  const printed = await manage(bundle, ["diag"]);
  const dir = /^진단 폴더: (.+)$/mu.exec(printed)?.[1];
  if (dir === undefined) {
    throw new Error("diag 가 진단 폴더의 경로를 찍지 않았다");
  }
  const entries = readdirSync(dir).toSorted();
  // 아래 넷(파일 목록, 비밀 값, 개인 키, 로그 줄)은 soft 라, 하나가 깨져도 나머지를 같은 실행에서 본다.
  expect
    .soft(entries, "진단 폴더의 파일")
    .toEqual([
      expect.stringMatching(/^rag-engine-diag-[A-Za-z0-9._-]+\.json$/u),
      "status.txt",
      "versions.txt",
    ]);
  const files = entries.map((name) => ({ name, text: readFileSync(join(dir, name), "utf-8") }));

  const secrets = [...deploymentSecrets(bundle), { name: "계정 비밀번호", value: accountPassword }];
  // 실패 글에는 비밀 값이 아니라 이름만 남긴다.
  const leaked = secrets.filter(({ value }) => textsContaining(files, [value]).length > 0);
  expect
    .soft(
      leaked.map(({ name }) => name),
      "진단 폴더에 든 비밀 값",
    )
    .toEqual([]);
  expect.soft(textsContaining(files, ["PRIVATE KEY-----"]), "진단 폴더에 든 개인 키").toEqual([]);

  const logs = await logLines(bundle);
  // 로그를 읽지 못해 빈 목록이면 아래 단언은 늘 참이다.
  expect(logs.length).toBeGreaterThan(50);
  const values = secrets.map(({ value }) => value);
  const copied = textsContaining(files, logs).map((line) => redact(line, values));
  expect.soft(copied, "진단 폴더에 든 로그 줄").toEqual([]);
});

test("밖으로 열린 포트는 다섯이고 나머지는 서버 자신에서만 열려 있다", async () => {
  const ids = [
    ...(await runningContainerIds("agent-os")),
    ...(await runningContainerIds("rag-engine")),
  ];
  const printed = await succeed(
    "docker",
    ["inspect", "--format", "{{.HostConfig.NetworkMode}}\t{{json .NetworkSettings.Ports}}", ...ids],
    { timeoutMs: MINUTE_MS },
  );
  const containers = printed
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [mode, ports] = line.split("\t");
      const parsed: unknown = JSON.parse(ports ?? "");
      return { mode, ports: parsed };
    });
  // 호스트 네트워크를 쓰는 컨테이너는 발행 없이 서버의 포트를 연다.
  expect(containers.map(({ mode }) => mode)).not.toContain("host");
  expect(publishedPorts(containers.map(({ ports }) => ports)), "발행한 포트").toEqual({
    outward: [80, 443, 8443, 8444, 8445],
    local: [3000, 9443],
  });
});

test("link-search 의 토큰으로는 문서 검색 서버의 문서를 지우지 못하고 문서가 남는다", async () => {
  test.setTimeout(5 * MINUTE_MS);
  const { bundle } = deployment();
  const search = new Folder(bundle, "rag-engine");
  // 읽기 토큰으로는 문서 목록을 읽지 못해, 안내의 "첫 인증 토큰" 명령으로 관리용 토큰을 낸다.
  const issued = await search.inService("server", ["rag-engine", "bootstrap-token"], MINUTE_MS);
  const admin = /^\s*(\S{32,})\s*$/mu.exec(issued)?.[1];
  if (admin === undefined) {
    throw new Error("관리용 토큰을 읽지 못했다");
  }
  const listDocuments = async (): Promise<string> => {
    const listed = await callSearch(bundle, admin, "GET", "/api/v1/admin/documents?source=default");
    expect(listed.status).toBe(200);
    return listed.body;
  };
  const key = `${DOCUMENT_TITLE}.docx`;
  // 지운 문서도 목록에 남고 `deleted_at` 이 선다. 그래서 키가 목록에 있는지가 아니라 지운 시각을 본다.
  const deletedAt = async (): Promise<unknown> => {
    const documents = field(JSON.parse(await listDocuments()), "documents");
    if (!Array.isArray(documents)) {
      throw new Error("문서 목록에 documents 가 없다");
    }
    const found: unknown = documents.find((document: unknown) => field(document, "key") === key);
    if (found === undefined) {
      throw new Error(`목록에 ${key} 가 없다`);
    }
    return field(found, "deleted_at");
  };
  expect(await deletedAt()).toBeNull();

  const token = secretValue(bundle, "agent-os", "DOC_SEARCH_AUTHORIZATION");
  const refused = await callSearch(
    bundle,
    token,
    "DELETE",
    `/api/v1/ingest/documents?key=${encodeURIComponent(key)}`,
  );
  expect(refused.status, "읽기 토큰의 삭제 요청").toBe(403);
  expect(await deletedAt(), "읽기 토큰의 삭제 요청 뒤의 문서").toBeNull();
  // 대조: 같은 요청을 관리용 토큰으로 보내면 지워진다. 위의 403 이 주소나 키가 아니라 토큰의 권한에서 난 것이다.
  const removed = await callSearch(
    bundle,
    admin,
    "DELETE",
    `/api/v1/ingest/documents?key=${encodeURIComponent(key)}`,
  );
  expect(removed.status, "관리용 토큰의 삭제 요청").toBeLessThan(300);
  expect(await deletedAt()).not.toBeNull();
});

test("Agent OS 폴더에서 serve 를 직접 다시 만들어도 status 가 0 이다", async () => {
  test.setTimeout(5 * MINUTE_MS);
  const { bundle } = deployment();
  const agentOs = new Folder(bundle, "agent-os");
  const before = await agentOs.ensure(["ps", "--quiet", "serve"], MINUTE_MS);
  await agentOs.ensure(["up", "-d", "--force-recreate", "serve"], 3 * MINUTE_MS);
  expect(await agentOs.ensure(["ps", "--quiet", "serve"], MINUTE_MS)).not.toBe(before);
  await waitServeHealthy(bundle);
  expect(await manage(bundle, ["status"], MINUTE_MS)).toContain("이어져 있습니다.");
});

test("토큰이 거부되면 status 가 알아채고 link-search --replace 로 풀린다", async () => {
  test.setTimeout(10 * MINUTE_MS);
  const { bundle } = deployment();
  const search = new Folder(bundle, "rag-engine");
  // 관리 명령이 토큰을 바꾼 뒤 .env 에 적기 전에 끊긴 것과 같은 상태다. 새 토큰은 출력을 버린다.
  await search.ensure(
    ["exec", "-T", "server", "rag-engine", "create-reader-token", "agent-os", "--replace"],
    2 * MINUTE_MS,
  );
  const refused = await manageOutcome(bundle, ["status"], MINUTE_MS);
  expect(refused.code, "거부된 토큰의 status 종료 코드").toBe(1);
  expect(refused.stdout).toContain("거부됐습니다.");

  expect(await manage(bundle, ["link-search", "--replace"])).toContain("검색 토큰을 이었습니다.");
  await waitServeHealthy(bundle);
  expect(await manage(bundle, ["status"], MINUTE_MS)).toContain("이어져 있습니다.");
});

test("down 을 치면 컨테이너는 없어지고 데이터 볼륨과 잇는 네트워크는 남는다", async () => {
  test.setTimeout(10 * MINUTE_MS);
  const { bundle, accountPassword, modelKey } = deployment();
  // 내린 뒤에는 로그가 없다. 실패한 실행의 아티팩트로 남게 먼저 적는다. 끄기가 중간에 실패하면 거두기가 남은 컨테이너의
  // 로그를 또 적으므로, 덮이지 않게 파일 이름을 가른다.
  await saveLogs(bundle, [accountPassword, modelKey], "-before-down");
  const volumes = await volumeNames();
  expect(volumes).toEqual(expect.arrayContaining(DATA_VOLUMES));

  await manage(bundle, ["down"]);

  expect(await allContainerIds("agent-os")).toEqual([]);
  expect(await allContainerIds("rag-engine")).toEqual([]);
  expect(await volumeNames(), "끈 뒤의 볼륨").toEqual(volumes);
  await succeed("docker", ["network", "inspect", JOIN_NETWORK], { timeoutMs: MINUTE_MS });
});
