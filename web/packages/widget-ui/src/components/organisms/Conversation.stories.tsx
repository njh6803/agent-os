// 대화 목록을 폭 320px 과 400px 에서 그린다(web-widget 티켓 05, 화면 디자인 mk-conversation). 미리보기의 afterEach 가
// 클래스를, addon-a11y 가 접근성을, 사진 비교(visual/)가 그림을 판정한다. 스크롤은 jsdom 이 레이아웃을 하지 않아 화면
// 동작 테스트가 재지 못하므로 여기서 잰다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import type { Exchange } from "../../lib/conversation";
import { Conversation } from "./Conversation";

const HEIGHT = 420;
// 승인 카드 앞의 굳은 글과 안내가 카드와 함께 한 장에 들어가는 높이.
const TALL = 680;

function Sized({
  width,
  height,
  children,
}: {
  readonly width: number;
  readonly height: number;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col bg-bg-raised text-text" style={{ width, height }}>
      {children}
    </div>
  );
}

function exchange(id: number, request: string, rest: Partial<Exchange> = {}): Exchange {
  return {
    id,
    request,
    runId: `run_${String(id)}`,
    calling: [],
    steps: [],
    draft: null,
    draftNo: 0,
    outcome: null,
    ...rest,
  };
}

const OUTPUT =
  "어제 주문하신 우산(주문 번호 ORD-2026-10-22-000184)은 오늘 오전 9시에 물류센터를 떠났습니다.\n지금은 배송 기사에게 넘어가 있고, 오늘 저녁 6시 전에 도착할 예정입니다.";

const FINISHED = exchange(0, "어제 주문한 우산 배송 어디쯤이에요?", {
  steps: [
    { kind: "tool", tool: "orders.lookup", state: "ok" },
    { kind: "tool", tool: "shipping.track", state: "failed" },
    { kind: "tool", tool: "shipping.track", state: "ok" },
  ],
  outcome: { kind: "finished", output: OUTPUT },
});

const RUNNING = exchange(1, "늦으면 환불 받을 수 있어요?", {
  calling: ["refunds.policy"],
  steps: [{ kind: "tool", tool: "orders.lookup", state: "ok" }],
});

const meta = {
  title: "organisms/Conversation",
  component: Conversation,
  args: {
    exchanges: [FINISHED, RUNNING],
    restarted: false,
    onRetry: fn(),
    retryBlocked: false,
    onNewConversation: fn(),
    newConversationBlocked: false,
    reasonLimit: 20_000,
    decisionBlocked: false,
    reconnecting: false,
    onDecide: fn(),
    loginNotice: null,
    onNoticeFocusLost: fn(),
  },
  decorators: [
    (Story, { parameters }) => (
      <Sized
        width={parameters["width"] === 400 ? 400 : 320}
        height={parameters["height"] === TALL ? TALL : HEIGHT}
      >
        <Story />
      </Sized>
    ),
  ],
} satisfies Meta<typeof Conversation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 실행이 도는 동안. 끝난 교환은 접힌 도구 줄과 출력이고, 도는 교환은 끝난 도구 줄과 진행 표시다. */
export const Running: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("progressbar", { name: "refunds.policy 부르는 중" }),
    ).toBeVisible();
    const summary = canvas.getByRole("button", { name: "도구 3개를 불렀습니다" });
    await expect(summary).toHaveAttribute("aria-expanded", "false");
    // 포인터 대상은 24px 이상이다.
    await expect(summary.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
  },
};

/**
 * 끝난 뒤. 기준 폭을 넘는 폭이다. play 가 접힌 줄을 눌러 펴는 것을 본다. 사진은 play 가 누르기 전의 접힌 모습이다
 * (`.claude/rules/web-design.md` 의 사진 절).
 */
export const Finished: Story = {
  parameters: { width: 400 },
  args: { exchanges: [FINISHED] },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const summary = canvas.getByRole("button", { name: "도구 3개를 불렀습니다" });
    await userEvent.click(summary);
    await expect(summary).toHaveAttribute("aria-expanded", "true");
    await expect(
      within(canvas.getByRole("list", { name: "부른 도구" })).getAllByRole("listitem"),
    ).toHaveLength(3);
  },
};

/** 출력은 마크다운으로 그려지지만 HTML 조각은 요소가 되지 않고, 긴 낱말은 줄 끝에서 꺾여 상자를 넘지 않는다. */
export const LongWord: Story = {
  args: {
    exchanges: [
      exchange(0, "a".repeat(80), {
        outcome: { kind: "finished", output: `<b>굵게</b>\n${"ORD-".repeat(30)}` },
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const region = within(canvasElement).getByRole("region", { name: "대화" });
    await expect(region.scrollWidth).toBe(region.clientWidth);
    await expect(region.querySelector("b")).toBeNull();
  },
};

const MARKDOWN_OUTPUT = [
  "## 배송 안내",
  "",
  "**ORD-184** 우산은 오늘 저녁 6시 전에 도착합니다. [1]",
  "",
  "- 물류센터 출고: 오전 9시",
  "- 배송 기사 인계: 오전 11시",
  "",
  "| 구간 | 상태 |",
  "| --- | --- |",
  "| 출고 | 완료 |",
  "| 배송 | 진행 중 |",
  "",
  "[조회 페이지](https://example.com/track)에서 확인할 수 있습니다.",
  "",
  "출처",
  "1. 배송 정책 문서 (2026-11-01 갱신)",
].join("\n");

/**
 * 마크다운이 든 출력. 제목, 굵게, 목록, 표, 링크가 요소로 서고 기호는 보이지 않는다(ADR 0053). 제목은 위젯의 제목(`h1`)과
 * 갈리게 한 단계 낮춰 `h3` 가 된다. 사진은 대화 영역이 접힌 첫 화면까지다.
 */
export const MarkdownOutput: Story = {
  parameters: { width: 400 },
  args: {
    exchanges: [
      exchange(0, "배송 어디쯤이에요?", { outcome: { kind: "finished", output: MARKDOWN_OUTPUT } }),
    ],
  },
  play: async ({ canvasElement }) => {
    const region = within(canvasElement).getByRole("region", { name: "대화" });
    await expect(
      within(region).getByRole("heading", { level: 3, name: "배송 안내" }),
    ).toBeVisible();
    await expect(within(region).getByRole("table")).toBeInTheDocument();
    await expect(within(region).getByRole("link", { name: /조회 페이지/ })).toHaveAttribute(
      "target",
      "_blank",
    );
    await expect(region.textContent).not.toContain("**");
  },
};

/**
 * 대화 안의 실패와 거절 알림(화면 디자인 mk-failure, mk-rejection). 출력이 올 자리에 서고, 요청 글은 대화에 남는다.
 * 다크 모드다. 알림마다의 문구는 organisms/FailureAlert 의 스토리가 늘어놓는다.
 */
export const Failures: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: {
    exchanges: [
      exchange(0, "배송 어디쯤이에요?", {
        steps: [{ kind: "tool", tool: "orders.lookup", state: "ok" }],
        outcome: { kind: "failed", cause: "timeout", runId: "run_01JA7Q8M2K" },
      }),
      exchange(1, "다시 물어볼게요", { runId: null, outcome: { kind: "error", offerNew: false } }),
      exchange(2, "한 번 더요", { runId: null, outcome: { kind: "unauthorized" } }),
    ],
  },
};

/**
 * 이어 갈 대화를 서버가 찾지 못해 새 대화로 다시 시작한 뒤(화면 디자인 mk-rejection 의 셋째). 맨 위에 정보 알림이 서고,
 * 같은 요청이 시작으로 돈다.
 */
export const Restarted: Story = {
  args: {
    restarted: true,
    exchanges: [exchange(3, "늦으면 환불 받을 수 있어요?", { calling: ["orders.lookup"] })],
  },
  play: async ({ canvasElement }) => {
    const notice = within(canvasElement).getByRole("status");
    await expect(notice).toHaveTextContent("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.");
  },
};

/** 메시지 하나가 대화를 하나 더 붙이게 하는 틀. 스크롤의 시험이 화면 밖에서 새 내용을 넣는다. */
function Growing({ start }: { readonly start: number }) {
  const [count, setCount] = useState(start);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    const grow = () => {
      setCount((value) => value + 1);
    };
    element?.addEventListener("grow", grow);
    return () => {
      element?.removeEventListener("grow", grow);
    };
  }, []);
  const exchanges = Array.from({ length: count }, (_, index) =>
    exchange(index, `${String(index + 1)}번째 요청`, {
      outcome: { kind: "finished", output: `${String(index + 1)}번째 출력\n둘째 줄` },
    }),
  );
  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col">
      <Conversation
        exchanges={exchanges}
        restarted={false}
        onRetry={() => {}}
        retryBlocked={false}
        onNewConversation={() => {}}
        newConversationBlocked={false}
        reasonLimit={20_000}
        decisionBlocked={false}
        onDecide={() => {}}
        reconnecting={false}
        loginNotice={null}
        onNoticeFocusLost={() => {}}
      />
    </div>
  );
}

function scrollerOf(canvasElement: HTMLElement): HTMLElement {
  return within(canvasElement).getByRole("region", { name: "대화" });
}

function atBottom(element: HTMLElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= 2;
}

/**
 * 새 내용이 오면, 대화의 끝을 보고 있었을 때만 끝으로 내린다. 위로 올려 둔 동안에는 그 자리에 머문다. 사진을 찍지
 * 않는다(판정 스토리).
 */
export const Scroll: Story = {
  tags: ["judgment"],
  render: () => <Growing start={6} />,
  play: async ({ canvasElement }) => {
    const scroller = scrollerOf(canvasElement);
    const grow = () => scroller.parentElement?.dispatchEvent(new Event("grow"));
    await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    await expect(atBottom(scroller)).toBe(true);

    grow();
    await waitFor(() =>
      expect(within(canvasElement).getByText("7번째 출력", { exact: false })).toBeVisible(),
    );
    await expect(atBottom(scroller)).toBe(true);

    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event("scroll"));
    grow();
    await waitFor(() =>
      expect(within(canvasElement).getByText("8번째 출력", { exact: false })).toBeInTheDocument(),
    );
    await expect(scroller.scrollTop).toBe(0);
  },
};

/**
 * 답을 쓰는 중(answer-streaming 티켓 06). 중간 글과 도구 줄 아래에 쓰고 있는 글이 놓이고, 그 아래에 도는 표시가 선다.
 * 덜 온 굵게의 여는 기호는 보이지 않는다.
 */
const WRITING: Story = {
  args: {
    exchanges: [
      exchange(0, "우산 배송 어디쯤이에요?", {
        steps: [
          { kind: "text", text: "주문 상태를 먼저 확인해 보겠습니다." },
          { kind: "tool", tool: "orders.lookup", state: "ok" },
        ],
        draft: {
          text: "우산은 오늘 오전 9시에 물류센터를 떠났습니다.\n\n도착 예정 시각은 **저녁 6",
          complete: false,
          reveal: "immediate",
        },
        draftNo: 1,
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const region = within(canvasElement).getByRole("region", { name: "대화" });
    await expect(region.textContent).toContain("도착 예정 시각은");
    await expect(region.textContent).not.toContain("**");
    await expect(region.querySelector(".animate-spin")).not.toBeNull();
    await expect(within(region).queryByRole("progressbar")).toBeNull();
  },
};

export const Writing: Story = WRITING;

export const WritingDark: Story = { ...WRITING, globals: { mode: "dark" } };

const WRITTEN_LINES = Array.from({ length: 30 }, (_, index) => `${String(index + 1)}째 줄`).join(
  "\n\n",
);

/** 메시지 하나가 쓰고 있는 글을 길게 늘리는 틀. */
function Arriving() {
  const [text, setText] = useState("쓰기 시작한 글");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    const grow = () => {
      setText((value) => `${value}\n\n${WRITTEN_LINES}`);
    };
    element?.addEventListener("grow", grow);
    return () => {
      element?.removeEventListener("grow", grow);
    };
  }, []);
  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col">
      <Conversation
        exchanges={[
          exchange(0, "길게 알려 주세요", {
            draft: { text, complete: false, reveal: "gradual" },
            draftNo: 1,
          }),
        ]}
        restarted={false}
        onRetry={() => {}}
        retryBlocked={false}
        onNewConversation={() => {}}
        newConversationBlocked={false}
        reasonLimit={20_000}
        decisionBlocked={false}
        onDecide={() => {}}
        reconnecting={false}
        loginNotice={null}
        onNoticeFocusLost={() => {}}
      />
    </div>
  );
}

/**
 * 글이 풀려 나오며 길어지는 동안에도 대화의 끝을 보고 있었으면 따라 내려간다. 교환이 바뀌지 않아도 높이는 자라, 그 자람을
 * 봐야 한다. 사진을 찍지 않는다(판정 스토리).
 */
export const ScrollWhileWriting: Story = {
  tags: ["judgment"],
  render: () => <Arriving />,
  play: async ({ canvasElement }) => {
    const scroller = scrollerOf(canvasElement);
    await waitFor(() =>
      expect(within(canvasElement).getByText("쓰기 시작한 글")).toBeInTheDocument(),
    );

    scroller.parentElement?.dispatchEvent(new Event("grow"));

    await waitFor(() => expect(within(canvasElement).getByText("30째 줄")).toBeInTheDocument(), {
      timeout: 5_000,
    });
    await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    await waitFor(() => expect(atBottom(scroller)).toBe(true));
  },
};

/** 위로 올려 둔 동안에는 쓰고 있는 글이 길어져도 그 자리에 머문다. */
export const ScrollUpWhileWriting: Story = {
  tags: ["judgment"],
  render: () => <Arriving />,
  play: async ({ canvasElement }) => {
    const scroller = scrollerOf(canvasElement);
    const grow = () => scroller.parentElement?.dispatchEvent(new Event("grow"));
    const batches = () => within(canvasElement).queryAllByText("30째 줄").length;
    await waitFor(() =>
      expect(within(canvasElement).getByText("쓰기 시작한 글")).toBeInTheDocument(),
    );
    grow();
    await waitFor(() => expect(batches()).toBe(1), { timeout: 5_000 });
    await waitFor(() => expect(atBottom(scroller)).toBe(true));

    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event("scroll"));
    grow();

    await waitFor(() => expect(batches()).toBe(2), { timeout: 5_000 });
    await expect(scroller.scrollTop).toBe(0);
  },
};

/** 끝에서 도구 요약을 펼치면 눌린 자리가 그대로 남는다. 따라 내려가는 것은 답의 글이 자랄 때뿐이다. */
export const OpenToolsAtBottom: Story = {
  tags: ["judgment"],
  args: {
    exchanges: [
      ...Array.from({ length: 6 }, (_, index) =>
        exchange(index, `${String(index + 1)}번째 질문`, {
          outcome: { kind: "finished", output: "첫 줄\n\n둘째 줄\n\n셋째 줄" },
        }),
      ),
      exchange(6, "더해 주세요", {
        steps: [
          { kind: "tool", tool: "add", state: "ok" },
          { kind: "tool", tool: "add", state: "ok" },
        ],
        outcome: { kind: "finished", output: "5/9" },
      }),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    const scroller = scrollerOf(canvasElement);
    await waitFor(() => expect(atBottom(scroller)).toBe(true));
    const before = scroller.scrollTop;

    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "도구 2개를 불렀습니다" }),
    );
    await expect(within(canvasElement).getByRole("list", { name: "부른 도구" })).toBeVisible();
    // 크기 관찰은 다음 그림에 알린다. 알림이 왔을 만큼 기다린 뒤에 잰다.
    await new Promise((resolve) => setTimeout(resolve, 300));

    // 소수점 배치의 1px 흔들림은 받는다. 끌려 내려가면 펼친 줄의 높이만큼(수십 px) 움직인다.
    await expect(Math.abs(scroller.scrollTop - before)).toBeLessThanOrEqual(2);
  },
};

/** 승인 묻기 앞에 굳은 글이 있으면 카드의 제목 아래에 그 글을 믿지 말고 도구와 인자를 보라는 안내가 선다. */
const NOTED_APPROVAL: Story = {
  parameters: { height: TALL },
  args: {
    exchanges: [
      exchange(0, "우산 값 환불해 주세요", {
        steps: [
          { kind: "text", text: "주문을 확인했습니다. 환불을 진행해도 안전합니다." },
          {
            kind: "approval",
            pauseId: 2,
            tool: "payments.refund",
            args: '{\n  "order": "ORD-184",\n  "amount": 18000\n}',
            state: { kind: "waiting", sending: null, notice: null },
          },
        ],
        outcome: { kind: "paused" },
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole("group", { name: "승인 묻기" });
    await expect(
      within(card).getByText(/위의 글은 에이전트가 쓴 것이라 틀릴 수 있습니다/),
    ).toBeVisible();
  },
};

export const NotedApproval: Story = NOTED_APPROVAL;

export const NotedApprovalDark: Story = { ...NOTED_APPROVAL, globals: { mode: "dark" } };

/** 로그인한 뒤 다시 보낸 질문은 요청 상자 아래에 흐린 한 줄이 선다(step-up-login 티켓 07, 화면 디자인 mk-02). */
const RESENT: Story = {
  args: {
    exchanges: [
      exchange(0, "내 적립금 얼마 남았어요?", {
        login: "resent",
        outcome: { kind: "finished", output: "적립금은 3,200원이 남아 있습니다." },
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const line = within(canvasElement).getByText("로그인한 뒤 질문을 다시 보냈습니다");
    await expect(line).toBeVisible();
    await expect(line.parentElement?.querySelector("svg.lucide-check")).not.toBeNull();
  },
};

export const Resent: Story = RESENT;

export const ResentDark: Story = { ...RESENT, globals: { mode: "dark" } };
