// 평가 시작 창의 페이지 시험이 쓰는 값과 가짜 서버(answer-eval 티켓 19). 응답 본문은 생성 타입으로 적어 계약이
// 바뀌면 컴파일에서 깨진다. 평가 목록과 세트 목록은 `serveEvaluations`(`./evaluations`)가 답하고, 여기는 시작 창만 읽는
// 셋(플러그인, 평가 세트의 판, 에이전트의 도구)과 시작 요청을 답한다.

import type { components } from "@agent-os/api-client";
import { http, HttpResponse } from "msw";
import type { EvaluationAgent, EvaluationSetVersion } from "../api/evaluations";
import type { PluginRow } from "../api/plugins";
import { evaluation } from "./evaluations";
import { api, network } from "./network";

type Manifest = components["schemas"]["PluginManifest"];

function manifest(kind: Manifest["kind"], name: string, extra: Partial<Manifest> = {}): Manifest {
  return {
    schema_version: "1",
    kind,
    name,
    version: "0.1.0",
    entrypoint: null,
    mcp: [],
    requires_approval: [],
    conversation_limit: null,
    max_turns: null,
    max_tool_calls: null,
    model: null,
    skills: [],
    provider: null,
    model_id: null,
    max_tokens: null,
    temperature: null,
    receive: null,
    base_url: null,
    api_key_env: null,
    server: null,
    ...extra,
  };
}

export function agentPlugin(
  name: string,
  { model = null, enabled = true }: { model?: string | null; enabled?: boolean } = {},
): PluginRow {
  return { kind: "agent", name, enabled, manifest: manifest("agent", name, { model }) };
}

export function modelPlugin(
  name: string,
  {
    provider = "anthropic",
    base_url = null,
    enabled = true,
  }: {
    provider?: components["schemas"]["ModelProvider"];
    base_url?: string | null;
    enabled?: boolean;
  } = {},
): PluginRow {
  return {
    kind: "model",
    name,
    enabled,
    manifest: manifest("model", name, { provider, base_url, model_id: name }),
  };
}

/** 그림의 플러그인. 모델 셋 가운데 `gemma-4-26b` 는 꺼 두었다. */
export const PLUGINS: readonly PluginRow[] = [
  agentPlugin("assistant"),
  agentPlugin("calc", { model: "claude-opus-5" }),
  modelPlugin("gpt-oss-20b", {
    provider: "openai-compatible",
    base_url: "http://gpu-01.internal:8000/v1",
  }),
  modelPlugin("gemma-4-26b", { enabled: false }),
  modelPlugin("claude-opus-5"),
];

/** 그림의 도구. `list_knowledge_bases` 는 운영자 규칙이 막았다. */
export const AGENT_TOOLS: EvaluationAgent = {
  servers: ["docs"],
  tools: [
    { server: "docs", tool: "get_document", blocked: false, written_in: ["rules"] },
    { server: "docs", tool: "list_knowledge_bases", blocked: true, written_in: ["rules"] },
  ],
};

/** 판 3(최신)의 세트. 항목 155개, 판정 기준 50개, 읽는 법이 있다. */
export function setVersion(changes: Partial<EvaluationSetVersion> = {}): EvaluationSetVersion {
  return {
    id: "22222222-0000-4000-8000-000000000001",
    name: "공개 문서 질문",
    version: 3,
    latest_version: 3,
    item_count: 155,
    criterion_count: 50,
    saved_at: "2026-12-20T15:12:00Z",
    saved_by: "kim.dev",
    evaluation_count: 0,
    has_reading: true,
    versions: [3, 2].map((version) => ({
      version,
      saved_at: "2026-12-20T15:12:00Z",
      saved_by: "kim.dev",
      item_count: 155,
      criterion_count: 50,
    })),
    settings: {
      judging_instructions: "",
      reading: {
        document: "",
        source_line: "",
        text: "",
        title: "",
        tool: "",
        updated_at: "",
      },
    },
    items: [],
    default_instructions: { with_reading: "", without_reading: "" },
    ...changes,
  };
}

export interface StartServer {
  /** 시작 요청의 본문들. */
  readonly starts: unknown[];
}

interface Options {
  readonly plugins?: readonly PluginRow[];
  readonly tools?: EvaluationAgent;
  /** 판 번호를 받아 그 판을 답한다. 주지 않으면 `setVersion()` 이다. */
  readonly version?: (asked: number | null) => EvaluationSetVersion;
}

export function serveStart({
  plugins = PLUGINS,
  tools = AGENT_TOOLS,
  version = () => setVersion(),
}: Options = {}): StartServer {
  const server: StartServer = { starts: [] };
  network.use(
    http.get(api("/plugins"), () => HttpResponse.json([...plugins])),
    http.get(api("/evaluation-agents/:name"), () => HttpResponse.json(tools)),
    http.get(api("/evaluation-sets/:id"), ({ request }) => {
      const asked = new URL(request.url).searchParams.get("version");
      return HttpResponse.json(version(asked === null ? null : Number(asked)));
    }),
    http.post(api("/evaluations"), async ({ request }) => {
      server.starts.push(await request.json());
      return HttpResponse.json(evaluation({ state: "queued" }), { status: 202 });
    }),
  );
  return server;
}
