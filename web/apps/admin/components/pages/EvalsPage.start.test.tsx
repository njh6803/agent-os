// 평가 시작 창(answer-eval 티켓 19, 명세 "시작 창이 알리는 것"). 첫 화면의 '평가 시작'이 창을 열고, 네 단계(세트와
// 에이전트, 모델, 돌리는 법, 확인)를 지나 시작하면 평가가 줄에 선다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.
// 권한은 지금 두 단계의 계정이 모두 참이라, 거짓을 보는 사례만 권한 함수(`organisms/permissions`)를 가짜로 바꾼다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { evaluation, evaluationSet, serveEvaluations } from "../../testing/evaluations";
import {
  AGENT_TOOLS,
  agentPlugin,
  modelPlugin,
  PLUGINS,
  serveStart,
  setVersion,
} from "../../testing/evaluationStart";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { evaluationPermissions } from "../organisms/permissions";
import { EvalsPage } from "./EvalsPage";

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: vi.fn(() => ({ manage: true, decideApprovals: true })),
}));

async function open(): Promise<void> {
  signedIn();
  renderPage(<EvalsPage />);
  await screen.findByRole("heading", { level: 1, name: "평가" });
}

/** '평가 시작'을 눌러 창을 열고 1단계가 읽히기를 기다린다. */
async function openStart(user: UserEvent): Promise<HTMLElement> {
  await user.click(await screen.findByRole("button", { name: "평가 시작" }));
  const dialog = await screen.findByRole("dialog", { name: "평가 시작" });
  await waitFor(() => {
    expect(next(dialog)).toHaveProperty("disabled", false);
  });
  return dialog;
}

function next(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("button", { name: "다음" });
}

function currentStep(dialog: HTMLElement): string {
  const steps = within(dialog).getByRole("list", { name: "단계" });
  const current = within(steps)
    .getAllByRole("listitem")
    .find((item) => item.getAttribute("aria-current") === "step");
  return current?.textContent ?? "";
}

function combo(dialog: HTMLElement, name: string): HTMLElement {
  return within(dialog).getByRole("combobox", { name });
}

/** 2단계로 가서 모델과(주면) 판정 모델을 고른다. */
async function toModels(
  user: UserEvent,
  dialog: HTMLElement,
  { model = "gpt-oss-20b", judge = "claude-opus-5" }: { model?: string; judge?: string } = {},
): Promise<void> {
  await user.click(next(dialog));
  await user.selectOptions(combo(dialog, "모델"), model);
  if (judge !== "") {
    await user.selectOptions(combo(dialog, "판정 모델"), judge);
  }
}

/** 3단계로 간다. */
async function toRun(
  user: UserEvent,
  dialog: HTMLElement,
  choices: { model?: string; judge?: string } = {},
): Promise<void> {
  await toModels(user, dialog, choices);
  await user.click(next(dialog));
  await within(dialog).findByRole("textbox", { name: "반복 횟수" });
}

async function toConfirm(
  user: UserEvent,
  dialog: HTMLElement,
  choices: { model?: string; judge?: string } = {},
): Promise<void> {
  await toRun(user, dialog, choices);
  await user.click(next(dialog));
}

/** 확인 단계의 알림을 차례대로 제목과 본문으로 읽는다. */
function notices(dialog: HTMLElement): string[] {
  return within(dialog)
    .queryAllByRole("status")
    .filter((item) => item.querySelector("p") !== null)
    .map((item) => item.textContent);
}

describe("시작", () => {
  test("네 단계를 지나 시작하면 고른 것이 서버에 가고 창이 닫히며 목록을 한 번 다시 읽는다", async () => {
    const user = userEvent.setup();
    const list = serveEvaluations();
    const server = serveStart();
    await open();
    const dialog = await openStart(user);
    expect(currentStep(dialog)).toContain("세트와 에이전트");

    await toModels(user, dialog);
    await user.type(within(dialog).getByRole("textbox", { name: "라이선스" }), "Apache-2.0");
    await user.click(next(dialog));
    await user.click(next(dialog));
    expect(currentStep(dialog)).toContain("확인");
    const reads = list.reads.length;
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.starts).toEqual([
      {
        set_id: "22222222-0000-4000-8000-000000000001",
        version: 3,
        agent: "assistant",
        model: "gpt-oss-20b",
        judge_model: "claude-opus-5",
        rounds: 1,
        approved_tools: [],
        model_card: { license: "Apache-2.0", quantization: null, gpu: null },
      },
    ]);
    expect(list.reads.length).toBe(reads + 1);
  });

  test("옛 판을 고르면 그 판의 번호로 시작한다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    const server = serveStart({
      version: (asked) =>
        asked === 2 ? setVersion({ version: 2, item_count: 10, criterion_count: 0 }) : setVersion(),
    });
    await open();
    const dialog = await openStart(user);

    await user.selectOptions(combo(dialog, "판"), "2");
    await within(dialog).findByText("항목 10개, 판정 기준 0개.");
    await toConfirm(user, dialog, { judge: "" });
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ version: 2, judge_model: null });
  });

  test("권한이 거짓이면 '평가 시작' 단추가 없다", async () => {
    vi.mocked(evaluationPermissions).mockReturnValue({ manage: false, decideApprovals: false });
    serveEvaluations();
    await open();
    await screen.findByRole("table", { name: "평가" });

    expect(screen.queryByRole("button", { name: "평가 시작" })).toBeNull();
    vi.mocked(evaluationPermissions).mockReturnValue({ manage: true, decideApprovals: true });
  });
});

describe("창이 열린 동안의 다시 읽기", () => {
  /** SWR 이 마운트 뒤 한동안 포커스를 흘려보내므로 그 너머로 민 뒤 창으로 돌아온다. */
  async function refocus(): Promise<void> {
    await vi.advanceTimersByTimeAsync(10_000);
    window.dispatchEvent(new Event("focus"));
  }

  test("새 판이 저장돼도 창을 열 때 읽은 판으로 시작한다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    serveEvaluations();
    let latest = 3;
    const server = serveStart({
      version: (asked) => setVersion({ version: asked ?? latest, latest_version: latest }),
    });
    await open();
    const dialog = await openStart(user);
    latest = 4;
    await refocus();
    await within(dialog).findByRole("combobox", { name: "판" });

    await toConfirm(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ version: 3 });
    vi.useRealTimers();
  });

  test("닫았다 다시 열면 그사이 저장된 새 판으로 시작한다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    let latest = 3;
    const server = serveStart({
      version: (asked) => setVersion({ version: asked ?? latest, latest_version: latest }),
    });
    await open();
    const first = await openStart(user);
    await user.click(within(first).getByRole("button", { name: "취소" }));
    latest = 4;

    const dialog = await openStart(user);
    await toConfirm(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ version: 4 });
  });

  test("다른 화면에 다녀와 창을 다시 열면 그사이 저장된 새 판으로 시작한다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    let latest = 3;
    const server = serveStart({
      version: (asked) => setVersion({ version: asked ?? latest, latest_version: latest }),
    });
    // 화면을 옮겨 다녀도 SWR 의 캐시는 하나로 남는다.
    const cache = new Map();
    signedIn();
    const visit = renderPage(<EvalsPage />, cache);
    const first = await openStart(user);
    await user.click(within(first).getByRole("button", { name: "취소" }));
    visit.unmount();
    latest = 4;

    renderPage(<EvalsPage />, cache);
    const dialog = await openStart(user);
    await toConfirm(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ version: 4 });
  });

  test("창을 연 채 세트를 바꿨다 돌아오면 그사이 저장된 새 판으로 시작한다", async () => {
    const user = userEvent.setup();
    const first = "22222222-0000-4000-8000-000000000001";
    const other = "22222222-0000-4000-8000-000000000002";
    serveEvaluations({ sets: [evaluationSet(), evaluationSet({ id: other, name: "다른 질문" })] });
    const server = serveStart();
    let latest = 3;
    network.use(
      http.get(api("/evaluation-sets/:id"), ({ params, request }) => {
        const asked = new URL(request.url).searchParams.get("version");
        return HttpResponse.json(
          params["id"] === other
            ? setVersion({ id: other, name: "다른 질문" })
            : setVersion({ version: Number(asked ?? latest), latest_version: latest }),
        );
      }),
    );
    await open();
    const dialog = await openStart(user);
    await user.selectOptions(combo(dialog, "평가 세트"), other);
    await waitFor(() => {
      expect(next(dialog)).toHaveProperty("disabled", false);
    });
    latest = 4;
    await user.selectOptions(combo(dialog, "평가 세트"), first);
    await waitFor(() => {
      expect(next(dialog)).toHaveProperty("disabled", false);
    });

    await toConfirm(user, dialog);
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ set_id: first, version: 4 });
  });

  test("다시 읽다 실패하면 고르던 칸을 지우고 실패만 보인다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    network.use(
      http.get(api("/plugins"), () =>
        HttpResponse.json(envelope("internal_error", "읽지 못했다"), { status: 500 }),
      ),
    );
    await refocus();

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("고를 것을 읽지 못했다");
    expect(within(dialog).queryByRole("combobox")).toBeNull();
    expect(next(dialog)).toHaveProperty("disabled", true);
    vi.useRealTimers();
  });

  test("확인 단계에서 에이전트가 꺼지면 단추를 죽이지 않고 서버의 글을 보인다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog);
    let reads = 0;
    network.use(
      http.get(api("/plugins"), () => {
        reads += 1;
        return HttpResponse.json([
          agentPlugin("assistant", { enabled: false }),
          ...PLUGINS.filter((row) => row.name !== "assistant"),
        ]);
      }),
      http.post(api("/evaluations"), () =>
        HttpResponse.json(envelope("conflict", "에이전트가 꺼져 있다"), { status: 409 }),
      ),
    );
    await refocus();
    await waitFor(() => {
      expect(reads).toBeGreaterThan(0);
    });

    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("에이전트가 꺼져 있다");
    vi.useRealTimers();
  });

  test("고른 에이전트가 목록에서 사라지면 다른 에이전트를 고른 것처럼 보이지 않는다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    network.use(
      http.get(api("/plugins"), () =>
        HttpResponse.json(PLUGINS.filter((row) => row.name !== "assistant")),
      ),
    );
    await refocus();

    await waitFor(() => {
      expect(next(dialog)).toHaveProperty("disabled", true);
    });
    expect(combo(dialog, "에이전트")).toHaveProperty("value", "");
    vi.useRealTimers();
  });
});

describe("모델", () => {
  test("매니페스트가 모델을 정한 에이전트는 모델을 고를 수 없고 까닭이 보이며, 본문에 모델을 싣지 않는다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    const server = serveStart();
    await open();
    const dialog = await openStart(user);

    await user.selectOptions(combo(dialog, "에이전트"), "calc");
    await waitFor(() => {
      expect(next(dialog)).toHaveProperty("disabled", false);
    });
    await user.click(next(dialog));
    expect(combo(dialog, "모델")).toHaveProperty("disabled", true);
    expect(combo(dialog, "모델")).toHaveProperty("value", "claude-opus-5");
    within(dialog).getByText(
      "이 에이전트의 매니페스트가 모델을 claude-opus-5로 정해 고를 수 없다.",
    );
    await user.selectOptions(combo(dialog, "판정 모델"), "claude-opus-5");
    await user.click(next(dialog));
    await user.click(next(dialog));
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({ agent: "calc", model: null });
  });

  test("판정 기준이 든 세트면 판정 모델을 골라야 다음으로 간다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);

    await user.click(next(dialog));
    await user.selectOptions(combo(dialog, "모델"), "gpt-oss-20b");
    expect(next(dialog)).toHaveProperty("disabled", true);
    within(dialog).getByText("항목 50개의 답을 판정한다. 사람이 나중에 고칠 수 있다.");
    await user.selectOptions(combo(dialog, "판정 모델"), "claude-opus-5");
    expect(next(dialog)).toHaveProperty("disabled", false);
  });

  test("판정 기준이 없는 세트면 판정 모델을 묻지 않는다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart({ version: () => setVersion({ criterion_count: 0 }) });
    await open();
    const dialog = await openStart(user);

    await user.click(next(dialog));
    expect(within(dialog).queryByRole("combobox", { name: "판정 모델" })).toBeNull();
    within(dialog).getByText("이 세트에는 판정 기준이 없어 판정 모델을 쓰지 않는다.");
    await user.selectOptions(combo(dialog, "모델"), "gpt-oss-20b");
    expect(next(dialog)).toHaveProperty("disabled", false);
  });

  test("꺼진 모델은 고를 수 없다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await user.click(next(dialog));

    for (const name of ["모델", "판정 모델"]) {
      const option = within(combo(dialog, name)).getByRole("option", {
        name: "gemma-4-26b (꺼짐)",
      });
      expect(option).toHaveProperty("disabled", true);
    }
  });
});

describe("항목", () => {
  test("항목이 하나도 없는 판은 까닭과 함께 막는다", async () => {
    const user = userEvent.setup();
    serveEvaluations({ sets: [evaluationSet({ item_count: 0, criterion_count: 0 })] });
    serveStart({ version: () => setVersion({ item_count: 0, criterion_count: 0 }) });
    await open();
    await user.click(await screen.findByRole("button", { name: "평가 시작" }));
    const dialog = await screen.findByRole("dialog", { name: "평가 시작" });

    await within(dialog).findByText("이 판에는 항목이 없어 평가할 수 없다.");
    expect(next(dialog)).toHaveProperty("disabled", true);
  });
});

describe("미리 승인", () => {
  test("막힌 도구는 고를 수 없게 까닭을 적고, 도구마다 연결의 이름을 함께 보인다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);

    const allowed = within(dialog).getByRole("checkbox", { name: "get_document" });
    const blocked = within(dialog).getByRole("checkbox", { name: "list_knowledge_bases" });
    expect(allowed).toHaveProperty("disabled", false);
    expect(blocked).toHaveProperty("disabled", true);
    expect(allowed.closest("li")?.textContent).toContain("docs");
    expect(blocked.closest("li")?.textContent).toContain(
      "운영자 규칙이 막은 도구라 승인해도 부르지 않는다.",
    );
  });

  test("목록에 없는 도구는 연결을 고르고 이름을 적어 더한다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    const server = serveStart({ tools: { ...AGENT_TOOLS, servers: ["docs", "billing"] } });
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);

    await user.selectOptions(combo(dialog, "연결"), "billing");
    await user.type(within(dialog).getByRole("textbox", { name: "도구 이름" }), "refund{Enter}");
    expect(currentStep(dialog)).toContain("돌리는 법");
    expect(within(dialog).getByRole("checkbox", { name: "refund" })).toHaveProperty(
      "checked",
      true,
    );
    await user.click(within(dialog).getByRole("checkbox", { name: "get_document" }));
    await user.click(next(dialog));
    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    await waitFor(() => {
      expect(server.starts).toHaveLength(1);
    });
    expect(server.starts[0]).toMatchObject({
      approved_tools: [
        { server: "docs", tool: "get_document" },
        { server: "billing", tool: "refund" },
      ],
    });
  });

  test("이름에 *를 적거나 막힌 도구를 적으면 더하지 않고 까닭을 알린다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    const name = within(dialog).getByRole("textbox", { name: "도구 이름" });

    await user.type(name, "send_*{Enter}");
    within(dialog).getByText("이름에 *를 적을 수 없다. 멈춘 실행에는 진짜 도구 이름이 남는다.");
    expect(within(dialog).queryByRole("checkbox", { name: "send_*" })).toBeNull();

    await user.clear(name);
    await user.type(name, "list_knowledge_bases{Enter}");
    within(dialog).getByText("운영자 규칙이 막은 도구다.");
    expect(within(dialog).getByRole("checkbox", { name: "list_knowledge_bases" })).toHaveProperty(
      "checked",
      false,
    );
  });

  test("에이전트를 바꾸면 앞 에이전트에서 고른 도구와 적은 도구를 버린다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    await user.click(within(dialog).getByRole("checkbox", { name: "get_document" }));
    await user.type(within(dialog).getByRole("textbox", { name: "도구 이름" }), "refund{Enter}");

    await user.click(within(dialog).getByRole("button", { name: "이전" }));
    await user.click(within(dialog).getByRole("button", { name: "이전" }));
    await user.selectOptions(combo(dialog, "에이전트"), "calc");
    await waitFor(() => {
      expect(next(dialog)).toHaveProperty("disabled", false);
    });
    await user.click(next(dialog));
    await user.selectOptions(combo(dialog, "판정 모델"), "claude-opus-5");
    await user.click(next(dialog));

    expect(await within(dialog).findByRole("checkbox", { name: "get_document" })).toHaveProperty(
      "checked",
      false,
    );
    expect(within(dialog).queryByRole("checkbox", { name: "refund" })).toBeNull();
  });

  test("'승인 결정' 권한이 없으면 도구를 고를 수 없고 직접 적는 줄이 없다", async () => {
    vi.mocked(evaluationPermissions).mockReturnValue({ manage: true, decideApprovals: false });
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);

    expect(within(dialog).getByRole("checkbox", { name: "get_document" })).toHaveProperty(
      "disabled",
      true,
    );
    within(dialog).getByText("미리 승인하려면 ‘승인 결정’ 권한이 있어야 한다.");
    expect(within(dialog).queryByRole("textbox", { name: "도구 이름" })).toBeNull();
    vi.mocked(evaluationPermissions).mockReturnValue({ manage: true, decideApprovals: true });
  });

  test("반복 횟수가 1에서 5의 정수가 아니면 다음으로 가지 못한다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    const rounds = within(dialog).getByRole("textbox", { name: "반복 횟수" });

    await user.clear(rounds);
    await user.type(rounds, "6");
    expect(next(dialog)).toHaveProperty("disabled", true);
    within(dialog).getByText("1에서 5까지의 정수로 적는다.");
  });
});

describe("확인", () => {
  test("실행 수는 항목 × 회차이고 판정 호출 수는 판정 기준이 있는 항목 × 회차다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    const rounds = within(dialog).getByRole("textbox", { name: "반복 횟수" });
    await user.clear(rounds);
    await user.type(rounds, "3");
    await user.click(next(dialog));

    within(dialog).getByText("실행 465번(항목 155개 × 3회), 판정 모델 호출 150번");
    within(dialog).getByText("판정이 실패하면 한 번 더 부를 수 있다.");
  });

  test("판정 기준이 없는 세트면 판정 호출 수와 판정 모델의 줄이 없다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart({ version: () => setVersion({ criterion_count: 0 }) });
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog, { judge: "" });

    within(dialog).getByText("실행 155번(항목 155개 × 1회)");
    expect(within(dialog).queryByText("판정 모델")).toBeNull();
    expect(within(dialog).queryByText("판정이 실패하면 한 번 더 부를 수 있다.")).toBeNull();
  });

  test("주소로 붙는 모델 서버와 외부 API의 판정 모델이 나가는 글을 표의 차례로 알린다", async () => {
    const user = userEvent.setup();
    serveEvaluations({
      active: [evaluation({ id: "a", state: "running" }), evaluation({ id: "b", state: "queued" })],
      worker_running: false,
    });
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    await user.click(within(dialog).getByRole("checkbox", { name: "get_document" }));
    await user.click(next(dialog));

    expect(notices(dialog)).toEqual([
      "글이 모델 서버로 간다gpt-oss-20b는 gpu-01.internal의 모델 서버다. 질문과, 에이전트가 도구로 받은 문서의 글이 그 서버로 간다.",
      "판정에 쓰는 글이 외부 API로 나간다claude-opus-5는 외부 API(Anthropic)다. 항목 50개의 질문, 기대하는 답의 요지, 답, 도구가 준 글이 밖으로 나간다.",
      "미리 승인한 도구를 사람이 보지 않고 부른다get_document를 사람에게 묻지 않고 실제로 부른다. 실행 155번에서 한 번에 여러 번 부를 수도 있다.",
      "앞에 평가 2개가 있다한 번에 하나씩 돌아, 앞의 것이 끝나면 시작한다.",
      "평가를 돌리는 worker가 떠 있지 않다시작하면 줄에 서고, worker를 띄우면 돈다.",
    ]);
  });

  test("화면이 주소로 읽지 못하는 모델 서버 주소는 적은 그대로 알린다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart({
      plugins: [
        agentPlugin("assistant"),
        modelPlugin("gpt-oss-20b", {
          provider: "openai-compatible",
          base_url: "http://gpu-01.internal:80000/v1",
        }),
        modelPlugin("claude-opus-5"),
      ],
    });
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog);

    expect(notices(dialog)[0]).toContain(
      "gpt-oss-20b는 http://gpu-01.internal:80000/v1의 모델 서버다.",
    );
  });

  test("외부 API 모델과 같은 판정 모델이면 자기가 쓴 답을 판정한다고 알린다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog, { model: "claude-opus-5" });

    expect(notices(dialog)).toEqual([
      "글이 외부 API로 나간다claude-opus-5는 외부 API(Anthropic)다. 질문과, 에이전트가 도구로 받은 문서의 글이 밖으로 나간다.",
      "판정에 쓰는 글이 외부 API로 나간다claude-opus-5는 외부 API(Anthropic)다. 항목 50개의 질문, 기대하는 답의 요지, 답, 도구가 준 글이 밖으로 나간다.",
      "판정 모델이 재는 모델과 같다판정 모델이 자기가 쓴 답을 판정한다. 다른 모델을 고르면 정답률을 더 믿을 수 있다.",
    ]);
  });

  test("읽는 법이 없는 세트면 판정 모델의 글에서 도구가 준 글을 뺀다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart({
      plugins: [
        ...PLUGINS,
        modelPlugin("judge-server", {
          provider: "openai-compatible",
          base_url: "http://judge.internal/v1",
        }),
      ],
      version: () => setVersion({ has_reading: false }),
    });
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog, { judge: "judge-server" });

    expect(notices(dialog)[1]).toBe(
      "판정에 쓰는 글이 모델 서버로 간다judge-server는 judge.internal의 모델 서버다. 항목 50개의 질문, 기대하는 답의 요지, 답이 그 서버로 간다.",
    );
  });

  test("두 연결의 같은 이름 도구를 고르면 연결의 이름을 함께 적는다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart({ tools: { ...AGENT_TOOLS, servers: ["docs", "billing"] } });
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    await user.click(within(dialog).getByRole("checkbox", { name: "get_document" }));
    await user.selectOptions(combo(dialog, "연결"), "billing");
    await user.type(
      within(dialog).getByRole("textbox", { name: "도구 이름" }),
      "get_document{Enter}",
    );
    await user.click(next(dialog));

    const tools = notices(dialog).find((text) => text.startsWith("미리 승인한 도구"));
    expect(tools).toContain("get_document(docs), get_document(billing)를");
  });

  test("'다음' 자리에서 Enter 를 두 번 눌러도 시작하지 않는다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    const server = serveStart();
    await open();
    const dialog = await openStart(user);
    await toRun(user, dialog);
    next(dialog).focus();

    await user.keyboard("{Enter}{Enter}");

    expect(currentStep(dialog)).toContain("확인");
    expect(server.starts).toEqual([]);
  });

  test("시작을 보내는 동안에는 '수정'과 '이전'을 누를 수 없다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    network.use(http.post(api("/evaluations"), () => new Promise<never>(() => {})));
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog);

    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    expect(within(dialog).getByRole("button", { name: "모델 수정" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(within(dialog).getByRole("button", { name: "이전" })).toHaveProperty("disabled", true);
  });

  test("'수정'은 그 값을 고르는 단계로 돌아가고 고른 것은 남는다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog);

    await user.click(within(dialog).getByRole("button", { name: "모델 수정" }));

    expect(currentStep(dialog)).toContain("모델");
    expect(combo(dialog, "모델")).toHaveProperty("value", "gpt-oss-20b");
    expect(combo(dialog, "판정 모델")).toHaveProperty("value", "claude-opus-5");
  });
});

describe("실패", () => {
  test.each([
    {
      name: "꺼진 것이 있다",
      status: 409,
      body: envelope("conflict", "에이전트나 그 연결이 꺼져 있다"),
      shown: "에이전트나 그 연결이 꺼져 있다",
    },
    {
      name: "권한이 없다",
      status: 403,
      body: envelope("forbidden", "권한이 없다"),
      shown: "권한이 없다",
    },
    {
      name: "틀린 값",
      status: 422,
      body: {
        ...envelope("invalid_request", "요청이 올바르지 않다"),
        violations: [{ field: "body.version", message: "항목이 없는 판이다" }],
      },
      shown: "항목이 없는 판이다",
    },
  ])("서버가 $name 고 막으면 그 글이 보이고 고른 것이 남는다", async ({ status, body, shown }) => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    network.use(http.post(api("/evaluations"), () => HttpResponse.json(body, { status })));
    await open();
    const dialog = await openStart(user);
    await toConfirm(user, dialog);

    await user.click(within(dialog).getByRole("button", { name: "평가 시작" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("평가를 시작하지 못했다");
    expect(alert.textContent).toContain(shown);
    await user.click(within(dialog).getByRole("button", { name: "모델 수정" }));
    expect(combo(dialog, "모델")).toHaveProperty("value", "gpt-oss-20b");
  });

  test.each([
    { name: "플러그인", path: "/plugins" },
    { name: "평가 세트", path: "/evaluation-sets/:id" },
    { name: "에이전트의 도구", path: "/evaluation-agents/:name" },
  ])("$name 읽기에 실패하면 실패만 보이고 다음으로 가지 못한다", async ({ path }) => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    network.use(
      http.get(api(path), () =>
        HttpResponse.json(envelope("internal_error", "읽지 못했다"), { status: 500 }),
      ),
    );
    await open();
    await user.click(await screen.findByRole("button", { name: "평가 시작" }));
    const dialog = await screen.findByRole("dialog", { name: "평가 시작" });

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("고를 것을 읽지 못했다");
    expect(next(dialog)).toHaveProperty("disabled", true);
    expect(within(dialog).queryByRole("combobox")).toBeNull();
  });

  test("취소하면 창이 닫히고 다시 열면 처음부터 고른다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toModels(user, dialog);
    // '취소'는 1단계에만 있고(그림), 그 뒤 단계에서는 '이전'으로 돌아가거나 Esc 로 닫는다
    await user.click(within(dialog).getByRole("button", { name: "이전" }));
    await user.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const reopened = await openStart(user);
    expect(currentStep(reopened)).toContain("세트와 에이전트");
  });

  test("2단계에서 Esc 를 누르면 창이 닫힌다", async () => {
    const user = userEvent.setup();
    serveEvaluations();
    serveStart();
    await open();
    const dialog = await openStart(user);
    await toModels(user, dialog);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
