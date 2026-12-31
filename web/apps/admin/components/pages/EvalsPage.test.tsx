// 평가 메뉴의 첫 화면(answer-eval 티켓 16). 탭 둘(평가, 평가 세트)과 상태마다의 줄, 다시 읽기, 빈 화면, worker 알림이 이
// 화면의 행동이다. 쓰기(중지, 이어 돌리기, 다시 돌리기, 지우기)와 권한은 `EvalsPage.write.test.tsx` 가 본다. 주 이음매다.
// 화면을 그려 보고 HTTP 만 MSW 가 받는다.
//
// 본문 칸이 `split` 이상이면 표, 미만이면 목록을 보이는 두 갈래를 함께 그리고 CSS 로 하나를 숨기는데, jsdom 은 CSS 를 싣지
// 않아 둘이 다 있다. 그래서 줄은 표 안에서 찾는다. 이 파일의 시간대는 America/New_York 라 서버의 UTC 시각이 5시간 늦게
// 적힌다(12월은 표준시, UTC-5).

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { evaluation, evaluationSet, serveEvaluations } from "../../testing/evaluations";
import { signedIn } from "../../testing/session";
import { EvalsPage } from "./EvalsPage";

async function open(): Promise<void> {
  signedIn();
  renderPage(<EvalsPage />);
  await screen.findByRole("heading", { level: 1, name: "평가" });
}

/** 평가 탭의 표에서 시작한 때로 줄을 찾는다. */
async function row(startedAt: string): Promise<HTMLElement> {
  const table = await screen.findByRole("table", { name: "평가" });
  const cell = within(table).getByRole("rowheader", { name: startedAt });
  const found = cell.closest("tr");
  if (found === null) {
    throw new Error(`${startedAt} 의 줄이 없다`);
  }
  return found;
}

async function startedTimes(): Promise<string[]> {
  const table = await screen.findByRole("table", { name: "평가" });
  return within(table)
    .getAllByRole("rowheader")
    .map((cell) => cell.textContent);
}

describe("목록", () => {
  test("탐색의 평가가 지금 화면으로 표시되고 대화 다음에 선다", async () => {
    serveEvaluations({ evaluations: [evaluation()] });
    await open();

    const link = screen.getByRole("link", { name: "평가" });
    expect(link.getAttribute("href")).toBe("/evals");
    expect(link.getAttribute("aria-current")).toBe("page");
    const labels = screen
      .getAllByRole("link")
      .map((item) => item.textContent)
      .filter((label) => ["플러그인", "대화", "평가", "설정"].includes(label));
    expect(labels).toEqual(["플러그인", "대화", "평가", "설정"]);
  });

  test("탭 둘의 이름에 평가와 평가 세트의 수가 함께 적힌다", async () => {
    serveEvaluations({
      evaluations: [evaluation()],
      total: 6,
      sets: [evaluationSet(), evaluationSet({ id: "b", name: "범위 밖 질문" })],
    });
    await open();

    expect(await screen.findByRole("tab", { name: "평가 6" })).toHaveProperty(
      "ariaSelected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "평가 세트 2" })).toHaveProperty(
      "ariaSelected",
      "false",
    );
  });

  test("평가 줄의 시작한 때가 그 평가의 결과 화면으로 간다", async () => {
    serveEvaluations({ evaluations: [evaluation({ id: "new" })] });
    await open();

    const link = within(await row("2026-12-22 16:04")).getByRole("link", {
      name: "2026-12-22 16:04",
    });

    expect(link.getAttribute("href")).toBe("/evals/new");
  });

  test("도는 것과 기다리는 것을 도는 차례대로 위에 두고 나머지는 서버가 준 차례로 아래에 둔다", async () => {
    serveEvaluations({
      active: [
        evaluation({ id: "run", state: "running", started_at: "2026-12-23T20:32:00Z" }),
        evaluation({ id: "wait", state: "queued", ahead: 1, started_at: "2026-12-23T20:36:00Z" }),
      ],
      evaluations: [
        evaluation({ id: "new", started_at: "2026-12-22T21:04:00Z" }),
        evaluation({ id: "old", started_at: "2026-12-21T19:20:00Z" }),
      ],
    });
    await open();

    expect(await startedTimes()).toEqual([
      "2026-12-23 15:32",
      "2026-12-23 15:36",
      "2026-12-22 16:04",
      "2026-12-21 14:20",
    ]);
  });

  test("도는 평가는 끝난 수와 실패한 수를 적고 정답률 자리에 끝나면 센다고 적는다", async () => {
    serveEvaluations({
      active: [
        evaluation({
          state: "running",
          slot_count: 155,
          finished_count: 24,
          failed_count: 1,
          criterion_count: 50,
          accuracy: null,
        }),
      ],
      evaluations: [],
    });
    await open();

    const running = await row("2026-12-22 16:04");
    expect(running.textContent).toContain("도는 중");
    expect(running.textContent).toContain("24 / 155");
    expect(running.textContent).toContain("실패 1");
    expect(within(running).getByText("끝나면 센다")).toBeDefined();
  });

  test("기다리는 평가에는 앞에 있는 수를 적는다", async () => {
    serveEvaluations({
      active: [evaluation({ state: "queued", ahead: 2, accuracy: null })],
      evaluations: [],
    });
    await open();

    const waiting = await row("2026-12-22 16:04");
    expect(waiting.textContent).toContain("기다리는 중");
    expect(within(waiting).getByText("앞에 2개")).toBeDefined();
  });

  test.each([
    ["stopped", "운영자가 중지했다"],
    ["restored", "백업을 복원했다"],
    ["account_blocked", "미리 승인한 계정이 막혔거나 '승인 결정' 권한을 잃었다"],
  ] as const)("중단된 평가(%s)는 중단됨과 끝난 수와 까닭 한 줄을 보인다", async (why, reason) => {
    serveEvaluations({
      evaluations: [
        evaluation({
          state: "interrupted",
          interruption: why,
          slot_count: 150,
          finished_count: 88,
          accuracy: null,
        }),
      ],
    });
    await open();

    const stopped = await row("2026-12-22 16:04");
    expect(stopped.textContent).toContain("중단됨");
    expect(stopped.textContent).toContain("88 / 150");
    expect(within(stopped).getByText(reason)).toBeDefined();
  });

  test("정답률은 비율과 센 수를 적고 판정이 없는 답이 있으면 아래에 그 수를 적는다", async () => {
    serveEvaluations({
      evaluations: [
        evaluation({ criterion_count: 50, accuracy: { correct: 39, counted: 49, unjudged: 1 } }),
      ],
    });
    await open();

    const finished = await row("2026-12-22 16:04");
    expect(finished.textContent).toContain("80%");
    expect(finished.textContent).toContain("39 / 49");
    expect(within(finished).getByText("판정 없음 1개")).toBeDefined();
  });

  test("비율이 반에 걸리면 보고서처럼 올려 적는다", async () => {
    serveEvaluations({
      evaluations: [
        evaluation({ criterion_count: 40, accuracy: { correct: 23, counted: 40, unjudged: 0 } }),
      ],
    });
    await open();

    expect((await row("2026-12-22 16:04")).textContent).toContain("58%");
  });

  test("판정이 없는 답이 없으면 그 줄을 두지 않고, 여러 회차면 번으로 센다", async () => {
    serveEvaluations({
      evaluations: [
        evaluation({
          id: "clean",
          criterion_count: 50,
          accuracy: { correct: 46, counted: 50, unjudged: 0 },
        }),
        evaluation({
          id: "repeated",
          started_at: "2026-12-21T19:20:00Z",
          rounds: 3,
          criterion_count: 50,
          accuracy: { correct: 117, counted: 147, unjudged: 3 },
        }),
      ],
    });
    await open();

    expect((await row("2026-12-22 16:04")).textContent).not.toContain("판정 없음");
    expect(within(await row("2026-12-21 14:20")).getByText("판정 없음 3번")).toBeDefined();
  });

  test("판정 기준이 없는 세트의 평가는 정답률 자리에 그렇게 적는다", async () => {
    serveEvaluations({ evaluations: [evaluation({ criterion_count: 0, accuracy: null })] });
    await open();

    const finished = await row("2026-12-22 16:04");
    expect(within(finished).getByText("판정 기준 없음")).toBeDefined();
  });
});

describe("평가 세트 탭", () => {
  test("주소의 질의가 평가 세트 탭을 고르고 그 줄을 보인다", async () => {
    history.replaceState(null, "", "/evals?tab=sets");
    serveEvaluations({
      sets: [
        evaluationSet({ version: 3, item_count: 155, criterion_count: 50 }),
        evaluationSet({ id: "b", name: "도구 호출 확인", item_count: 12, criterion_count: 0 }),
      ],
    });
    await open();

    const table = await screen.findByRole("table", { name: "평가 세트" });
    const [first, second] = within(table).getAllByRole("rowheader");
    expect(first?.textContent).toBe("공개 문서 질문");
    expect(second?.textContent).toBe("도구 호출 확인");
    const firstRow = first?.closest("tr")?.textContent ?? "";
    expect(firstRow).toContain("판 3");
    expect(firstRow).toContain("155개");
    expect(firstRow).toContain("50개");
    expect(firstRow).toContain("2026-12-20 10:12");
    expect(firstRow).toContain("kim.dev");
    expect(second?.closest("tr")?.textContent).toContain("없음");
    expect(screen.queryByRole("table", { name: "평가" })).toBeNull();
  });

  test("탭을 누르면 주소의 질의가 바뀌고, 평가 탭으로 돌아오면 질의가 없어진다", async () => {
    serveEvaluations();
    await open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("tab", { name: /^평가 세트/ }));
    expect(location.pathname + location.search).toBe("/?tab=sets");
    expect(screen.getByRole("table", { name: "평가 세트" })).toBeDefined();

    await user.click(screen.getByRole("tab", { name: /^평가 \d/ }));
    expect(location.search).toBe("");
    expect(screen.getByRole("table", { name: "평가" })).toBeDefined();
  });

  test("방향 글쇠로 탭을 옮긴다", async () => {
    serveEvaluations();
    await open();
    const user = userEvent.setup();

    const first = await screen.findByRole("tab", { name: /^평가 \d/ });
    first.focus();
    await user.keyboard("{ArrowRight}");

    const second = screen.getByRole("tab", { name: /^평가 세트/ });
    expect(second).toHaveProperty("ariaSelected", "true");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(first);
  });

  test.each(["Alt", "Control", "Meta"])(
    "%s 글쇠를 함께 누른 방향 글쇠는 브라우저에 맡겨 탭을 옮기지 않는다",
    async (modifier) => {
      serveEvaluations();
      await open();
      const user = userEvent.setup();

      const first = await screen.findByRole("tab", { name: /^평가 \d/ });
      first.focus();
      await user.keyboard(`{${modifier}>}{ArrowLeft}{/${modifier}}`);

      expect(first).toHaveProperty("ariaSelected", "true");
      expect(document.activeElement).toBe(first);
    },
  );
});

describe("빈 화면과 알림", () => {
  test("평가 세트도 평가도 없으면 무엇부터 해야 하는지만 읽고 탭과 새로 고침은 없다", async () => {
    serveEvaluations({ evaluations: [], sets: [] });
    await open();

    expect(
      await screen.findByRole("heading", { level: 2, name: "평가 세트가 없다" }),
    ).toBeDefined();
    expect(
      screen.getByText(
        "평가 세트는 에이전트에게 보낼 질문과 답을 확인할 검사를 묶은 것이다. 하나를 만들면 에이전트와 모델을 골라 평가를 시작할 수 있다.",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("button", { name: "새로 고침" })).toBeNull();
  });

  test("평가 세트는 있고 평가가 없으면 탭 안에 빈 한 줄이 선다", async () => {
    serveEvaluations({ evaluations: [] });
    await open();

    expect(await screen.findByText("평가가 없다")).toBeDefined();
    expect(screen.getByRole("tab", { name: "평가 0" })).toBeDefined();
  });

  test("worker가 떠 있지 않으면 알리고 기다리는 평가의 수를 적는다", async () => {
    serveEvaluations({
      worker_running: false,
      active: [
        evaluation({ id: "a", state: "queued", ahead: 0 }),
        evaluation({ id: "b", state: "queued", ahead: 1 }),
      ],
      evaluations: [],
    });
    await open();

    const title = await screen.findByText("평가를 돌리는 worker가 떠 있지 않다");
    expect(title.closest('[role="status"]')?.textContent).toContain(
      "기다리는 평가 2개는 worker를 띄우면 차례로 돈다.",
    );
  });

  test("worker가 떠 있지 않고 기다리는 평가가 없으면 시작하면 줄에 선다고 적는다", async () => {
    serveEvaluations({ worker_running: false });
    await open();

    expect(
      await screen.findByText("평가를 시작하면 줄에 서고, worker를 띄우면 돈다."),
    ).toBeDefined();
  });

  test("worker가 떠 있으면 알림이 없다", async () => {
    serveEvaluations();
    await open();
    await screen.findByRole("table", { name: "평가" });

    expect(screen.queryByText("평가를 돌리는 worker가 떠 있지 않다")).toBeNull();
  });
});

describe("읽기", () => {
  test("다시 읽다 실패하면 이미 보인 것을 지우고 실패만 보인다", async () => {
    serveEvaluations();
    await open();
    await screen.findByRole("table", { name: "평가" });

    network.use(
      http.get(api("/evaluations"), () =>
        HttpResponse.json(envelope("internal_error", "저장소에 닿지 못했다"), { status: 500 }),
      ),
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "새로 고침" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 목록을 읽지 못했다");
    expect(alert.textContent).toContain("저장소에 닿지 못했다");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("빈 화면에서 창으로 돌아와 다시 읽다 실패하면 실패와 '새로 고침'이 선다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveEvaluations({ evaluations: [], sets: [] });
    await open();
    await screen.findByRole("heading", { level: 2, name: "평가 세트가 없다" });
    await vi.advanceTimersByTimeAsync(10_000);

    network.use(
      http.get(api("/evaluations"), () =>
        HttpResponse.json(envelope("internal_error", "저장소에 닿지 못했다"), { status: 500 }),
      ),
    );
    window.dispatchEvent(new Event("focus"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 목록을 읽지 못했다");
    expect(screen.getByRole("button", { name: "새로 고침" })).toBeDefined();
    vi.useRealTimers();
  });

  test("평가 세트를 읽지 못해도 실패만 보인다", async () => {
    serveEvaluations();
    network.use(
      http.get(api("/evaluation-sets"), () =>
        HttpResponse.json(envelope("internal_error", "저장소에 닿지 못했다"), { status: 500 }),
      ),
    );
    await open();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 세트를 읽지 못했다");
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("새로 고침은 목록과 세트를 다시 읽어 끝난 수를 바꾼다", async () => {
    const server = serveEvaluations({
      active: [evaluation({ state: "running", slot_count: 10, finished_count: 1 })],
      evaluations: [],
    });
    await open();
    expect((await row("2026-12-22 16:04")).textContent).toContain("1 / 10");

    server.active = [evaluation({ state: "running", slot_count: 10, finished_count: 4 })];
    await userEvent.setup().click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(async () => {
      expect((await row("2026-12-22 16:04")).textContent).toContain("4 / 10");
    });
  });

  test("다른 창에 갔다 돌아오면 다시 읽고, 시간이 흐르는 것만으로는 읽지 않는다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const server = serveEvaluations();
    await open();
    await screen.findByRole("table", { name: "평가" });
    const reads = server.reads.length;

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(server.reads).toHaveLength(reads);

    window.dispatchEvent(new Event("focus"));
    await waitFor(() => {
      expect(server.reads.length).toBeGreaterThan(reads);
    });
    vi.useRealTimers();
  });

  test("더 보기는 다음 쪽을 잇고, 쪽을 읽는 사이에 도는 평가가 옮겨 와도 한 번만 선다", async () => {
    const running = evaluation({
      id: "run",
      state: "running",
      started_at: "2026-12-23T20:32:00Z",
    });
    const server = serveEvaluations({
      active: [running],
      evaluations: [
        evaluation({ id: "1", started_at: "2026-12-22T21:04:00Z" }),
        // 다음 쪽에 같은 평가가 끝난 모양으로도 온다.
        { ...running, state: "finished" },
        evaluation({ id: "2", started_at: "2026-12-21T19:20:00Z" }),
      ],
      pageSize: 2,
    });
    await open();
    expect(await startedTimes()).toEqual(["2026-12-23 15:32", "2026-12-22 16:04"]);

    await userEvent.setup().click(screen.getByRole("button", { name: "더 보기" }));

    await waitFor(async () => {
      expect(await startedTimes()).toEqual([
        "2026-12-23 15:32",
        "2026-12-22 16:04",
        "2026-12-21 14:20",
      ]);
    });
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
    expect(server.reads).toContain("2");
  });
});
