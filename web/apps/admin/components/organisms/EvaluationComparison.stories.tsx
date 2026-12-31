// 평가 둘 견주기 화면(answer-eval 티켓 23, 그림 compare·compare-warn). 넓은 폭과 좁은 폭, 라이트와 다크로 찍는다.

import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type { Evaluation, EvaluationComparison as Compared } from "../../api/evaluations";
import { EvaluationComparison } from "./EvaluationComparison";

function row(changes: Partial<Evaluation>): Evaluation {
  return {
    id: "11111111-0000-4000-8000-000000000001",
    set_id: "22222222-0000-4000-8000-000000000001",
    set_name: "공개 문서 질문",
    version: 3,
    agent: "assistant",
    model: "gpt-oss-20b",
    judge_model: "claude-opus-5-5",
    rounds: 1,
    state: "finished",
    interruption: null,
    ahead: null,
    started_at: "2026-12-22T07:04:00Z",
    started_by: "kim.dev",
    slot_count: 155,
    finished_count: 155,
    failed_count: 3,
    criterion_count: 50,
    retry_runs: 0,
    retry_verdicts: 0,
    has_approved_tools: false,
    accuracy: { correct: 39, counted: 49, unjudged: 1 },
    ...changes,
  };
}

const OTHER = row({});
const BASE = row({
  id: "11111111-0000-4000-8000-000000000002",
  model: "claude-opus-5",
  started_at: "2026-12-21T05:20:00Z",
  failed_count: 1,
  accuracy: { correct: 46, counted: 50, unjudged: 0 },
});
const RUNNING = row({
  id: "11111111-0000-4000-8000-000000000003",
  model: "gemma-4-26b",
  state: "running",
  finished_count: 24,
  accuracy: null,
  started_at: "2026-12-23T06:32:00Z",
});
const ROWS = [RUNNING, OTHER, BASE];

function side(
  changes: Partial<Compared["numbers"]["accuracy"]["base"] & object>,
): NonNullable<Compared["numbers"]["accuracy"]["base"]> {
  return {
    numerator: 46,
    denominator: 50,
    judged_by_model: 50,
    judged_by_human: 0,
    unjudged: 0,
    no_answer: 0,
    not_judged: 0,
    tool_failure_judged: 0,
    ...changes,
  };
}

const NO_NOTICES = {
  version_differs: false,
  judge_differs: false,
  human_verdicts_differ: false,
  tool_failures: false,
  settings_changed: false,
};

const TYPES = [
  ["개인정보", 22, 25],
  ["공공데이터", 21, 24],
  ["근로·주거", 21, 24],
  ["문화", 20, 22],
  ["소비자", 16, 20],
  ["전파", 18, 21],
] as const;

function item(
  id: string,
  type: string,
  request: string,
  base: "right" | "wrong",
  other: "right" | "wrong" | "failed",
  change: Compared["items"][number]["change"],
): Compared["items"][number] {
  const outcome = (value: "right" | "wrong" | "failed") => ({
    good: value === "right" ? 1 : 0,
    measured: 1,
    failed: value === "failed" ? 1 : 0,
  });
  return { item_id: id, type, request, base: outcome(base), other: outcome(other), change };
}

const COMPARED: Compared = {
  base: BASE,
  other: OTHER,
  notices: NO_NOTICES,
  numbers: {
    accuracy: {
      base: side({}),
      other: side({ numerator: 25, denominator: 32, judged_by_model: 32, unjudged: 17 }),
      difference: 25 / 32 - 46 / 50,
    },
    search_hit: {
      base: { numerator: 143, denominator: 154 },
      other: { numerator: 132, denominator: 150 },
      difference: 132 / 150 - 143 / 154,
    },
    source_hit: {
      base: { numerator: 139, denominator: 154 },
      other: { numerator: 123, denominator: 150 },
      difference: 123 / 150 - 139 / 154,
    },
    ungrounded: {
      base: { numerator: 2, denominator: 50 },
      other: { numerator: 4, denominator: 32 },
      difference: 4 / 32 - 2 / 50,
    },
    failed: { base: 1, other: 3, difference: 2 },
    duration_ms: { base: 1_864_000, other: 3_138_000, difference: 1_274_000 },
    tokens: { base: 2_187_900, other: 2_612_480, difference: 424_580 },
  },
  types: TYPES.map(([type, other, base]) => ({
    type,
    base: { numerator: base, denominator: 26 },
    other: { numerator: other, denominator: 26 },
  })),
  counts: { all: 155, worse: 24, better: 6, same: 125, incomparable: 0 },
  items: [
    item(
      "priv-09",
      "개인정보",
      "하드디스크 같은 저장장치의 내용을 자기장으로 지워 버리는 장비를 쓰는 것도 허용되는 파기 방법인가요?",
      "right",
      "wrong",
      "worse",
    ),
    item(
      "cult-08",
      "문화",
      "저작권위원회에서 일하는 비상근 위원은 보수를 받나요, 아니면 다른 지원이 있나요?",
      "right",
      "failed",
      "worse",
    ),
    item(
      "cult-03",
      "문화",
      "저작권을 침해당했을 때 실제 손해액 대신 청구할 수 있는 법정손해배상은 최대 얼마까지인가요?",
      "wrong",
      "right",
      "better",
    ),
    item(
      "priv-01",
      "개인정보",
      "열네 살이 채 안 된 어린이의 정보를 처리해야 할 때, 누구에게 동의를 받아야 하나요?",
      "right",
      "right",
      "same",
    ),
  ],
};

const meta = {
  title: "Organisms/EvaluationComparison",
  component: EvaluationComparison,
  args: {
    data: COMPARED,
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    rows: ROWS,
    base: BASE.id,
    other: OTHER.id,
    onPick: fn(),
    onSwap: fn(),
    permissions: { manage: true, decideApprovals: true },
    download: fn(),
  },
} satisfies Meta<typeof EvaluationComparison>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Comparison: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("평가 둘 견주기");
    await expect(canvas.getByRole("button", { name: "내려받기" })).toBeVisible();
  },
};

export const Dark: Story = {
  globals: { mode: "dark" },
};

export const VersionDiffers: Story = {
  args: {
    data: {
      ...COMPARED,
      notices: { ...NO_NOTICES, version_differs: true },
      base: { ...BASE, version: 2, slot_count: 150, finished_count: 150 },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("평가 세트의 판이 다르다")).toBeVisible();
  },
};

export const AllNotices: Story = {
  args: {
    data: {
      ...COMPARED,
      base: { ...BASE, version: 2, slot_count: 150, finished_count: 150 },
      notices: {
        version_differs: true,
        judge_differs: true,
        human_verdicts_differ: true,
        tool_failures: true,
        settings_changed: true,
      },
    },
  },
};

export const NotPicked: Story = {
  args: { data: null, base: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("combobox", { name: "기준" })).toBeVisible();
  },
};

/** '평가 관리' 권한이 없는 계정. 내려받기가 없고 견주기와 둘을 바꾸기는 남는다. 지금은 만들 수 없는 계정이다. */
export const Viewer: Story = {
  args: { permissions: { manage: false, decideApprovals: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "내려받기" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "둘을 바꾸기" })).toBeVisible();
  },
};
