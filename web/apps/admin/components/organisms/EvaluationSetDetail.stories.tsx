// 평가 세트 하나의 화면(answer-eval 티켓 17, 그림 set-detail·set-old). 그림의 두 상태에 스토리 하나씩이다: `Detail`(최신 판),
// `OldVersion`(옛 판). `Settings` 는 그림 set-settings 의 읽기만 하는 모양이다(고치는 화면은 티켓 18 이 짓는다). 틀 없이 그리고
// 미리보기의 데코레이터가 본문 칸과 같은 컨테이너를 두른다. 시각 글자는 시간대에 따라 달라 play 가 단언하지 않는다. 사진은
// Asia/Seoul 로 찍힌다. 판 고르기와 실패는 페이지 시험(pages/EvaluationSetPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type { EvaluationItem, EvaluationSetVersion } from "../../api/evaluations";
import { EvaluationSetDetail } from "./EvaluationSetDetail";

const CRITERION = "법정대리인의 동의를 받는다.";

function item(id: string, type: string, request: string, criterion: string | null): EvaluationItem {
  return {
    id,
    request,
    type,
    criterion,
    evidence: [{ document: "a.docx", passage: "구절" }],
    tools: { required: [], forbidden: [] },
    phrases: { required: [], forbidden: [] },
  };
}

const ITEMS: EvaluationItem[] = [
  item(
    "priv-01",
    "개인정보",
    "열네 살이 채 안 된 어린이의 정보를 동의에 기대어 처리해야 할 때, 누구에게 동의를 받고 무엇까지 확인해야 하나요?",
    CRITERION,
  ),
  item(
    "open-07",
    "공공데이터",
    "이용자가 원하는 대로 데이터를 요약하거나 가공해서 달라고 하면 공공기관은 반드시 그렇게 해 줘야 하나요?",
    CRITERION,
  ),
  item(
    "labr-02",
    "근로·주거",
    "사업주는 정해진 최저임금을 어떤 방식으로 근로자에게 알려야 하고, 늦어도 언제까지 알려야 하나요?",
    null,
  ),
];

const LATEST: EvaluationSetVersion = {
  id: "22222222-0000-4000-8000-000000000001",
  name: "공개 문서 질문",
  version: 3,
  latest_version: 3,
  item_count: 155,
  criterion_count: 50,
  saved_at: "2026-12-20T01:12:00Z",
  saved_by: "kim.dev",
  evaluation_count: 4,
  has_reading: true,
  settings: {
    reading: {
      tool: "search",
      document: "key",
      text: "text",
      title: "title",
      updated_at: "updated_at",
      source_line: "{번호}. {제목}, {위치} (갱신일 {갱신일})",
    },
    judging_instructions: "",
  },
  default_instructions: { with_reading: "", without_reading: "" },
  versions: [1, 2, 3].map((version) => ({
    version,
    saved_at: "2026-12-20T01:12:00Z",
    saved_by: "kim.dev",
    item_count: 155,
    criterion_count: 50,
  })),
  items: ITEMS,
};

const meta = {
  title: "organisms/EvaluationSetDetail",
  component: EvaluationSetDetail,
  args: {
    data: LATEST,
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    version: null,
    view: "items",
    onVersionChange: fn(),
    onViewChange: fn(),
  },
} satisfies Meta<typeof EvaluationSetDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 최신 판(그림 set-detail, 고치지 않은 상태). */
export const Detail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("공개 문서 질문");
    await expect(canvas.getByRole("combobox", { name: "판" })).toHaveValue("3");
    await expect(canvas.getByRole("button", { name: "설정" })).toBeVisible();
    await expect(canvas.queryByText("옛 판이라 고칠 수 없다")).toBeNull();
  },
};

/** 옛 판(그림 set-old). 읽기만 하는 화면이라고 알리고 최신 판으로 가는 길을 둔다. */
export const OldVersion: Story = {
  args: { data: { ...LATEST, version: 2 }, version: 2 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("옛 판이라 고칠 수 없다")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "최신 판 보기" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "설정 보기" })).toBeVisible();
  },
};

/** 설정 읽기. 읽는 법의 칸과 판정 지시문이 선다. */
export const Settings: Story = {
  args: { view: "settings" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("평가 세트 설정");
    await expect(canvas.getByText("비어 있어 기본 지시문을 쓴다.")).toBeVisible();
  },
};
