// 평가 하나의 결과 화면(answer-eval 티켓 20). 그림 일곱 가운데 `run-b`는 `Summary`, `run-cond`는 `Conditions`, `run-live-sum`은
// `Running`, `run-stopped`(가)는 `Interrupted`, `run-repeat`는 `Repeated`, `run-dark`는 `Dark`다. `run-m`(375px)은 `run-b`와
// 같은 자료의 좁은 폭이라 따로 두지 않고 `Summary`를 찍는 좁은 폭(320) 사진이 그 그림이다(티켓 16의 `home-m` 과 같다).
// 항목 탭의 그림 넷(티켓 21) 가운데 `run-b-items`는 `Items`, `run-item`은 `RunPanelOpen`, `run-live`는 `LiveItems`,
// `run-repeat-items`는 `RepeatItems`다. `Alerts`는 위에 서는 알림 넷이다. 틀 없이 그리고, 미리보기의 데코레이터가 본문 칸과 같은 컨테이너를 두른다.
//
// 시각 글자는 시간대에 따라 달라 play 가 글자를 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. 쓰기의 막힘과 다시 읽기,
// 권한의 행동은 페이지 시험(pages/EvaluationResultPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type {
  EvaluationDetail,
  EvaluationItemRow,
  EvaluationSetVersion,
  ItemFilter,
} from "../../api/evaluations";
import { EvaluationItems } from "./EvaluationItems";
import { EvaluationResult } from "./EvaluationResult";
import { EvaluationRunPanel, type PanelData } from "./EvaluationRunPanel";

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
    items: null,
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

type Round = EvaluationItemRow["rounds"][number];

/** 답이 나온 회차. 첫 검색에 적중했고 출처를 맞게 적었고 판정은 맞음이다. */
function round(changes: Partial<Round> = {}): Round {
  return {
    round: 1,
    attempt: 1,
    answered: true,
    tool_failure: false,
    search_count: 1,
    evidence: { search: 1, found: 1 },
    source: "hit",
    unlisted_source: false,
    tools: null,
    phrases: null,
    duration_ms: 14_000,
    verdict: { correct: true, ungrounded: false, reason: "" },
    unjudged_reason: null,
    human_verdict: null,
    ...changes,
  };
}

const WRONG: Partial<Round> = {
  verdict: { correct: false, ungrounded: false, reason: "30일 이내라는 기한이 없다." },
};

const LOST: Partial<Round> = {
  answered: false,
  search_count: null,
  evidence: null,
  source: null,
  unlisted_source: null,
  verdict: null,
  duration_ms: 60_000,
};

function item(
  id: string,
  type: string,
  request: string,
  rounds: Round[],
  failure: string | null = null,
): EvaluationItemRow {
  return {
    item_id: id,
    type,
    request,
    evidence_count: 1,
    attempts: rounds
      .filter((one) => one.attempt !== null)
      .map((one) => ({
        round: one.round,
        attempt: 1,
        run_id: `b41d07e6-92c5-4a3f-8e17-${id}-${String(one.round)}`,
        failure_cause: one.answered === false ? "timeout" : null,
        failure_text: one.answered === false ? failure : null,
      })),
    rounds,
  };
}

const QUESTIONS = {
  "priv-01":
    "열네 살이 채 안 된 어린이의 정보를 동의에 기대어 처리해야 할 때, 누구에게 동의를 받고 무엇까지 확인해야 하나요?",
  "priv-09":
    "하드디스크 같은 저장장치의 내용을 자기장으로 지워 버리는 장비를 쓰는 것도 허용되는 파기 방법인가요?",
  "open-07":
    "이용자가 원하는 대로 데이터를 요약하거나 가공해서 달라고 하면 공공기관은 반드시 그렇게 해 줘야 하나요?",
  "open-21": "긴급대응협력관을 새로 정하거나 바꾼 지원기관은 며칠 안에 어디에 알려야 하나요?",
  "labr-02":
    "사업주는 정해진 최저임금을 어떤 방식으로 근로자에게 알려야 하고, 늦어도 언제까지 알려야 하나요?",
  "cult-08": "저작권위원회에서 일하는 비상근 위원은 보수를 받나요, 아니면 다른 지원이 있나요?",
  "radi-13": "기술기준 평가에 델파이 조사를 쓸 때 전문가 패널은 몇 명을, 어떤 점을 따져 뽑나요?",
} as const;

const NO_CRITERION = new Set(["labr-02", "radi-13"]);

/** 문서 근거 검사와 판정 기준이 든 평가 세트의 판. "기준 없음"인 항목이 둘이다. */
const SET: EvaluationSetVersion = {
  id: "22222222-0000-4000-8000-000000000001",
  name: "공개 문서 질문",
  version: 3,
  latest_version: 3,
  item_count: 155,
  criterion_count: 50,
  saved_at: "2026-12-20T15:12:00Z",
  saved_by: "kim.dev",
  evaluation_count: 1,
  has_reading: true,
  versions: [],
  settings: {
    reading: {
      tool: "search",
      document: "document",
      text: "text",
      title: "title",
      updated_at: "updated_at",
      source_line: "",
    },
    judging_instructions: "",
  },
  default_instructions: { with_reading: "", without_reading: "" },
  items: Object.entries(QUESTIONS).map(([id, request]) => ({
    id,
    request,
    type: "개인정보",
    criterion: NO_CRITERION.has(id) ? null : "요지",
    evidence: [{ document: "전남광주_긴급구조전문교재.hwpx", passage: "30일 이내" }],
    tools: { required: [], forbidden: [] },
    phrases: { required: [], forbidden: [] },
  })),
};

/** 그림 run-b-items 의 줄. */
const ROWS: EvaluationItemRow[] = [
  item("priv-01", "개인정보", QUESTIONS["priv-01"], [round()]),
  item("priv-09", "개인정보", QUESTIONS["priv-09"], [
    round({ search_count: 2, evidence: { search: 2, found: 1 }, ...WRONG, duration_ms: 27_000 }),
  ]),
  item("open-07", "공공데이터", QUESTIONS["open-07"], [
    round({ source: "other", ...WRONG, duration_ms: 15_000 }),
  ]),
  item("open-21", "공공데이터", QUESTIONS["open-21"], [
    round({
      search_count: 3,
      evidence: { search: null, found: 0 },
      source: "other",
      ...WRONG,
      duration_ms: 41_000,
    }),
  ]),
  item("labr-02", "근로·주거", QUESTIONS["labr-02"], [
    round({ verdict: null, duration_ms: 12_000 }),
  ]),
  item("cult-08", "문화", QUESTIONS["cult-08"], [round(LOST)], "모델이 60초 안에 답하지 않았다."),
  item("radi-13", "전파", QUESTIONS["radi-13"], [
    round({ tool_failure: true, verdict: null, duration_ms: 22_000 }),
  ]),
];

/** 그림 run-repeat-items 의 줄. */
const REPEATED_ROWS: EvaluationItemRow[] = [
  item("priv-01", "개인정보", QUESTIONS["priv-01"], [
    round(),
    round({ round: 2 }),
    round({ round: 3 }),
  ]),
  item("priv-09", "개인정보", QUESTIONS["priv-09"], [
    round(),
    round({ round: 2 }),
    round({ round: 3, source: "other", ...WRONG }),
  ]),
  item("open-21", "공공데이터", QUESTIONS["open-21"], [
    round({ evidence: { search: null, found: 0 }, source: "other", ...WRONG }),
    round({ round: 2, evidence: { search: null, found: 0 }, source: "other", ...WRONG }),
    round({ round: 3, evidence: { search: null, found: 0 }, source: "other", ...WRONG }),
  ]),
  item(
    "cult-08",
    "문화",
    QUESTIONS["cult-08"],
    [round(), round({ round: 2, ...LOST }), round({ round: 3 })],
    "모델이 60초 안에 답하지 않았다.",
  ),
];

const COUNTS = {
  all: 155,
  finished: 155,
  remaining: 0,
  failed: 3,
  incorrect: 10,
  unexpected: 32,
  varied: 18,
};

/** 항목 탭의 본문. 읽은 값을 그대로 준다. */
function items(
  rows: EvaluationItemRow[],
  options: { rounds: number; live: boolean; filter: ItemFilter; counts?: typeof COUNTS },
) {
  return (
    <EvaluationItems
      read={{
        items: { counts: options.counts ?? COUNTS, items: rows },
        set: SET,
        error: undefined,
        isValidating: false,
      }}
      rounds={options.rounds}
      criteria={50}
      judgeModel="claude-opus-5"
      live={options.live}
      filter={options.filter}
      onFilterChange={fn()}
      onOpen={fn()}
    />
  );
}

/** 그림 run-item 의 실행 패널이 읽은 것. */
const PANEL: PanelData = {
  kind: "attempt",
  row: ROWS[3] ?? item("open-21", "공공데이터", QUESTIONS["open-21"], [round()]),
  attempt: {
    round: 1,
    attempt: 1,
    run_id: "b41d07e6-92c5-4a3f-8e17-5d60c2f9a834",
    failure_cause: null,
    failure_text: null,
  },
  run: {
    item_id: "open-21",
    round: 1,
    attempt: 1,
    run_id: "b41d07e6-92c5-4a3f-8e17-5d60c2f9a834",
    failure_cause: null,
    failure_text: null,
    item: {
      id: "open-21",
      request: QUESTIONS["open-21"],
      type: "공공데이터",
      criterion: "30일 이내에 알려야 한다.",
      evidence: [{ document: "전남광주_긴급구조전문교재.hwpx", passage: "30일 이내" }],
      tools: { required: ["search"], forbidden: [] },
      phrases: { required: [], forbidden: ["등록된 문서에서"] },
    },
    answered: true,
    tool_failure: false,
    search_count: 3,
    evidence: { search: null, found: 0 },
    source: "other",
    unlisted_source: false,
    tools: { passed: true, missing: [], forbidden_called: [], failed: [] },
    phrases: { passed: false, missing: [], forbidden_found: ["등록된 문서에서"] },
    duration_ms: 41_000,
    verdict: { correct: false, ungrounded: false, reason: "30일 이내라는 기한이 없다." },
    unjudged_reason: null,
    human_verdict: {
      account: "kim.dev",
      correct: false,
      ungrounded: null,
      reason: "30일 이내라는 기한이 없다.",
      decided_at: "2026-12-22T08:00:00Z",
    },
    tool_call_count: 3,
    model_call_count: 4,
    input_tokens: 7_963,
    output_tokens: 184,
    attempts: [],
    events: [
      {
        type: "run_started",
        run_id: "b41d07e6-92c5-4a3f-8e17-5d60c2f9a834",
        ts: "2026-12-22T07:31:08.204Z",
        agent: "assistant",
        principal: "account:kim.dev",
        request: QUESTIONS["open-21"],
        previous_run: null,
        requesting_account: null,
        shortcuts: null,
        taken_over_principal: null,
      },
      {
        type: "llm_called",
        run_id: "b41d07e6-92c5-4a3f-8e17-5d60c2f9a834",
        ts: "2026-12-22T07:31:13.590Z",
        model: "gpt-oss-20b",
        input_tokens: 2_841,
        output_tokens: 96,
        text: "",
        tool_calls: [],
        prompt: "",
        audience: "agent",
      },
      {
        type: "tool_called",
        run_id: "b41d07e6-92c5-4a3f-8e17-5d60c2f9a834",
        ts: "2026-12-22T07:31:14.377Z",
        tool: "search",
        args: { query: "긴급대응협력관 지정 변경 통보 기한" },
        content: "조각 5개",
        ok: true,
        rule: null,
      },
    ],
  },
};

export const Items: Story = {
  args: { tab: "items", items: items(ROWS, { rounds: 1, live: false, filter: "all" }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: "항목 155" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(canvas.getByRole("group", { name: "항목 거르기" })).toBeVisible();
  },
};

export const LiveItems: Story = {
  args: {
    tab: "items",
    data: RUNNING,
    items: items(ROWS.slice(0, 4), {
      rounds: 1,
      live: true,
      filter: "finished",
      counts: { ...COUNTS, finished: 24, failed: 1, remaining: 131 },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "끝난 것 24" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};

export const RepeatItems: Story = {
  args: {
    tab: "items",
    data: REPEATED,
    items: items(REPEATED_ROWS, { rounds: 3, live: false, filter: "all" }),
  },
};

/** 그림 run-item. 항목 표 위에 실행 패널이 열려 있다. */
export const RunPanelOpen: Story = {
  args: { tab: "items", items: items(ROWS, { rounds: 1, live: false, filter: "all" }) },
  render: (args) => (
    <>
      <EvaluationResult {...args} />
      <EvaluationRunPanel
        itemId="open-21"
        data={PANEL}
        error={undefined}
        isValidating={false}
        onRefresh={fn()}
        attempts={[PANEL.attempt]}
        selected="1.1"
        onSelect={fn()}
        rounds={1}
        judgeModel="claude-opus-5"
        onClose={fn()}
      />
    </>
  ),
  play: async ({ canvasElement }) => {
    const panel = within(canvasElement).getByRole("complementary", { name: "실행 패널" });
    await expect(within(panel).getByRole("group", { name: "검사" })).toBeVisible();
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
