// 백업 예약 창(ops-backup-upgrade 티켓 11, 화면 디자인 bk-form, bk-form-states, bk-form-m). 새 예약을 만드는 창과 있는 예약을
// 고치는 창이다. 창은 `body` 에 포털로 서므로 데코레이터가 이름만 든 본문을 뒤에 둔다. 좁은 폭(admin-storybook-narrow)에서는
// 칸이 한 열이고 단추가 위아래로 꽉 찬다. 미리 보기는 0.3초 뒤에 묻는 것이라 사진에 남길 모양은 `previewed` 로 처음부터 준다.
// 주기와 cron 칸이 서로를 따라 바뀌는 일, 입력이 멈춘 뒤의 미리 보기, 서버의 위반이 서는 자리, 고칠 때 시간대를 지키는 일은 페이지
// 시험(pages/BackupsPage.schedules.test)이 본다. 시각 글자는 시간대에 따라 달라지지 않게 예약의 시간대(Asia/Seoul)로 적는다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import { ScheduleFormDialog } from "./ScheduleFormDialog";

const meta = {
  title: "organisms/ScheduleFormDialog",
  component: ScheduleFormDialog,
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
    mode: "create",
    initial: { cron: "30 4 * * 0", timezone: "Asia/Seoul", keep: 8 },
    previewed: {
      kind: "runs",
      runs: ["2026-12-05T19:30:00Z", "2026-12-12T19:30:00Z", "2026-12-19T19:30:00Z"],
    },
    onSave: fn(() => Promise.resolve({ kind: "saved" as const })),
    onPreview: fn(() => Promise.resolve({ kind: "runs" as const, runs: [] })),
    onClose: fn(),
  },
} satisfies Meta<typeof ScheduleFormDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 매주 일요일 04:30. 주기와 요일과 시각을 고르는 칸이 서고 cron 칸이 그 표현식을 보인다. 다음 실행이 세 줄로 선다. */
export const Weekly: Story = {
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업 예약 생성" });
    await expect(within(dialog).getByLabelText("주기")).toHaveValue("weekly");
    await expect(within(dialog).getByLabelText("요일")).toHaveValue("0");
    await expect(within(dialog).getByLabelText("시각")).toHaveValue("04:30");
    await expect(within(dialog).getByLabelText("cron 표현식")).toHaveValue("30 4 * * 0");
    const next = within(dialog).getByRole("region", { name: "다음 실행(Asia/Seoul)" });
    await expect(within(next).getAllByRole("listitem")).toHaveLength(3);
    await expect(within(dialog).getByRole("button", { name: "생성" })).toBeEnabled();
  },
};

/** 직접 적기. 고르는 칸으로 지을 수 없는 표현식이라 요일과 시각 칸이 없고 cron 칸만 있다. */
export const Custom: Story = {
  args: {
    initial: { cron: "0 */6 * * *", timezone: "UTC", keep: 8 },
    previewed: {
      kind: "runs",
      runs: ["2026-12-02T00:00:00Z", "2026-12-02T06:00:00Z", "2026-12-02T12:00:00Z"],
    },
  },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업 예약 생성" });
    await expect(within(dialog).getByLabelText("주기")).toHaveValue("custom");
    await expect(within(dialog).queryByLabelText("시각")).toBeNull();
    await expect(within(dialog).getByLabelText("cron 표현식")).toHaveValue("0 */6 * * *");
  },
};

/** 읽을 수 없는 표현식. 서버가 틀렸다고 해서 cron 칸 아래에 글이 서고, 미리 보기 자리에 안내가 서며, 생성이 막힌다. */
export const InvalidCron: Story = {
  args: {
    initial: { cron: "0 3 * *", timezone: "Asia/Seoul", keep: 8 },
    previewed: {
      kind: "invalid",
      problems: { cron: "다섯 칸이 아니다. 분 시 일 월 요일로 적는다." },
    },
  },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업 예약 생성" });
    await expect(within(dialog).getByLabelText("cron 표현식")).toBeInvalid();
    await expect(
      within(dialog).getByText("다섯 칸이 아니다. 분 시 일 월 요일로 적는다."),
    ).toBeVisible();
    await expect(within(dialog).getByText("표현식을 바로잡으면 다음 실행이 보인다.")).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "생성" })).toBeDisabled();
  },
};

/** 매달 31일. 31일이 없는 달은 건너뛴다는 글이 미리 보기 아래에 함께 선다. */
export const Monthly31: Story = {
  args: {
    initial: { cron: "0 3 31 * *", timezone: "Asia/Seoul", keep: 8 },
    previewed: {
      kind: "runs",
      runs: ["2026-12-30T18:00:00Z", "2027-01-30T18:00:00Z", "2027-03-30T18:00:00Z"],
    },
  },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업 예약 생성" });
    await expect(within(dialog).getByLabelText("날짜")).toHaveValue("31");
    await expect(within(dialog).getByText("31일이 없는 달은 건너뛴다.")).toBeVisible();
  },
};

/** 있는 예약을 고친다. 제목과 단추 글이 "백업 예약 수정"과 "저장"이고 칸은 그 예약에 저장된 값으로 열린다. */
export const Edit: Story = {
  args: {
    mode: "edit",
    initial: { cron: "0 3 * * *", timezone: "Asia/Seoul", keep: 14 },
    previewed: {
      kind: "runs",
      runs: ["2026-12-01T18:00:00Z", "2026-12-02T18:00:00Z", "2026-12-03T18:00:00Z"],
    },
  },
  play: async () => {
    const dialog = screen.getByRole("dialog", { name: "백업 예약 수정" });
    await expect(within(dialog).getByLabelText("보관 수")).toHaveValue("14");
    await expect(within(dialog).getByRole("button", { name: "저장" })).toBeEnabled();
  },
};

/** 다크 모드. 칸의 테두리, 미리 보기 구역, 오류 글이 쓰임새 토큰으로 풀린다. */
export const Dark: Story = {
  globals: { mode: "dark" },
  args: {
    initial: { cron: "0 3 * *", timezone: "Asia/Seoul", keep: 8 },
    previewed: {
      kind: "invalid",
      problems: { cron: "다섯 칸이 아니다. 분 시 일 월 요일로 적는다." },
    },
  },
  play: async () => {
    await expect(screen.getByRole("dialog", { name: "백업 예약 생성" })).toBeVisible();
  },
};
