// 평가 세트 파일을 올리는 창(answer-eval 티켓 17, 그림 set-upload). 그림의 두 상태에 스토리 하나씩이다: `Preview`(파일을 골랐다),
// `Problems`(틀린 줄이 있는 파일을 골랐다). 창은 `body` 에 포털로 서서 뒤에 화면이 있어야 하므로 데코레이터가 이름만 든 본문을
// 둔다. 보내기 전에 막는 것, 409, 413 은 페이지 시험(pages/EvalsPage.upload.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import type { EvaluationSet } from "../../api/evaluations";
import type { EvaluationItem, SetFileCheck } from "../../api/evaluations";
import { EvaluationUploadDialog } from "./EvaluationUploadDialog";

const SET: EvaluationSet = {
  id: "22222222-0000-4000-8000-000000000001",
  name: "공개 문서 질문",
  version: 3,
  item_count: 155,
  criterion_count: 50,
  saved_at: "2026-12-20T01:12:00Z",
  saved_by: "kim.dev",
  evaluation_count: 4,
  has_reading: true,
};

function item(id: string, request: string): EvaluationItem {
  return {
    id,
    request,
    type: "개인정보",
    criterion: "법정대리인의 동의를 받는다.",
    evidence: [],
    tools: { required: [], forbidden: [] },
    phrases: { required: [], forbidden: [] },
  };
}

const CHECKED: SetFileCheck = {
  items: [
    item(
      "priv-01",
      "열네 살이 채 안 된 어린이의 정보를 동의에 기대어 처리해야 할 때, 누구에게 동의를 받고 무엇까지 확인해야 하나요?",
    ),
    item(
      "priv-02",
      "회사 약관 같은 계약서와 공개된 처리방침의 서술이 서로 다를 때 어느 쪽을 따라야 하나요?",
    ),
    item(
      "priv-09",
      "하드디스크 같은 저장장치의 내용을 자기장으로 지워 버리는 장비를 쓰는 것도 허용되는 파기 방법인가요?",
    ),
  ],
  settings: {
    reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
    judging_instructions: "",
  },
  settings_from: "previous",
  item_count: 155,
  criterion_count: 50,
  problems: [],
  problem_count: 0,
};

const meta = {
  title: "organisms/EvaluationUploadDialog",
  component: EvaluationUploadDialog,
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
    sets: [SET],
    actions: {
      check: fn(() => Promise.resolve(CHECKED)),
      save: fn(async () => {}),
    },
    onSaved: fn(),
    onClose: fn(),
    preview: { fileName: "public-docs.jsonl", checked: CHECKED, setId: SET.id },
  },
} satisfies Meta<typeof EvaluationUploadDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 파일을 골랐다. 앞의 세 항목과 설정이 어느 쪽 것인지가 보이고 새 판으로 저장할 수 있다. */
export const Preview: Story = {
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "파일 올리기" });
    await expect(dialog).toHaveTextContent("항목 155개, 판정 기준 50개. 앞의 3개만 보인다.");
    await expect(dialog).toHaveTextContent("읽는 법과 판정 지시문은 판 3의 것을 그대로 쓴다.");
    await expect(within(dialog).getByRole("button", { name: "판 4로 저장" })).toBeEnabled();
  },
};

/** 틀린 줄이 있는 파일을 골랐다. 줄과 칸과 까닭이 보이고 저장할 수 없다. */
export const Problems: Story = {
  args: {
    preview: {
      fileName: "public-docs.jsonl",
      setId: SET.id,
      checked: {
        ...CHECKED,
        problem_count: 3,
        problems: [
          { line: 12, field: "criterion", reason: "1자 이상의 글이어야 한다" },
          { line: 48, field: "id", reason: "3번 줄과 항목 번호가 같다" },
          { line: 131, field: "evidence.0.document", reason: "1자 이상의 글이어야 한다" },
        ],
      },
    },
  },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "파일 올리기" });
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("틀린 줄이 3개 있다");
    await expect(within(dialog).getByRole("table", { name: "틀린 줄" })).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "판 4로 저장" })).toBeDisabled();
  },
};
