// 평가 시작 창(answer-eval 티켓 19, 그림 start-1, start-steps, start-states). 그림의 단계와 상태마다 하나씩이다. 창은 `body` 에
// 포털로 서므로 데코레이터가 이름만 든 본문을 뒤에 둔다. 고르고 시작하는 흐름과 알림의 글은 페이지 시험
// (pages/EvalsPage.start.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import type { EvaluationAgent, EvaluationSet, EvaluationSetVersion } from "../../api/evaluations";
import type { PluginRow } from "../../api/plugins";
import { StartEvaluationDialog, type StartChoices } from "./StartEvaluationDialog";

type Manifest = Extract<PluginRow, { manifest: unknown }>["manifest"];

function plugin(
  kind: "agent" | "model",
  name: string,
  { enabled = true, ...extra }: Partial<Manifest> & { enabled?: boolean } = {},
): PluginRow {
  return {
    kind,
    name,
    enabled,
    manifest: {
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
    },
  };
}

const PLUGINS: readonly PluginRow[] = [
  plugin("agent", "assistant"),
  plugin("agent", "calc", { model: "claude-opus-5" }),
  plugin("model", "gpt-oss-20b", {
    provider: "openai-compatible",
    base_url: "http://gpu-01.internal:8000/v1",
  }),
  plugin("model", "gemma-4-26b", { enabled: false, provider: "anthropic" }),
  plugin("model", "claude-opus-5", { provider: "anthropic" }),
];

function set(id: string, name: string): EvaluationSet {
  return {
    id,
    name,
    version: 3,
    item_count: 155,
    criterion_count: 50,
    saved_at: "2026-12-20T15:12:00Z",
    saved_by: "kim.dev",
    evaluation_count: 0,
    has_reading: true,
  };
}

const SETS: readonly EvaluationSet[] = [
  set("docs", "공개 문서 질문"),
  set("outside", "범위 밖 질문"),
  set("calc", "도구 호출 확인"),
];

function version(changes: Partial<EvaluationSetVersion> = {}): EvaluationSetVersion {
  return {
    ...set("docs", "공개 문서 질문"),
    latest_version: 3,
    versions: [3, 2, 1].map((number) => ({
      version: number,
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

const AGENT: EvaluationAgent = {
  servers: ["docs"],
  tools: [
    { server: "docs", tool: "get_document", blocked: false, written_in: ["rules"] },
    { server: "docs", tool: "list_knowledge_bases", blocked: true, written_in: ["rules"] },
  ],
};

const CHOICES: StartChoices = { sets: SETS, plugins: PLUGINS, ahead: 0, workerRunning: true };
const CARD = { license: "Apache-2.0", quantization: "MXFP4", gpu: "24GB급" };
const PICKED = { checked: ["docs:get_document"], added: [] };

const meta = {
  title: "organisms/StartEvaluationDialog",
  component: StartEvaluationDialog,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <>
        <main className="p-4">
          <h1 className="text-title">평가</h1>
        </main>
        <Story />
      </>
    ),
  ],
  args: {
    choices: { data: CHOICES, error: undefined },
    target: { setId: "docs", version: null, agent: "assistant" },
    onTargetChange: fn(),
    setVersion: { data: version(), error: undefined },
    agentInfo: { data: AGENT, error: undefined },
    permissions: { manage: true, decideApprovals: true },
    onStart: fn(async () => {}),
    onClose: fn(),
  },
} satisfies Meta<typeof StartEvaluationDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

function dialog() {
  return within(screen.getByRole("dialog", { name: "평가 시작" }));
}

/** 1단계. 평가 세트와 판과 에이전트를 고른다. 판 아래에 항목과 판정 기준의 수가 선다. */
export const SetAndAgent: Story = {
  play: async () => {
    await expect(dialog().getByText("항목 155개, 판정 기준 50개.")).toBeVisible();
    await expect(dialog().getByRole("button", { name: "다음" })).toBeEnabled();
  },
};

/** 2단계. 모델과 판정 모델을 고르고 모델카드를 적는다. 꺼진 모델은 고를 수 없다. */
export const Model: Story = {
  args: { preview: { step: 2, model: "gpt-oss-20b", judge: "claude-opus-5", card: CARD } },
  play: async () => {
    await expect(dialog().getByRole("combobox", { name: "판정 모델" })).toHaveValue(
      "claude-opus-5",
    );
  },
};

/** 3단계. 반복 횟수와 미리 승인할 도구. 막힌 도구는 까닭과 함께 고를 수 없다. */
export const HowToRun: Story = {
  args: { preview: { step: 3, model: "gpt-oss-20b", judge: "claude-opus-5", tools: PICKED } },
  play: async () => {
    await expect(dialog().getByRole("checkbox", { name: "get_document" })).toBeChecked();
    await expect(dialog().getByRole("checkbox", { name: "list_knowledge_bases" })).toBeDisabled();
  },
};

/** 4단계. 고른 것을 모두 보이고 이 평가가 가져올 일을 알린다. */
export const Confirm: Story = {
  args: {
    choices: { data: { ...CHOICES, ahead: 2 }, error: undefined },
    preview: { step: 4, model: "gpt-oss-20b", judge: "claude-opus-5", card: CARD, tools: PICKED },
  },
  play: async () => {
    await expect(
      dialog().getByText("실행 155번(항목 155개 × 1회), 판정 모델 호출 50번"),
    ).toBeVisible();
    await expect(dialog().getByText("앞에 평가 2개가 있다")).toBeVisible();
  },
};

/** (가) 매니페스트에 모델이 적힌 에이전트를 골랐다. */
export const ModelFixedByManifest: Story = {
  args: {
    target: { setId: "docs", version: null, agent: "calc" },
    preview: { step: 2, judge: "claude-opus-5" },
  },
  play: async () => {
    await expect(dialog().getByRole("combobox", { name: "모델" })).toBeDisabled();
  },
};

/** (나) '승인 결정' 권한이 없는 계정이 열었다. */
export const NoApprovalPermission: Story = {
  args: {
    permissions: { manage: true, decideApprovals: false },
    preview: { step: 3, model: "gpt-oss-20b", judge: "claude-opus-5" },
  },
  play: async () => {
    await expect(dialog().getByRole("checkbox", { name: "get_document" })).toBeDisabled();
    await expect(
      dialog().getByText("미리 승인하려면 ‘승인 결정’ 권한이 있어야 한다."),
    ).toBeVisible();
  },
};

/** (다) 판정 기준이 없는 평가 세트를 골랐다. */
export const NoCriteria: Story = {
  args: {
    setVersion: { data: version({ criterion_count: 0 }), error: undefined },
    preview: { step: 2, model: "gpt-oss-20b", card: CARD },
  },
  play: async () => {
    await expect(
      dialog().getByText("이 세트에는 판정 기준이 없어 판정 모델을 쓰지 않는다."),
    ).toBeVisible();
  },
};

/**
 * (라) worker가 떠 있지 않다. 알림은 명세의 표 차례라 worker 알림이 맨 아래에 선다. 창이 화면보다 길면 사진은 아래를 담지
 * 못해, 넓은 폭(1280) 사진에 worker 알림이 남게 판정 기준과 미리 승인한 도구가 없는 평가로 그린다. 좁은 폭(320) 사진에는
 * 남지 않아 play 가 그 글이 선 것을 본다.
 */
export const WorkerAbsent: Story = {
  args: {
    choices: { data: { ...CHOICES, workerRunning: false }, error: undefined },
    setVersion: { data: version({ criterion_count: 0 }), error: undefined },
    preview: { step: 4, model: "gpt-oss-20b", card: CARD },
  },
  play: async () => {
    await expect(dialog().getByText("평가를 돌리는 worker가 떠 있지 않다")).toBeVisible();
  },
};
