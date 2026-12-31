// 평가 둘 견주기 화면(answer-eval 티켓 23, 그림 compare·compare-warn·report). 주소의 `base`(기준)와 `other`(견줄 평가)를 읽어
// 숫자와 유형과 항목을 나란히 놓는 것, 고를 수 없는 짝, 알림, 내려받기 창이 이 화면의 행동이다. 주 이음매다. 화면을 그려
// 보고 HTTP 만 MSW 가 받는다.
//
// 본문 칸이 `split` 이상이면 표, 미만이면 목록을 보이는 두 갈래를 함께 그리고 CSS 로 하나를 숨기는데, jsdom 은 CSS 를 싣지
// 않아 둘이 다 있다. 그래서 줄은 표 안에서 찾는다. 시간대는 America/New_York 이라 서버의 UTC 시각이 5시간 늦게 적힌다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ALL_NOTICES,
  BASE_ID,
  baseRow,
  comparedItem,
  comparison,
  comparisonNumbers,
  OTHER_ID,
  otherRow,
} from "../../testing/comparisons";
import { evaluation, serveEvaluations } from "../../testing/evaluations";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { EvaluationComparisonPage } from "./EvaluationComparisonPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

const OTHER_LABEL = "2026-12-22 16:04, 공개 문서 질문 판 3, gpt-oss-20b";
const BASE_LABEL = "2026-12-21 14:20, 공개 문서 질문 판 3, claude-opus-5";

/** 저장한 파일의 이름과 글. 브라우저의 저장은 jsdom 에 없어 링크를 누르는 자리에서 잡는다. */
const saved: { name: string; blob: Blob }[] = [];

beforeEach(() => {
  permissions.manage = true;
  permissions.decideApprovals = true;
  saved.length = 0;
  let last: Blob | undefined;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    last = blob;
    return "blob:report";
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (this.download !== "" && last !== undefined) {
      saved.push({ name: this.download, blob: last });
    }
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** 견주기 경로가 받은 `base`·`other` 를 적으며 답한다. */
function serveComparison(make: (base: string, other: string) => Response): string[] {
  const reads: string[] = [];
  network.use(
    http.get(api("/evaluation-comparison"), ({ request }) => {
      const query = new URL(request.url).searchParams;
      const base = query.get("base") ?? "";
      const other = query.get("other") ?? "";
      reads.push(`${base} ${other}`);
      return make(base, other);
    }),
  );
  return reads;
}

interface Opening {
  readonly base?: string | null;
  readonly other?: string | null;
}

async function open({ base = BASE_ID, other = OTHER_ID }: Opening = {}): Promise<UserEvent> {
  signedIn();
  const query = new URLSearchParams();
  if (base !== null) {
    query.set("base", base);
  }
  if (other !== null) {
    query.set("other", other);
  }
  history.replaceState(null, "", `/evals/compare?${query.toString()}`);
  renderPage(<EvaluationComparisonPage />);
  await screen.findByRole("combobox", { name: "기준" });
  return userEvent.setup();
}

/** 두 평가와 견주기를 세우고 숫자 표가 설 때까지 기다린다. */
async function openCompared(
  answer: ReturnType<typeof comparison> = comparison(),
): Promise<UserEvent> {
  serveEvaluations({ evaluations: [otherRow(), baseRow()] });
  serveComparison(() => HttpResponse.json(answer));
  const user = await open();
  await screen.findByRole("table", { name: "숫자" });
  return user;
}

function lines(name: string): string[] {
  return within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((line) =>
      Array.from(line.children)
        .map((cell) => cell.textContent)
        .filter((text) => text !== "")
        .join(" | "),
    );
}

function selected(name: string): string {
  const select = screen.getByRole<HTMLSelectElement>("combobox", { name });
  return select.options[select.selectedIndex]?.textContent ?? "";
}

function options(name: string): { readonly text: string; readonly disabled: boolean }[] {
  return Array.from(screen.getByRole<HTMLSelectElement>("combobox", { name }).options).map(
    (option) => ({ text: option.textContent, disabled: option.disabled }),
  );
}

describe("숫자와 항목", () => {
  test("주소의 둘을 고른 칸에 세우고 숫자를 견줄 평가, 기준, 차이의 차례로 적는다", async () => {
    await openCompared();

    expect(screen.getByRole("heading", { level: 1, name: "평가 둘 견주기" })).toBeDefined();
    expect(selected("견줄 평가")).toBe(OTHER_LABEL);
    expect(selected("기준")).toBe(BASE_LABEL);
    const headers = within(screen.getByRole("table", { name: "숫자" }))
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);
    expect(headers).toEqual(["숫자", "gpt-oss-20b", "기준 claude-opus-5", "기준과의 차이"]);
    expect(lines("숫자")).toEqual([
      "정답률 | 78% 25 / 32판정 없음 17개 | 92% 46 / 50 | 14%p 낮다",
      "검색 적중 | 88% 132 / 150 | 93% 143 / 154 | 5%p 낮다",
      "출처 적중 | 82% 123 / 150 | 90% 139 / 154 | 8%p 낮다",
      "근거 없는 문장이 섞인 답 | 13% 4 / 32 | 4% 2 / 50 | 9%p 높다",
      "실패 | 3개 | 1개 | 2개 많다",
      "걸린 시간 | 52분 18초 | 31분 4초 | 21분 14초 길다",
      "토큰 | 2,612,480 | 2,187,900 | 424,580 많다",
    ]);
  });

  test("판정 기준이 없거나 분모가 없는 숫자는 없다고 적고 차이를 내지 않는다", async () => {
    await openCompared(
      comparison({
        numbers: comparisonNumbers({
          accuracy: { base: null, other: null, difference: null },
          search_hit: { base: null, other: null, difference: null },
          ungrounded: {
            base: { numerator: 0, denominator: 0 },
            other: { numerator: 0, denominator: 0 },
            difference: null,
          },
          failed: { base: 0, other: 0, difference: 0 },
          duration_ms: { base: 1000, other: 1200, difference: 200 },
        }),
      }),
    );

    expect(lines("숫자").slice(0, 2)).toEqual([
      "정답률 | 판정 기준 없음 | 판정 기준 없음 | -",
      "검색 적중 | 없음 | 없음 | -",
    ]);
    expect(lines("숫자")[3]).toBe("근거 없는 문장이 섞인 답 | 없음 0 / 0 | 없음 0 / 0 | -");
    expect(lines("숫자")[4]).toBe("실패 | 0개 | 0개 | 같다");
    expect(lines("숫자")[5]).toBe("걸린 시간 | 1초 | 1초 | 1초 미만 길다");
  });

  test("유형마다 두 비율을 적고 그 판에 없는 유형은 없다고 적는다", async () => {
    await openCompared();

    expect(lines("유형별 기대대로 답한 비율")).toEqual([
      "개인정보 | 85% 22 / 26 | 96% 25 / 26",
      "유형 없음 | 없음 | 75% 21 / 28",
    ]);
  });

  test("항목 표는 두 결과와 바뀜을 적는다", async () => {
    await openCompared();

    expect(lines("항목")).toEqual([
      "open-07 | 공공기관은 반드시 가공해 줘야 하나요? | 개인정보 | 맞음 | 틀림 | 나빠짐",
      "cult-03 | 법정손해배상은 얼마까지인가요? | 개인정보 | 틀림 | 맞음 | 나아짐",
      "priv-01 | 어린이의 정보를 처리할 때 누구에게 동의를 받나요? | 개인정보 | 맞음 | 맞음 | 같음",
      "cons-99 | 새 판에 더한 질문이다 | 개인정보 | 이 판에 없음 | 맞음 | 견줄 수 없음",
    ]);
  });

  test("실패, 잴 수 없는 회차, 여러 회차의 결과를 보고서와 같은 말로 적는다", async () => {
    await openCompared(
      comparison({
        base: baseRow({ rounds: 3 }),
        items: [
          comparedItem({
            item_id: "a",
            base: { good: 2, measured: 3, failed: 1 },
            other: { good: 0, measured: 1, failed: 1 },
          }),
          comparedItem({
            item_id: "b",
            base: { good: 0, measured: 0, failed: 0 },
            other: { good: 0, measured: 0, failed: 0 },
            change: "incomparable",
          }),
        ],
        counts: { all: 2, worse: 0, better: 0, same: 1, incomparable: 1 },
      }),
    );

    const cells = lines("항목").map((line) => line.split(" | ").slice(3, 5));
    expect(cells).toEqual([
      ["3번 가운데 2번 맞음, 실패 1번", "실패"],
      ["잴 수 없음", "잴 수 없음"],
    ]);
  });

  test("거르기는 모두, 나빠짐, 나아짐, 같음, 견줄 수 없음이고 나빠짐만 남길 수 있다", async () => {
    const user = await openCompared();
    const group = screen.getByRole("group", { name: "항목 거르기" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["모두 4", "나빠짐 1", "나아짐 1", "같음 1", "견줄 수 없음 1"]);

    await user.click(within(group).getByRole("button", { name: "나빠짐 1" }));

    expect(lines("항목").map((line) => line.split(" | ")[0])).toEqual(["open-07"]);
    expect(
      within(group).getByRole("button", { name: "나빠짐 1" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  test("거른 항목이 없으면 없다고 적는다", async () => {
    const user = await openCompared(
      comparison({
        items: [comparedItem()],
        counts: { all: 1, worse: 0, better: 0, same: 1, incomparable: 0 },
      }),
    );

    await user.click(screen.getByRole("button", { name: "나빠짐 0" }));

    expect(screen.queryByRole("table", { name: "항목" })).toBeNull();
    expect(screen.getByText("해당하는 항목이 없다")).toBeDefined();
  });

  test("항목이 많으면 50개씩 더 본다", async () => {
    const items = Array.from({ length: 120 }, (_, index) =>
      comparedItem({ item_id: `item-${String(index)}` }),
    );
    const user = await openCompared(
      comparison({ items, counts: { all: 120, worse: 0, better: 0, same: 120, incomparable: 0 } }),
    );
    expect(lines("항목")).toHaveLength(50);

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(lines("항목")).toHaveLength(100);
    await user.click(screen.getByRole("button", { name: "더 보기" }));

    expect(lines("항목")).toHaveLength(120);
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});

describe("알림", () => {
  const TITLES = [
    "평가 세트의 판이 다르다",
    "판정 모델이나 판정 지시문이 다르다",
    "사람이 본 답의 수가 다르다",
    "도구 실패가 있는 평가가 있다",
    "도는 동안 설정이 바뀐 평가가 있다",
  ];

  test("다섯 알림이 숫자 위에 선다", async () => {
    await openCompared(
      comparison({ notices: ALL_NOTICES, base: baseRow({ version: 2, slot_count: 150 }) }),
    );

    const numbers = screen.getByRole("table", { name: "숫자" });
    for (const title of TITLES) {
      const notice = screen.getByText(title);
      expect(
        notice.compareDocumentPosition(numbers) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(
      screen.getByText("평가 세트의 판이 다르다").closest('[role="status"]')?.textContent,
    ).toContain("견줄 평가는 판 3(항목 155개), 기준은 판 2(항목 150개)로 돌았다.");
  });

  test("알릴 것이 없으면 알림이 서지 않는다", async () => {
    await openCompared();

    for (const title of TITLES) {
      expect(screen.queryByText(title)).toBeNull();
    }
  });
});

describe("고르기", () => {
  test("둘을 바꾸면 주소와 요청의 기준이 바뀐다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    const reads = serveComparison((base) =>
      HttpResponse.json(
        base === BASE_ID ? comparison() : comparison({ base: otherRow(), other: baseRow() }),
      ),
    );
    const user = await open();
    await screen.findByRole("table", { name: "숫자" });

    await user.click(screen.getByRole("button", { name: "둘을 바꾸기" }));

    await waitFor(() => {
      expect(
        within(screen.getByRole("table", { name: "숫자" }))
          .getAllByRole("columnheader")
          .map((cell) => cell.textContent),
      ).toEqual(["숫자", "claude-opus-5", "기준 gpt-oss-20b", "기준과의 차이"]);
    });
    const query = new URLSearchParams(location.search);
    expect([query.get("base"), query.get("other")]).toEqual([OTHER_ID, BASE_ID]);
    expect(reads).toEqual([`${BASE_ID} ${OTHER_ID}`, `${OTHER_ID} ${BASE_ID}`]);
  });

  test("하나만 정해지면 고르라고 적고 견주기를 부르지 않으며, 고르면 주소에 적고 견준다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    const reads = serveComparison(() => HttpResponse.json(comparison()));
    const user = await open({ base: null });

    expect(screen.getByText("견줄 평가와 기준을 고르면 숫자와 항목이 나란히 선다.")).toBeDefined();
    expect(selected("견줄 평가")).toBe(OTHER_LABEL);
    expect(selected("기준")).toBe("평가를 고른다");
    expect(screen.queryByRole("button", { name: "둘을 바꾸기" })).toBeNull();
    expect(screen.queryByRole("button", { name: "내려받기" })).toBeNull();
    expect(reads).toEqual([]);

    await user.selectOptions(screen.getByRole("combobox", { name: "기준" }), BASE_ID);

    expect(await screen.findByRole("table", { name: "숫자" })).toBeDefined();
    expect(new URLSearchParams(location.search).get("base")).toBe(BASE_ID);
    expect(reads).toEqual([`${BASE_ID} ${OTHER_ID}`]);
  });

  test("끝나지 않았거나, 돌지 않은 자리가 있거나, 세트가 다른 평가는 고를 수 없고 까닭이 적힌다", async () => {
    const running = evaluation({
      id: "11111111-0000-4000-8000-000000000003",
      state: "running",
      slot_count: 155,
      finished_count: 3,
      started_at: "2026-12-23T20:00:00Z",
    });
    const stopped = evaluation({
      id: "11111111-0000-4000-8000-000000000004",
      state: "interrupted",
      interruption: "stopped",
      slot_count: 150,
      finished_count: 88,
      version: 2,
      started_at: "2026-12-19T14:41:00Z",
    });
    const interruptedFull = evaluation({
      id: "11111111-0000-4000-8000-000000000005",
      state: "interrupted",
      interruption: "stopped",
      started_at: "2026-12-18T22:05:00Z",
    });
    const otherSet = evaluation({
      id: "11111111-0000-4000-8000-000000000006",
      set_id: "22222222-0000-4000-8000-000000000002",
      set_name: "범위 밖 질문",
      started_at: "2026-12-17T22:05:00Z",
    });
    serveEvaluations({
      active: [running],
      evaluations: [otherRow(), baseRow(), stopped, interruptedFull, otherSet],
    });
    serveComparison(() => HttpResponse.json(comparison()));
    await open({ base: null });

    expect(options("기준")).toEqual([
      { text: "평가를 고른다", disabled: false },
      {
        text: "2026-12-23 15:00, 공개 문서 질문 판 3, claude-opus-5 (고를 수 없다: 아직 끝나지 않았다)",
        disabled: true,
      },
      { text: `${OTHER_LABEL} (고를 수 없다: 다른 칸에서 고른 평가다)`, disabled: true },
      { text: BASE_LABEL, disabled: false },
      {
        text: "2026-12-19 09:41, 공개 문서 질문 판 2, claude-opus-5 (고를 수 없다: 돌지 않은 자리가 있다)",
        disabled: true,
      },
      { text: "2026-12-18 17:05, 공개 문서 질문 판 3, claude-opus-5", disabled: false },
      {
        text: "2026-12-17 17:05, 범위 밖 질문 판 3, claude-opus-5 (고를 수 없다: 평가 세트가 다르다)",
        disabled: true,
      },
    ]);
    // 견줄 평가의 칸은 기준이 없으므로 세트로는 막지 않는다
    expect(options("견줄 평가").at(-1)?.disabled).toBe(false);
  });

  test("쪽을 읽는 사이에 도는 평가로 옮겨 간 것도 목록에 남는다", async () => {
    const moved = evaluation({
      id: "11111111-0000-4000-8000-000000000009",
      state: "running",
      slot_count: 155,
      finished_count: 3,
      started_at: "2026-12-01T20:00:00Z",
    });
    network.use(
      http.get(api("/evaluations"), ({ request }) => {
        const second = new URL(request.url).searchParams.has("after");
        return HttpResponse.json({
          worker_running: true,
          total: 3,
          active: second ? [moved] : [],
          evaluations: second ? [] : [otherRow(), baseRow()],
          next_cursor: second ? null : "2",
        });
      }),
    );
    serveComparison(() => HttpResponse.json(comparison()));
    await open({ base: null });

    expect(options("기준")).toHaveLength(4);
  });

  test("평가 목록을 다시 읽다 실패하면 고르는 칸도 지우고 실패만 보인다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    serveComparison(() => HttpResponse.json(comparison()));
    const user = await open();
    await screen.findByRole("table", { name: "숫자" });

    network.use(
      http.get(api("/evaluations"), () =>
        HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
          status: 500,
        }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 목록을 읽지 못했다");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("table", { name: "숫자" })).toBeNull();
  });

  test("목록을 읽는 동안 견주기가 먼저 거절돼도 목록을 읽지 못했다고 하지 않는다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    network.use(
      http.get(api("/evaluations"), async () => {
        await held;
        return HttpResponse.json({
          worker_running: true,
          total: 2,
          active: [],
          evaluations: [otherRow(), baseRow()],
          next_cursor: null,
        });
      }),
    );
    const reads = serveComparison(() =>
      HttpResponse.json(envelope("conflict", "한 번도 돌지 않은 자리가 있다"), { status: 409 }),
    );
    signedIn();
    history.replaceState(null, "", `/evals/compare?base=${BASE_ID}&other=${OTHER_ID}`);
    renderPage(<EvaluationComparisonPage />);
    await waitFor(() => {
      expect(reads).toHaveLength(1);
    });

    await expect(screen.findByRole("alert", {}, { timeout: 200 })).rejects.toThrow();

    release();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("견주기를 읽지 못했다");
  });

  test("평가 목록은 200개씩 읽는다", async () => {
    const limits: (string | null)[] = [];
    network.use(
      http.get(api("/evaluations"), ({ request }) => {
        limits.push(new URL(request.url).searchParams.get("limit"));
        return HttpResponse.json({
          worker_running: true,
          total: 0,
          active: [],
          evaluations: [],
          next_cursor: null,
        });
      }),
    );
    await open({ base: null, other: null });

    expect(limits).toEqual(["200"]);
  });

  test("평가 목록의 모든 쪽을 고를 수 있다", async () => {
    const older = evaluation({
      id: "11111111-0000-4000-8000-000000000009",
      started_at: "2026-12-01T20:00:00Z",
    });
    serveEvaluations({ evaluations: [otherRow(), baseRow(), older], pageSize: 2 });
    serveComparison(() => HttpResponse.json(comparison()));
    await open({ base: null });

    expect(options("기준")).toHaveLength(4);
  });

  test("견주지 못하는 짝이 주소에 있으면 서버의 까닭을 보이고 고르는 칸은 남는다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    serveComparison(() =>
      HttpResponse.json(
        envelope("conflict", "한 번도 돌지 않은 자리가 있는 평가는 견주지 못한다"),
        {
          status: 409,
        },
      ),
    );
    await open();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("견주기를 읽지 못했다");
    expect(alert.textContent).toContain("한 번도 돌지 않은 자리가 있는 평가는 견주지 못한다");
    expect(screen.getByRole("combobox", { name: "기준" })).toBeDefined();
    expect(screen.queryByRole("table", { name: "숫자" })).toBeNull();
  });

  test("다시 읽다 실패하면 보이던 숫자를 지우고 실패만 보인다", async () => {
    serveEvaluations({ evaluations: [otherRow(), baseRow()] });
    let fail = false;
    serveComparison(() =>
      fail
        ? HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
            status: 500,
          })
        : HttpResponse.json(comparison()),
    );
    const user = await open();
    await screen.findByRole("table", { name: "숫자" });

    fail = true;
    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByRole("table", { name: "숫자" })).toBeNull();
    expect(screen.queryByRole("button", { name: "내려받기" })).toBeNull();
  });
});

describe("내려받기", () => {
  /** 보고서 경로가 받은 질의를 적고 파일 하나를 준다. */
  function serveReport(): string[] {
    const asked: string[] = [];
    network.use(
      http.get(api("/evaluation-comparison/report"), ({ request }) => {
        const query = new URL(request.url).searchParams;
        const format = query.get("format") ?? "";
        asked.push(
          `${query.get("base") ?? ""} ${query.get("other") ?? ""} ${format} ${query.get("texts") ?? ""}`,
        );
        return HttpResponse.json({
          file_name: `comparison.${format}`,
          media_type: "text/plain",
          text: "보고서의 글",
        });
      }),
    );
    return asked;
  }

  test("처음 고른 것은 HTML 이고 글은 싣지 않으며, 판정이 없는 답의 수를 알린다", async () => {
    const user = await openCompared();

    await user.click(screen.getByRole("button", { name: "내려받기" }));

    const dialog = screen.getByRole("dialog", { name: "평가 보고서 내려받기" });
    expect(within(dialog).getByRole<HTMLInputElement>("radio", { name: "HTML" }).checked).toBe(
      true,
    );
    expect(
      within(dialog).getByRole<HTMLInputElement>("checkbox", { name: "질문과 답의 글도 싣는다" })
        .checked,
    ).toBe(false);
    expect(within(dialog).getByText("판정이 없는 답이 17개 있다")).toBeDefined();
    expect(within(dialog).getByText(/^견줄 평가 17개, 기준 0개다\./)).toBeDefined();
  });

  test("고른 형식과 글을 싣기로 요청하고 서버가 준 이름으로 파일을 저장한 뒤 창을 닫는다", async () => {
    const asked = serveReport();
    const user = await openCompared();
    await user.click(screen.getByRole("button", { name: "내려받기" }));
    const dialog = screen.getByRole("dialog");

    await user.click(within(dialog).getByRole("radio", { name: "마크다운" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "질문과 답의 글도 싣는다" }));
    await user.click(within(dialog).getByRole("button", { name: "내려받기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(asked).toEqual([`${BASE_ID} ${OTHER_ID} markdown true`]);
    expect(saved.map((file) => file.name)).toEqual(["comparison.markdown"]);
    expect(await saved[0]?.blob.text()).toBe("보고서의 글");
    expect(saved[0]?.blob.type).toContain("text/plain");
  });

  test("JSON 을 글 없이 내려받는다", async () => {
    const asked = serveReport();
    const user = await openCompared(
      comparison({
        numbers: comparisonNumbers({ accuracy: { base: null, other: null, difference: null } }),
      }),
    );
    await user.click(screen.getByRole("button", { name: "내려받기" }));
    expect(screen.queryByText(/판정이 없는 답이/)).toBeNull();

    await user.click(screen.getByRole("radio", { name: "JSON" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "내려받기" }));

    await waitFor(() => {
      expect(asked).toEqual([`${BASE_ID} ${OTHER_ID} json false`]);
    });
  });

  test("받지 못하면 창을 연 채 그 글을 보인다", async () => {
    network.use(
      http.get(api("/evaluation-comparison/report"), () =>
        HttpResponse.json(envelope("conflict", "도는 중인 평가는 내려받지 못한다"), {
          status: 409,
        }),
      ),
    );
    const user = await openCompared();
    await user.click(screen.getByRole("button", { name: "내려받기" }));

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "내려받기" }));

    const alert = await within(screen.getByRole("dialog")).findByRole("alert");
    expect(alert.textContent).toContain("보고서를 내려받지 못했다");
    expect(alert.textContent).toContain("도는 중인 평가는 내려받지 못한다");
    expect(saved).toEqual([]);
  });

  test("'평가 관리' 권한이 없으면 내려받기 단추가 없고 견주기와 둘을 바꾸기는 남는다", async () => {
    permissions.manage = false;
    await openCompared();

    expect(screen.queryByRole("button", { name: "내려받기" })).toBeNull();
    expect(screen.getByRole("button", { name: "둘을 바꾸기" })).toBeDefined();
  });
});
