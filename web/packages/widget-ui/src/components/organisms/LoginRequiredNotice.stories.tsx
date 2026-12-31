// 로그인 요구로 끝난 질문 아래의 안내를 폭 320px 에서 그린다(step-up-login 티켓 06, 화면 디자인 mk-01, mk-03, mk-04). 로그인 안내는
// 위젯에는 아직 붙지 않았고(다시 보내기와 함께 켠다) 여기서만 그려진다. 미리보기의 afterEach 가 클래스를, addon-a11y 가 접근성을,
// 사진 비교(visual/)가 그림을 판정한다. 위젯이 언제 어느 안내를 그리는지는 화면 동작 테스트(pages/WidgetFailures.test,
// pages/WidgetLogin.test)가 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { LoginRequiredNotice, type LoginRequiredNoticeProps } from "./LoginRequiredNotice";

const URL = "https://shop.example/login";

function withButton(window: "idle" | "opened" | "blocked"): LoginRequiredNoticeProps {
  return { kind: "login", resend: { button: { url: URL, window, onPress: fn() } } };
}

/** 안내를 대화 목록의 자리처럼 위에서 아래로 늘어놓는다. */
function NoticeList({ notices }: { readonly notices: readonly LoginRequiredNoticeProps[] }) {
  return (
    <ol className="flex flex-col gap-4 p-4">
      {notices.map((notice, index) => (
        <li key={index} className="flex flex-col gap-2">
          <LoginRequiredNotice {...notice} />
        </li>
      ))}
    </ol>
  );
}

const meta = {
  title: "organisms/LoginRequiredNotice",
  component: NoticeList,
  decorators: [
    (Story) => (
      <div className="bg-bg-raised text-text" style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NoticeList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 아이콘의 가운데가 제목 첫 줄의 가운데에 선다(제목이 두 줄이어도 같다). */
async function expectIconOnFirstLine(group: HTMLElement, iconClass: string): Promise<void> {
  const icon = group.querySelector("svg");
  const title = group.querySelector("span.font-semibold");
  if (icon === null || title === null) {
    throw new Error("아이콘이나 제목이 없다");
  }
  await expect(icon.classList.contains(iconClass)).toBe(true);
  const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight);
  const iconBox = icon.getBoundingClientRect();
  const firstLine = title.getBoundingClientRect().top + lineHeight / 2;
  await expect(Math.abs(iconBox.top + iconBox.height / 2 - firstLine)).toBeLessThanOrEqual(1);
}

const LOGIN: Story = {
  args: {
    notices: [
      withButton("idle"),
      withButton("opened"),
      withButton("blocked"),
      // 위젯이 스스로 로그인 단추를 그리는 동안에는 단추 없이 본문까지만이다.
      { kind: "login", resend: { button: null } },
      // 다시 보낼 질문의 글이 없으면 제목만이다.
      { kind: "login", resend: null },
    ],
  },
  play: async ({ canvasElement }) => {
    const groups = within(canvasElement).getAllByRole("group", {
      name: "로그인이 필요한 질문 안내",
    });
    await expect(groups).toHaveLength(5);
    for (const group of groups) {
      await expectIconOnFirstLine(group, "lucide-lock");
    }
    await expect(groups.map((group) => within(group).queryAllByRole("button").length)).toEqual([
      1, 1, 1, 0, 0,
    ]);
    await expect(groups[1]?.textContent).toContain(
      "새 창에서 로그인한 뒤 이 창으로 돌아와 주세요.",
    );
    await expect(
      within(canvasElement).getByRole("link", { name: "로그인 페이지 열기" }),
    ).toBeVisible();
    await expect(groups[4]?.textContent).toBe("이 질문에 답하려면 로그인이 필요합니다");
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** 로그인 안내의 다섯 모습. 단추를 누르기 전, 누른 뒤, 새 창이 막혔을 때, 단추 없음, 제목만이다. */
export const Login: Story = LOGIN;

export const LoginDark: Story = { ...LOGIN, globals: { mode: "dark" } };

const UNANSWERABLE: Story = {
  args: { notices: [{ kind: "unanswerable" }] },
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole("group", { name: "답할 수 없는 질문 안내" });
    await expectIconOnFirstLine(group, "lucide-info");
    await expect(group.textContent).toBe("이 사이트에서는 답할 수 없는 질문입니다");
    await expect(within(group).queryAllByRole("button")).toEqual([]);
  },
};

/** 답할 수 없는 질문 안내는 제목뿐이다. */
export const Unanswerable: Story = UNANSWERABLE;

export const UnanswerableDark: Story = { ...UNANSWERABLE, globals: { mode: "dark" } };
