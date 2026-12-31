// 평가 세트 하나의 화면(answer-eval 티켓 17·18, 그림 set-detail·set-item·set-settings·set-old). 고치는 그림 셋에 스토리 하나씩이다:
// `Edited`(set-detail, 고친 항목을 아직 저장하지 않음), `ItemDialog`(set-item), `Settings`(set-settings). `Detail` 은 고치지 않은
// 최신 판, `OldVersion` 은 옛 판(set-old), `ViewOnly` 는 '평가 관리' 권한이 없는 계정이다. 틀 없이 그리고 미리보기의 데코레이터가
// 본문 칸과 같은 컨테이너를 두른다. 시각 글자는 시간대에 따라 달라 play 가 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. 판
// 고르기, 저장, 실패는 페이지 시험(pages/EvaluationSetPage.test, .edit.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import type { EvaluationItem, EvaluationSetVersion } from "../../api/evaluations";
import { EvaluationSetDetail } from "./EvaluationSetDetail";
import { putItem, startDraft } from "./setDraft";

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

/** 셋째 항목의 질문을 고친 초안. */
const EDITED = putItem(startDraft(LATEST), "base-2", {
  ...item(
    "labr-02",
    "근로·주거",
    "사업주는 최저임금을 언제까지 어떤 방식으로 근로자에게 알려야 하나요?",
    null,
  ),
});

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
    manage: true,
    onSave: fn(),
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

/** 이름만으로 만든 빈 평가 세트(answer-eval 티켓 27). 항목이 없다는 글과 "항목 추가"가 선다. */
export const NoItems: Story = {
  args: {
    data: {
      ...LATEST,
      name: "새 세트",
      version: 1,
      latest_version: 1,
      item_count: 0,
      criterion_count: 0,
      evaluation_count: 0,
      has_reading: false,
      settings: {
        reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
        judging_instructions: "",
      },
      versions: [
        {
          version: 1,
          saved_at: "2026-12-20T01:12:00Z",
          saved_by: "kim.dev",
          item_count: 0,
          criterion_count: 0,
        },
      ],
      items: [],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("항목이 없다")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "항목 추가" })).toBeVisible();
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

/** 고친 항목 하나를 아직 저장하지 않았다(그림 set-detail). */
export const Edited: Story = {
  args: { preview: { draft: EDITED } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("고친 항목 1개를 아직 저장하지 않았다")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "판 4로 저장" })).toBeEnabled();
    await expect(canvas.getByRole("button", { name: "되돌리기" })).toBeVisible();
  },
};

/** 항목 수정 창(그림 set-item). 화면 위에 창이 선다. 창 높이가 사진에 들게 판정 기준이 없는 항목을 연다. */
export const ItemDialog: Story = {
  args: { preview: { editingKey: "base-2" } },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "항목 수정" });
    await expect(within(dialog).getByRole("textbox", { name: "항목 번호" })).toHaveValue("labr-02");
    await expect(within(dialog).getByRole("button", { name: "목록에 반영" })).toBeVisible();
  },
};

/** 설정 고치기(그림 set-settings). 이름과 읽는 법과 판정 지시문을 고친다. */
export const Settings: Story = {
  args: { view: "settings" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("평가 세트 설정");
    await expect(canvas.getByRole("textbox", { name: "이름" })).toHaveValue("공개 문서 질문");
    await expect(canvas.getByRole("textbox", { name: "검색 도구" })).toHaveValue("search");
    await expect(canvas.getByRole("button", { name: "판 4로 저장" })).toBeDisabled();
  },
};

/** '평가 관리' 권한이 없는 계정. 고치는 단추가 없고 질문은 꺾어 모두 보인다. */
export const ViewOnly: Story = {
  args: { manage: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "항목 추가" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: /항목의 동작$/ })).toBeNull();
  },
};
