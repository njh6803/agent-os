// 판정 화면(answer-eval 티켓 22). 그림 넷 가운데 `judge-b`는 `Open`, `judge-closed`는 `ListClosed`, `judge-done`은 `Done`이다.
// `judge-m`(375px)은 `judge-b`와 같은 자료의 좁은 폭이라 따로 두지 않고 `Open`을 찍는 좁은 폭(320) 사진이 그 그림이다(티켓
// 20 의 `run-m` 과 같다). 그 폭에서 왼쪽 목록은 접힌 채 선다. `Decided`는 사람의 판정이 있는 답, `NoPermission`은 '평가
// 관리' 권한이 없는 계정이다. 틀 없이 그리고, 미리보기의 데코레이터가 본문 칸과 같은 컨테이너를 두른다.
//
// 시각 글자는 시간대에 따라 달라 play 가 글자를 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. 저장과 글쇠, 거르기, 상태의
// 행동은 페이지 시험(pages/EvaluationJudgePage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type {
  EvaluationAnswer,
  EvaluationAnswerRow,
  EvaluationDetail,
} from "../../api/evaluations";
import { EvaluationJudge } from "./EvaluationJudge";

const DETAIL: EvaluationDetail = {
  id: "11111111-0000-4000-8000-000000000001",
  set_id: "22222222-0000-4000-8000-000000000001",
  set_name: "공개 문서 질문",
  version: 3,
  agent: "assistant",
  model: "gpt-oss-20b",
  judge_model: "claude-opus-5",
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
  worker_running: true,
  conditions: {
    agent_version: "0.1.0",
    model_id: "openai/gpt-oss-20b",
    model_version: "0.1.0",
    model_card: { license: "Apache-2.0", quantization: "MXFP4", gpu: "24GB급" },
    agent_os_version: "0.1.0-rc.9",
    approved_tools: [],
    judge_model_id: "claude-opus-5-20261101",
    judge_instructions: "너는 AI 에이전트가 낸 답을 판정한다.",
  },
  denied_tools: [],
  numbers: {
    search_hit: { first: 117, later: 15, denominator: 150 },
    source_hit: { numerator: 123, denominator: 150 },
    unlisted_source: { numerator: 3, denominator: 150 },
    unlisted_source_counted: true,
    tool_check: { numerator: 0, denominator: 0 },
    phrase_check: { numerator: 0, denominator: 0 },
    consistency: null,
    types: [{ type: "소비자", numerator: 16, denominator: 22 }],
    search_counts: [{ searches: 1, or_more: false, runs: 109 }],
    tool_failures: 0,
    first_failed_count: 3,
    rerun_count: 0,
    tool_call_count: 214,
    model_call_count: 369,
    input_tokens: 2_498_200,
    output_tokens: 114_280,
    duration_ms: 3_138_000,
    accuracy: { numerator: 37, denominator: 49 },
    ungrounded: { numerator: 6, denominator: 49 },
    verdicts: {
      criterion_slots: 50,
      judged_by_model: 0,
      judged_by_human: 49,
      no_answer: 1,
      not_judged: 0,
      tool_failure_judged: 0,
    },
    human_agreement: { numerator: 45, denominator: 49 },
    judge_input_tokens: 140_000,
    judge_output_tokens: 8_300,
  },
  unread_pieces: false,
  settings_changed: null,
  judge_changed: null,
  pass_number: 1,
  last_run_by: "kim.dev",
  remaining_seconds: null,
};

const ANSWER: EvaluationAnswer = {
  run_id: "run-cons-16",
  item_id: "cons-16",
  round: 1,
  type: "소비자",
  request:
    "표준약관을 마련하라는 권고를 받은 사업자가 넉 달 안에 조치하지 않으면 공정위는 어떻게 할 수 있나요?",
  criterion:
    "권고를 받은 날부터 4개월 안에 필요한 조치를 하지 않으면, 거래 당사자와 소비자단체 등의 의견을 듣고 관계 부처와 협의해 표준이 될 약관을 제정하거나 개정할 수 있다.",
  expected_documents: ["약관규제법"],
  model: "gpt-oss-20b",
  duration_ms: 18_000,
  record: {
    answer:
      "공정거래위원회는 그 사업자에게 시정명령을 내리고, 따르지 않으면 과태료를 부과할 수 있습니다.\n\n출처\n\n1. 약관규제법, 제19조의3(표준약관) (갱신일 2026-08-02)",
    pieces: [
      {
        search: 1,
        document: "약관규제법",
        title: "제19조의3(표준약관)",
        updated_at: "2026-08-02",
        text: "공정거래위원회는 사업자 및 사업자단체가 제3항의 권고를 받은 날부터 4개월 이내에 필요한 조치를 하지 아니하면 표준이 될 약관을 제정 또는 개정할 수 있다.",
      },
      {
        search: 1,
        document: "약관규제법",
        title: "제17조의2(시정 조치)",
        updated_at: "2026-08-02",
        text: "공정거래위원회는 시정을 권고하거나 명할 수 있다.",
      },
    ],
    other_results: [{ tool: "get_document", content: "약관의 규제에 관한 법률 전문" }],
  },
  verdict: {
    correct: false,
    ungrounded: true,
    reason: "시정명령과 과태료는 검색한 조각에 없고, 관계 부처의 협의가 빠졌다.",
  },
  unjudged_reason: null,
  human_verdict: null,
};

const DECIDED: EvaluationAnswer = {
  ...ANSWER,
  human_verdict: {
    correct: true,
    ungrounded: false,
    reason: "요지의 내용을 모두 담았다.",
    account: "kim.dev",
    decided_at: "2026-12-23T03:10:00Z",
  },
};

const ROWS: EvaluationAnswerRow[] = [
  row({ itemId: "open-21", correct: false }),
  row({ itemId: "open-22", correct: true }),
  row({ itemId: "cult-03", correct: true }),
  row({ itemId: "cons-16", correct: false }),
  row({ itemId: "radi-02", correct: null }),
];

function row({
  itemId,
  correct,
}: {
  readonly itemId: string;
  readonly correct: boolean | null;
}): EvaluationAnswerRow {
  return {
    run_id: `run-${itemId}`,
    item_id: itemId,
    round: 1,
    request: "요청",
    verdict: correct === null ? null : { correct, ungrounded: false, reason: "" },
    human_verdict: null,
  };
}

const DATA = {
  detail: DETAIL,
  answers: {
    show: "all" as const,
    counts: { all: 49, unseen: 47, incorrect: 7, unjudged: 1 },
    answers: ROWS,
  },
};

const DONE_DATA = {
  detail: DETAIL,
  answers: {
    show: "all" as const,
    counts: { all: 49, unseen: 0, incorrect: 12, unjudged: 0 },
    answers: ROWS,
  },
};

function read(data: EvaluationAnswer) {
  return { data, error: undefined, isValidating: false, onRefresh: fn() };
}

const meta = {
  title: "Organisms/EvaluationJudge",
  component: EvaluationJudge,
  args: {
    data: DATA,
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    evaluationId: DETAIL.id,
    show: "all",
    onShowChange: fn(),
    selection: { view: "answer", selected: ANSWER.run_id },
    onSelect: fn(),
    answer: read(ANSWER),
    permissions: { manage: true, decideApprovals: true },
    actions: { save: fn(), revert: fn() },
  },
} satisfies Meta<typeof EvaluationJudge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("판정");
    await expect(canvas.getByRole("button", { name: "저장하고 다음" })).toBeDisabled();
  },
};

export const ListClosed: Story = {
  args: { preview: { list: "closed" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "목록 펴기" })).toBeVisible();
    await expect(canvas.queryByRole("list", { name: "판정할 답" })).toBeNull();
  },
};

export const Done: Story = {
  args: { data: DONE_DATA, selection: { view: "done" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "모든 답을 사람이 봤다" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "결과 보기" })).toBeVisible();
  },
};

export const Decided: Story = {
  globals: { mode: "dark" },
  args: { answer: read(DECIDED) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "모델의 판정으로 되돌리기" })).toBeVisible();
  },
};

export const NoPermission: Story = {
  args: {
    answer: read(DECIDED),
    permissions: { manage: false, decideApprovals: false },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("판정을 고치려면 '평가 관리' 권한이 필요하다")).toBeVisible();
  },
};
