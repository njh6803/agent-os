// 평가 하나의 결과 화면(answer-eval 티켓 20). 그림 일곱 가운데 `run-b`는 `Summary`, `run-cond`는 `Conditions`, `run-live-sum`은
// `Running`, `run-stopped`(가)는 `Interrupted`, `run-repeat`는 `Repeated`, `run-dark`는 `Dark`다. `run-m`(375px)은 `run-b`와
// 같은 자료의 좁은 폭이라 따로 두지 않고 `Summary`를 찍는 좁은 폭(320) 사진이 그 그림이다(티켓 16의 `home-m` 과 같다).
// `Alerts`는 위에 서는 알림 넷이다. 틀 없이 그리고, 미리보기의 데코레이터가 본문 칸과 같은 컨테이너를 두른다.
//
// 시각 글자는 시간대에 따라 달라 play 가 글자를 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. 쓰기의 막힘과 다시 읽기,
// 권한의 행동은 페이지 시험(pages/EvaluationResultPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type { EvaluationDetail } from "../../api/evaluations";
import { EvaluationResult } from "./EvaluationResult";

const NUMBERS: EvaluationDetail["numbers"] = {
  search_hit: { first: 117, later: 15, denominator: 150 },
  source_hit: { numerator: 123, denominator: 150 },
  unlisted_source: { numerator: 3, denominator: 150 },
  unlisted_source_counted: true,
  tool_check: { numerator: 0, denominator: 0 },
  phrase_check: { numerator: 0, denominator: 0 },
  consistency: null,
  types: [
    { type: "개인정보", numerator: 22, denominator: 26 },
    { type: "공공데이터", numerator: 21, denominator: 25 },
    { type: "근로·주거", numerator: 21, denominator: 25 },
    { type: "문화", numerator: 20, denominator: 25 },
    { type: "소비자", numerator: 16, denominator: 22 },
    { type: "전파", numerator: 18, denominator: 27 },
  ],
  search_counts: [
    { searches: 0, or_more: false, runs: 0 },
    { searches: 1, or_more: false, runs: 109 },
    { searches: 2, or_more: false, runs: 31 },
    { searches: 3, or_more: false, runs: 9 },
    { searches: 4, or_more: false, runs: 3 },
  ],
  tool_failures: 2,
  first_failed_count: 3,
  rerun_count: 0,
  tool_call_count: 214,
  model_call_count: 369,
  input_tokens: 2_498_200,
  output_tokens: 114_280,
  duration_ms: 3_138_000,
  accuracy: { numerator: 39, denominator: 49 },
  ungrounded: { numerator: 4, denominator: 49 },
  verdicts: {
    criterion_slots: 50,
    judged_by_model: 47,
    judged_by_human: 2,
    no_answer: 1,
    not_judged: 0,
    tool_failure_judged: 2,
  },
  human_agreement: { numerator: 29, denominator: 32 },
  judge_input_tokens: 140_000,
  judge_output_tokens: 8_300,
};

const FINISHED: EvaluationDetail = {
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
  retry_runs: 3,
  retry_verdicts: 1,
  has_approved_tools: true,
  accuracy: { correct: 39, counted: 49, unjudged: 1 },
  worker_running: true,
  conditions: {
    agent_version: "0.1.0",
    model_id: "openai/gpt-oss-20b",
    model_version: "0.1.0",
    model_card: { license: "Apache-2.0", quantization: "MXFP4", gpu: "24GB급" },
    agent_os_version: "0.1.0-rc.9",
    approved_tools: [{ server: "doc-search", tool: "get_document" }],
    judge_model_id: "claude-opus-5-20261101",
    judge_instructions:
      "너는 AI 에이전트가 낸 답을 판정한다. 질문, 기대하는 답의 요지, 에이전트의 답, 에이전트가 도구로 받은 자료를 받아 두 가지를 가른다.\n\n1. 답이 맞나(correct). 답이 요지의 내용을 모두 담고 요지와 어긋나는 내용이 없으면 true다.\n2. 근거 없는 문장이 섞였나(ungrounded).",
  },
  denied_tools: [],
  numbers: NUMBERS,
  unread_pieces: false,
  settings_changed: null,
  judge_changed: null,
  pass_number: 1,
  last_run_by: "kim.dev",
  remaining_seconds: null,
};

/** 아직 돌지 않은 자리가 있는 평가의 숫자(그림 run-live-sum). */
const UNFINISHED_NUMBERS: EvaluationDetail["numbers"] = {
  ...NUMBERS,
  search_hit: null,
  source_hit: null,
  unlisted_source: null,
  tool_check: null,
  phrase_check: null,
  types: null,
  search_counts: null,
  tool_failures: 0,
  first_failed_count: 1,
  tool_call_count: 30,
  model_call_count: 55,
  input_tokens: 383_900,
  output_tokens: 17_360,
  accuracy: null,
  ungrounded: null,
  human_agreement: null,
  judge_input_tokens: 0,
  judge_output_tokens: 0,
};

const RUNNING: EvaluationDetail = {
  ...FINISHED,
  model: "gemma-4-26b",
  state: "running",
  started_at: "2026-12-23T06:32:00Z",
  finished_count: 24,
  failed_count: 1,
  retry_runs: 0,
  retry_verdicts: 0,
  accuracy: null,
  numbers: UNFINISHED_NUMBERS,
  remaining_seconds: 2_640,
};

const INTERRUPTED: EvaluationDetail = {
  ...RUNNING,
  version: 2,
  model: "gpt-oss-20b",
  state: "interrupted",
  interruption: "stopped",
  started_at: "2026-12-19T00:41:00Z",
  slot_count: 150,
  finished_count: 88,
  failed_count: 2,
  remaining_seconds: null,
};

const REPEATED: EvaluationDetail = {
  ...FINISHED,
  started_at: "2026-12-20T01:20:00Z",
  rounds: 3,
  slot_count: 465,
  finished_count: 465,
  failed_count: 6,
  retry_runs: 6,
  numbers: {
    ...NUMBERS,
    accuracy: { numerator: 117, denominator: 147 },
    ungrounded: { numerator: 18, denominator: 147 },
    human_agreement: null,
    verdicts: {
      criterion_slots: 150,
      judged_by_model: 147,
      judged_by_human: 0,
      no_answer: 3,
      not_judged: 0,
      tool_failure_judged: 0,
    },
    search_hit: { first: 350, later: 44, denominator: 450 },
    source_hit: { numerator: 371, denominator: 450 },
    unlisted_source: { numerator: 9, denominator: 450 },
    tool_check: { numerator: 40, denominator: 48 },
    phrase_check: { numerator: 45, denominator: 48 },
    first_failed_count: 8,
    rerun_count: 8,
    tool_failures: 9,
    input_tokens: 7_498_120,
    output_tokens: 343_240,
    duration_ms: 9_480_000,
    judge_input_tokens: 420_000,
    judge_output_tokens: 24_900,
    consistency: {
      search_hit: { numerator: 134, denominator: 142 },
      source_hit: { numerator: 131, denominator: 142 },
      tool_check: { numerator: 14, denominator: 16 },
      phrase_check: { numerator: 15, denominator: 16 },
      verdict: { numerator: 44, denominator: 49 },
    },
  },
};

const meta = {
  title: "Organisms/EvaluationResult",
  component: EvaluationResult,
  args: {
    data: FINISHED,
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    tab: "summary",
    onTabChange: fn(),
    permissions: { manage: true, decideApprovals: true },
    actions: { stop: fn(), resume: fn(), retry: fn() },
    onCompare: fn(),
    download: fn(),
  },
} satisfies Meta<typeof EvaluationResult>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Summary: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(
      "공개 문서 질문 판 3",
    );
    await expect(canvas.getByRole("tab", { name: "요약" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  },
};

export const Dark: Story = {
  globals: { mode: "dark" },
};

export const Conditions: Story = {
  args: { tab: "conditions", preview: { instructionsShown: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("table", { name: "모델카드" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "쓴 지시문 접기" })).toBeVisible();
  },
};

export const Running: Story = {
  args: { data: RUNNING },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "중지" })).toBeVisible();
    await expect(canvas.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "24");
  },
};

export const Interrupted: Story = {
  args: { data: INTERRUPTED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "이어 돌리기" })).toBeVisible();
  },
};

export const Repeated: Story = {
  args: { data: REPEATED },
};

export const Alerts: Story = {
  args: {
    data: {
      ...FINISHED,
      settings_changed: { changed: 75, total: 155 },
      judge_changed: { changed: 3, total: 50 },
      unread_pieces: true,
      denied_tools: [
        { tool: "doc-search:get_document", count: 12 },
        // 서버 이름은 빈칸 없이 63자까지 된다(sdk 의 ids). 좁은 폭에서도 알림 안에서 줄이 바뀌어야 한다
        { tool: `${"a".repeat(63)}:get_document`, count: 1 },
      ],
    },
  },
};

/** 내려받는 창(그림 report). 요약 탭 위에 뜬다. */
export const ReportDialogOpen: Story = {
  args: { preview: { reportOpen: true } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("dialog", { name: "평가 보고서 내려받기" })).toBeVisible();
    await expect(body.getByRole("radio", { name: "HTML" })).toBeChecked();
  },
};
