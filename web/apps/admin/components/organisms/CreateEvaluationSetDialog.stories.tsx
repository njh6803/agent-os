// 빈 평가 세트 만들기 창(answer-eval 티켓 27). 창은 `body` 에 포털로 서서 어두운 막이 화면을 덮는다. 뒤에 화면이 있어야
// 하므로 데코레이터가 이름만 든 본문을 둔다. 보내지 않는 이름의 글은 눌러야 서서 사진이 아니라 play 가 본다. 서버의 답(409)과
// 만든 뒤의 이동은 페이지 시험(pages/EvalsPage.create.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen } from "storybook/test";
import { CreateEvaluationSetDialog } from "./CreateEvaluationSetDialog";

const meta = {
  title: "organisms/CreateEvaluationSetDialog",
  component: CreateEvaluationSetDialog,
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
    onCreate: fn(() => Promise.reject(new Error("이 스토리는 평가 세트를 만들지 않는다"))),
    onCreated: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof CreateEvaluationSetDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 처음 연 모양. 이름 칸에 포커스가 있고 만들기와 취소가 오른쪽 끝에 선다. */
export const Empty: Story = {
  play: async () => {
    await expect(screen.getByRole("dialog", { name: "평가 세트 생성" })).toBeVisible();
    await expect(screen.getByLabelText("이름")).toHaveFocus();
    await expect(screen.getByRole("button", { name: "만들기" })).toBeVisible();
    await expect(screen.getByRole("button", { name: "취소" })).toBeVisible();
  },
};

/** 이름 없이 만들기를 누르면 칸 아래에 알리고 보내지 않는다. */
export const NoName: Story = {
  play: async ({ args, userEvent }) => {
    await userEvent.click(screen.getByRole("button", { name: "만들기" }));
    await expect(screen.getByText("이름을 적는다")).toBeVisible();
    await expect(screen.getByLabelText("이름")).toBeInvalid();
    await expect(args.onCreate).not.toHaveBeenCalled();
  },
};
