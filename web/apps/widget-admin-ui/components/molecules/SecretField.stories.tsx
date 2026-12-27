// 비밀 값 칸의 다섯 상태를 한 화면에 늘어놓는다(portal-login-admin 티켓 08, 완성 화면 `mk-secret-states.dc.html`). 사진 비교가 클릭하기 전의
// 그림이라 누른 뒤의 모양은 열린 `view` 를 넘겨 그린다. 누르는 행동과 포커스는 페이지 시험(pages/LoginServerPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import type { SecretView } from "../../lib/login-server-form/state";
import { SecretField } from "./SecretField";

const STATES: readonly {
  readonly caption: string;
  readonly view: SecretView;
}[] = [
  { caption: "평소", view: { kind: "closed", state: "set" } },
  { caption: "바꾸기를 누른 뒤", view: { kind: "open", help: "change", mark: null } },
  {
    caption: "로그인 서버 주소나 클라이언트 식별자를 고친 뒤",
    view: { kind: "open", help: "connection", mark: null },
  },
  {
    caption: "위젯 테스트 페이지의 서명 키가 바뀐 뒤",
    view: { kind: "open", help: "reenter", mark: "must_reenter" },
  },
  {
    caption: "위젯 테스트 페이지의 서버가 답하지 않을 때",
    view: { kind: "closed", state: "unknown" },
  },
];

function SecretStates() {
  return (
    <div className="flex max-w-form flex-col gap-8">
      {STATES.map(({ caption, view }) => (
        <section key={caption} className="flex flex-col gap-4 border-t border-border pt-3">
          <h2 className="text-small font-medium text-text-muted">{caption}</h2>
          <SecretField
            view={view}
            value=""
            changed={false}
            locked={false}
            error={null}
            onChange={() => undefined}
            onOpen={() => undefined}
            onCancel={() => undefined}
          />
        </section>
      ))}
    </div>
  );
}

const meta = {
  title: "molecules/SecretField",
  component: SecretStates,
} satisfies Meta<typeof SecretStates>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FiveStates: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("button", { name: "바꾸기: 비밀 값" })).toHaveLength(2);
    await expect(canvas.getAllByRole("button", { name: "그만두기: 비밀 값 바꾸기" })).toHaveLength(
      1,
    );
    await expect(canvas.getByText("다시 넣어야 함")).toBeVisible();
    await expect(canvas.getByText("확인하지 못함")).toBeVisible();
  },
};

/** 다크. 스토리 시험(axe)은 스토리의 모드로 돌아, `FiveStates` 만으로는 다크를 보지 않는다. */
export const Dark: Story = {
  globals: { mode: "dark" },
};
