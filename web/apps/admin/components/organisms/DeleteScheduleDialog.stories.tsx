// 백업 예약 삭제 확인 창(ops-backup-upgrade 티켓 11, 화면 디자인 bk-delete-schedule). 제목에 예약의 주기가 들고, 본문은 그
// 예약이 만든 백업이 남는다는 것과 되돌릴 수 없다는 것의 두 줄이며, 취소와 "예약 삭제"다. 창은 `body` 에 포털로 서므로
// 데코레이터가 이름만 든 본문을 뒤에 둔다. 지운 뒤에 창이 닫히고 표를 다시 읽는 일, 거절당하면 창 안에서 알리는 일은 페이지
// 시험(pages/BackupsPage.schedules.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import { DeleteScheduleDialog } from "./DeleteScheduleDialog";

const meta = {
  title: "organisms/DeleteScheduleDialog",
  component: DeleteScheduleDialog,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <>
        <main className="p-4">
          <h1 className="text-title">백업</h1>
        </main>
        <Story />
      </>
    ),
  ],
  args: {
    cadence: "매주 일요일 04:30",
    onConfirm: fn(async () => {}),
    onClose: fn(),
  },
} satisfies Meta<typeof DeleteScheduleDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 처음 연 모양. 제목에 주기가 서고 포커스는 되돌릴 수 있는 "취소"에 있다. */
export const Confirm: Story = {
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "매주 일요일 04:30 예약을 삭제한다" });
    await expect(dialog).toBeVisible();
    await expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
    await expect(within(dialog).getByText(/삭제한 예약은 되돌릴 수 없다/)).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
    await expect(within(dialog).getByRole("button", { name: "예약 삭제" })).toBeVisible();
  },
};

/** 직접 적은 표현식의 예약. 제목에 표현식과 시간대가 그대로 선다. */
export const CustomCron: Story = {
  args: { cadence: "0 */6 * * * (UTC)" },
  play: async () => {
    await expect(
      screen.getByRole("dialog", { name: "0 */6 * * * (UTC) 예약을 삭제한다" }),
    ).toBeVisible();
  },
};

/** 다크 모드. 위험 버튼이 쓰임새 토큰으로 풀린다. */
export const Dark: Story = {
  globals: { mode: "dark" },
  play: async () => {
    await expect(
      screen.getByRole("dialog", { name: "매주 일요일 04:30 예약을 삭제한다" }),
    ).toBeVisible();
  },
};
