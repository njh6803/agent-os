import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { semanticColor } from "../../storybook/expect";
import { RevealingMarkdown } from "./RevealingMarkdown";

const meta = {
  title: "molecules/RevealingMarkdown",
  component: RevealingMarkdown,
  args: { text: "" },
  // 위젯의 출력 칸 폭에 가깝게 좁힌다. 출력 칸의 폭을 정하는 것은 부품이 아니라 쓰는 쪽이다.
  render: (args) => (
    <div style={{ width: 320 }}>
      <RevealingMarkdown {...args} />
    </div>
  ),
} satisfies Meta<typeof RevealingMarkdown>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 쓰는 도중의 답. 마지막 줄의 굵게와 표의 둘째 줄이 아직 덜 왔다. */
const WRITING = [
  "**육아휴직**은 자녀 한 명에 1년까지 쓸 수 있습니다. [1]",
  "",
  "| 기간 | 급여 |",
  "| --- | --- |",
  "| 1~3개월 | 통상임금의 100% |",
  "| 4~6개월 | 통상임",
  "",
  "신청은 휴직 시작 **30일",
].join("\n");

const ANSWER = [
  "**육아휴직**은 만 8세 이하의 자녀를 둔 근로자가 **자녀 1명당 최대 1년**까지 쓸 수 있습니다. [1]",
  "",
  "- **신청서**: 휴직 시작 30일 전까지 인사팀에 냅니다. [2]",
  "- **가족관계증명서**: 자녀의 생년월일이 나오는 것으로 냅니다.",
  "",
  "| 기간 | 급여 |",
  "| --- | --- |",
  "| 1~3개월 | 통상임금의 100% |",
  "| 4~6개월 | 통상임금의 100% |",
  "",
  "자세한 절차는 [고용보험 안내](https://www.ei.go.kr/parental/leave)에서 볼 수 있습니다.",
].join("\n");

export const Writing: Story = {
  name: "쓰고 있는 글은 덜 온 끝을 감춘다",
  args: { text: WRITING, stage: "arriving", reveal: "immediate" },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).not.toContain("**");
    await expect(canvasElement.querySelector("table")).not.toBeNull();
  },
};

export const WritingDark: Story = {
  name: "다크에서도 쓰고 있는 글은 덜 온 끝을 감춘다",
  globals: { mode: "dark" },
  args: { text: WRITING, stage: "arriving", reveal: "immediate" },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.textContent).not.toContain("**");
    const bold = canvas.getByText("육아휴직");
    await expect(getComputedStyle(bold).color).toBe(semanticColor(bold, "text"));
  },
};

export const Revealing: Story = {
  name: "한꺼번에 온 답이 차례로 풀려 나온다",
  // 움직이는 도중에 찍으면 사진이 흔들려 사진 비교에서 뺀다. 움직임은 Storybook 화면에서 본다.
  tags: ["judgment"],
  args: { text: ANSWER },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole("link", { name: /고용보험 안내/ })).toBeVisible(), {
      timeout: 5_000,
    });
  },
};

export const UseStopped: Story = {
  name: "쓰임: 쓰는 도중에 멈춘 답",
  tags: ["showcase"],
  args: {
    text: "환불은 주문한 날부터 **7일 안**에 신청할 수 있습니다. 자세한 안내는 [환불 정책](https://shop.example",
    stage: "arriving",
    reveal: "immediate",
  },
};
