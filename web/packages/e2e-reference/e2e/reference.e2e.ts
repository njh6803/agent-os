// 통합 배포 e2e 의 사례(deploy-package 티켓 13). 준비(stack.ts)가 설치부터 문서 넣기까지 친 배포를, 운영자의 "1시간의 길"의
// 브라우저 단계(첫 사이트 등록과 질문)로 지난 뒤, 두 서버가 이어진 모습을 본다. 파일 안의 사례는 차례로 돈다
// (playwright.config.ts 의 workers 1). 운영의 일(백업, 진단, 토큰 바꾸기, 끄기)은 티켓 14 가 잇는다.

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
import { Folder, operatorEnv } from "./folder.ts";

const ANSWER_TIMEOUT_MS = 120_000;
const HEALTHY_TIMEOUT_MS = 120_000;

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
    const target = fieldOf(row, "target");
    const body = fieldOf(row, "body");
    if (typeof target !== "string" || !target.endsWith("/chat/completions")) {
      continue;
    }
    if (typeof body !== "string") {
      throw new Error("받은 대화 요청의 본문이 글자가 아니다");
    }
    const messages = fieldOf(JSON.parse(body), "messages");
    if (!Array.isArray(messages)) {
      throw new Error("받은 대화 요청에 messages 가 없다");
    }
    chats.push(messages);
  }
  return chats;
}

function fieldOf(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const field: unknown = Reflect.get(value, key);
  return field;
}

/** 메시지 가운데 도구 결과의 글. */
function toolResults(messages: readonly unknown[]): readonly string[] {
  return messages
    .filter((message) => fieldOf(message, "role") === "tool")
    .map((message) => JSON.stringify(fieldOf(message, "content")));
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
  const agentOs = new Folder(bundle, "agent-os");
  // link-search 는 serve 를 다시 만들고 기다리지 않는다. 건강해진 뒤에 본다(티켓 08 이 넘긴 것).
  await expect
    .poll(
      async () => (await agentOs.ensure(["ps", "--format", "{{.Health}}", "serve"], 60_000)).trim(),
      { timeout: HEALTHY_TIMEOUT_MS },
    )
    .toBe("healthy");
  const printed = await succeed("bash", ["manage.sh", "status"], {
    cwd: bundle,
    env: operatorEnv(),
    timeoutMs: 60_000,
  });
  expect(printed).toContain("이어져 있습니다.");
});
