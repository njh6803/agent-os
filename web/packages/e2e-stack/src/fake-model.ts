// 조금씩 보내는 가짜 모델 서버(answer-streaming 명세 "이음매와 사례" 5). 서버의 시험이 쓰는 `tests/adapters/fake_model_server.py` 를
// 혼자 뜨는 진입점으로 띄운다. 대본의 답 하나는 첫 글까지 보낸 뒤 문(파일 하나)이 생길 때까지 기다려, 브라우저 시험이 답이
// 반쯤 온 화면을 붙잡아 본다. 그것을 가리키는 모델 파일과, 모델을 표시해서 부르는 에이전트도 여기서 쓴다. 지금은 위젯 e2e 가
// 쓰고, 관리 화면과 멈추기의 사례(answer-streaming 티켓 08·12)가 함께 쓴다.

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { until } from "./process.ts";
import { REPO } from "./serve.ts";
import type { Stack } from "./stack.ts";

/** 모델의 글을 질문한 사람에게 보인다고 표시해 부르고, 그 글을 그대로 답으로 내는 에이전트. */
export const WRITER_AGENT = "writer";
const WRITER_MODEL = "slow-fake";
const FIXTURE = join(REPO, "tests", "adapters", "fake_model_server.py");
const LISTENING = /^listening (\d+)/m;

/** 대본의 답 하나. `pieces` 의 첫 글까지 보낸 뒤 `gate` 파일이 생길 때까지 기다렸다가 나머지를 보낸다. */
export interface GatedReply {
  readonly pieces: readonly string[];
  readonly gate: string;
}

/** 가짜 모델 서버를 띄우고 서는 것을 기다려 모델 파일의 `base_url` 로 쓸 주소를 준다. 답은 요청이 오는 차례로 하나씩 쓴다. */
export async function startFakeModel(
  stack: Stack,
  python: string,
  replies: readonly GatedReply[],
): Promise<string> {
  const script = join(stack.work, "fake-model.json");
  writeFileSync(script, JSON.stringify({ models: [WRITER_MODEL], replies }));
  const server = stack.launch(
    "fake-model",
    python,
    ["-I", "-X", "utf8", FIXTURE, "--script", script],
    tmpdir(),
    { ...process.env },
  );
  const port = await until(
    server,
    "가짜 모델 서버가 서지 않았다",
    () => LISTENING.exec(server.output())?.[1] ?? null,
  );
  return `http://127.0.0.1:${port}/v1`;
}

/** `root` 에 `WRITER_AGENT` 와, 그것이 쓰는 `baseUrl` 의 가짜 모델 파일을 쓴다. */
export function writeWriterAgent(root: string, baseUrl: string): void {
  const write = (path: string, lines: readonly string[]): void => {
    const file = join(root, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, [...lines, ""].join("\n"));
  };
  write(`models/${WRITER_MODEL}/plugin.toml`, [
    'schema_version = "1"',
    'kind = "model"',
    `name = "${WRITER_MODEL}"`,
    'version = "0.1.0"',
    'provider = "openai-compatible"',
    `model_id = "${WRITER_MODEL}"`,
    `base_url = ${JSON.stringify(baseUrl)}`,
  ]);
  write(`agents/${WRITER_AGENT}/plugin.toml`, [
    'schema_version = "1"',
    'kind = "agent"',
    `name = "${WRITER_AGENT}"`,
    'version = "0.1.0"',
    'entrypoint = "agent:Agent"',
    `model = "${WRITER_MODEL}"`,
  ]);
  write(`agents/${WRITER_AGENT}/agent.py`, [
    "from collections.abc import AsyncIterator",
    "",
    "from agent_os.sdk import AgentContext, Event, RunFinished",
    "",
    "",
    "class Agent:",
    "    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:",
    '        answer = await ctx.llm(request, audience="user")',
    "        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)",
  ]);
}
