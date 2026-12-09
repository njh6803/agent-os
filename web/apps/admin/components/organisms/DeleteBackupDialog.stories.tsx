// 백업 삭제 확인 창(ops-backup-upgrade 티켓 10, 화면 디자인 bk-delete-backup). 제목, 지우려는 백업의 정보 칸, 되돌릴 수
// 없다는 한 줄, 취소와 "백업 삭제"다. 창은 `body` 에 포털로 서므로 데코레이터가 이름만 든 본문을 뒤에 둔다. 지운 뒤에 창이
// 닫히고 목록을 다시 읽는 일, 거절당하면 창 안에서 알리는 일은 페이지 시험(pages/BackupsPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import { DeleteBackupDialog } from "./DeleteBackupDialog";

const meta = {
  title: "organisms/DeleteBackupDialog",
  component: DeleteBackupDialog,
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
    details: { date: "2026-11-30 12:00", cadence: "매일 03:00", size: "48.6 MB" },
    onConfirm: fn(async () => {}),
    onClose: fn(),
  },
} satisfies Meta<typeof DeleteBackupDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 처음 연 모양. 정보 칸에 날짜, 실행 주기, 크기가 서고 포커스는 되돌릴 수 있는 "취소"에 있다. */
export const Confirm: Story = {
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    await expect(dialog).toBeVisible();
    await expect(within(dialog).getByText("백업 날짜")).toBeVisible();
    await expect(within(dialog).getByText("실행 주기")).toBeVisible();
    await expect(within(dialog).getByText("크기")).toBeVisible();
    await expect(
      within(dialog).getByText("삭제한 백업은 되돌릴 수 없고, 이 백업으로 복원할 수 없게 된다."),
    ).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
    await expect(within(dialog).getByRole("button", { name: "백업 삭제" })).toBeVisible();
  },
};

/** 실패한 백업의 기록을 지우는 창. 크기가 없어 그 줄이 서지 않는다. */
export const WithoutSize: Story = {
  args: { details: { date: "2026-12-01 12:00", cadence: "매일 03:00", size: null } },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    await expect(within(dialog).queryByText("크기")).toBeNull();
  },
};

/** 다크 모드. 위험 버튼과 정보 칸의 테두리가 쓰임새 토큰으로 풀린다. */
export const Dark: Story = {
  globals: { mode: "dark" },
  play: async () => {
    await expect(screen.getByRole("dialog", { name: "백업을 삭제한다" })).toBeVisible();
  },
};
