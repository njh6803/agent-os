// 로그인 상태 줄의 로그인 확인 점(화면 디자인 mk-13)을 테마 넷과 밝음·어둠 여덟 벌에서 그려 칠한 색을 잰다(widget-login-state
// 티켓 07). 색 값은 디자인 시스템 패키지의 판정 스토리 SignedInDot 이 토큰으로 맞대고, 여기서는 위젯의 줄이 그 토큰을 실제로
// 쓰는지(`bg-signed-in-dot`, `shadow-signed-in-dot`)를 본다. 사진 비교는 기본 테마만 찍어(ADR 0026) 판정 스토리로 둔다.
import { MODES, THEMES } from "@agent-os/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LoginLine } from "./Login";

// 태그는 글자 그대로 적는다. Storybook 의 색인이 정적으로 읽어 상수를 받지 않는다.
const meta = {
  title: "organisms/Login",
  component: LoginLine,
  tags: ["judgment"],
} satisfies Meta<typeof LoginLine>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 모드마다 점의 색(명세의 값)과 번짐의 색. 번짐은 점과 같은 색의 4px 이다. */
const DOT = {
  light: "rgb(31, 224, 90)",
  dark: "rgb(77, 255, 133)",
} as const;

export const DotInEightSets: Story = {
  name: "로그인 줄의 점은 여덟 벌에서 모드마다 한 색으로 서고 번짐이 같은 색이다",
  args: { kind: "signed-in", name: "김하나" },
  render: (args) => (
    <div className="flex flex-col gap-2">
      {THEMES.flatMap(({ key }) =>
        MODES.map((mode) => (
          <div
            key={`${key}/${mode}`}
            data-theme={key}
            data-mode={mode}
            data-sample={`${key}/${mode}`}
          >
            <LoginLine {...args} />
          </div>
        )),
      )}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const measured: Record<string, unknown> = {};
    const expected: Record<string, unknown> = {};
    for (const { key } of THEMES) {
      for (const mode of MODES) {
        const sample = canvasElement.querySelector(`[data-sample="${key}/${mode}"]`);
        const dot = sample?.querySelector('[aria-hidden="true"]');
        if (!(dot instanceof HTMLElement)) {
          throw new Error(`점이 없다: ${key}/${mode}`);
        }
        const style = getComputedStyle(dot);
        measured[`${key}/${mode}`] = {
          background: style.backgroundColor,
          // 계산값에는 Tailwind 가 앞에 두는 투명한 고리 그림자들이 붙는다. 끝의 한 겹을 본다.
          glow: style.boxShadow.endsWith(`${DOT[mode]} 0px 0px 4px 0px`),
        };
        expected[`${key}/${mode}`] = { background: DOT[mode], glow: true };
      }
    }
    await expect(measured).toEqual(expected);
  },
};
