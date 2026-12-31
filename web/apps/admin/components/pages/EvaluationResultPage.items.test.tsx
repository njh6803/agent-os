// 결과 화면의 항목 탭과 실행 패널(answer-eval 티켓 21). 거르기마다의 줄, 세트에 든 검사의 열, 반복 3회, 도는 평가의 거르기
// 셋, 시도 고르기, 기록이 없는 실행이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다. 거르는 일은 서버의 것이라
// 가짜 서버가 `show` 마다 든 항목을 정한다.
//
// 표와 좁은 폭의 목록을 함께 그리고 CSS 로 하나를 숨기는데 jsdom 은 CSS 를 싣지 않아 둘이 다 있다. 그래서 줄은 표 안에서
// 찾는다.

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, test } from "vitest";
import type { EvaluationDetail, EvaluationItemRow } from "../../api/evaluations";
import {
  attemptOf,
  evaluationDetail,
  evaluationRun,
  failedRound,
  itemRow,
  remainingRound,
  roundOf,
  serveEvaluation,
  serveItems,
  unfinishedNumbers,
  type ItemsServer,
} from "../../testing/evaluations";
import { serveEvaluationSet, setItem, setVersion } from "../../testing/evaluationSets";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { EvaluationResultPage } from "./EvaluationResultPage";

const ID = "11111111-0000-4000-8000-000000000001";
const TITLE = "공개 문서 질문 판 3";
const EVIDENCE = [{ document: "개인정보_보호법.hwpx", passage: "동의를 받아야 한다" }];

beforeEach(() => {
  window.history.replaceState(null, "", "/evals/x?tab=items");
});

/** 문서 근거 검사만 든 항목의 세트. */
function evidenceSet(ids: readonly string[]) {
  return ids.map((id) => setItem({ id, evidence: EVIDENCE, criterion: null }));
}

interface Screen {
  readonly rows: EvaluationItemRow[];
  readonly shown?: Parameters<typeof serveItems>[1];
  readonly items?: ReturnType<typeof evidenceSet>;
  readonly detail?: Partial<EvaluationDetail>;
  readonly runs?: ItemsServer["runs"];
}

async function open({ rows, shown, items, runs = {}, detail = {} }: Screen): Promise<{
  readonly user: UserEvent;
  readonly server: ItemsServer;
}> {
  serveEvaluation(evaluationDetail({ slot_count: rows.length, criterion_count: 0, ...detail }));
  serveEvaluationSet(setVersion({ items: items ?? evidenceSet(rows.map((row) => row.item_id)) }));
  const server = serveItems(rows, shown);
  server.runs = runs;
  signedIn();
  renderPage(<EvaluationResultPage id={ID} />);
  await screen.findByRole("heading", { level: 1, name: TITLE });
  return { user: userEvent.setup(), server };
}

/** 항목 표의 머리와 줄의 글. 빈 칸은 뺀다. */
async function table(name = "항목"): Promise<{ head: string[]; lines: string[] }> {
  const found = await screen.findByRole("table", { name });
  const [head, ...lines] = within(found)
    .getAllByRole("row")
    .map((line) => Array.from(line.children).map((cell) => cell.textContent));
  return { head: head ?? [], lines: lines.map((cells) => cells.join(" | ")) };
}

/** 거르기 단추의 이름들. */
function filters(): string[] {
  return within(screen.getByRole("group", { name: "항목 거르기" }))
    .getAllByRole("button")
    .map((button) => button.textContent);
}

/** 표의 질문을 누른다. 좁은 폭의 목록에도 같은 단추가 있어 표 안에서 찾는다. */
async function openRow(user: UserEvent, request: string, name = "항목"): Promise<void> {
  const found = await screen.findByRole("table", { name });
  await user.click(within(found).getByRole("button", { name: request }));
}

function panel(): HTMLElement {
  return screen.getByRole("complementary", { name: "실행 패널" });
}

describe("항목 탭", () => {
  test("탭의 수가 항목의 수이고, 표에는 세트에 든 검사의 열만 선다", async () => {
    await open({ rows: [itemRow("priv-01"), itemRow("priv-02")] });

    expect(screen.getByRole("tab", { name: "항목 2" }).getAttribute("aria-selected")).toBe("true");
    const { head, lines } = await table();
    expect(head).toEqual(["항목", "질문", "유형", "검색", "출처", "걸린 시간"]);
    expect(lines).toEqual([
      "priv-01 | priv-01의 질문 | 개인정보 | 첫 검색 적중 | 적중 | 14초",
      "priv-02 | priv-02의 질문 | 개인정보 | 첫 검색 적중 | 적중 | 14초",
    ]);
  });

  test("도구 호출 검사와 판정 기준만 든 세트에는 검색과 출처의 열이 없다", async () => {
    await open({
      rows: [
        itemRow("tool-01", {
          evidence_count: 0,
          rounds: [
            roundOf({
              evidence: null,
              source: null,
              tools: { passed: false, missing: ["get-sum"], forbidden_called: [], failed: [] },
              verdict: { correct: true, ungrounded: null, reason: "" },
            }),
          ],
        }),
      ],
      items: [
        setItem({
          id: "tool-01",
          evidence: [],
          criterion: "합을 말한다",
          tools: { required: ["get-sum"], forbidden: [] },
        }),
      ],
      detail: { criterion_count: 1 },
    });

    const { head, lines } = await table();
    expect(head).toEqual(["항목", "질문", "유형", "도구", "판정", "걸린 시간"]);
    expect(lines).toEqual([
      "tool-01 | tool-01의 질문 | 개인정보 | 틀림 | 맞음claude-opus-5 | 14초",
    ]);
  });

  test("실패한 줄은 시도에 적힌 실패의 글을 그대로 보이고, 시도가 여럿이면 결과 옆에 수를 적는다", async () => {
    await open({
      rows: [
        itemRow("cult-08", {
          attempts: [
            attemptOf({ failure_cause: "timeout", failure_text: "처음의 글", run_id: "r1" }),
            attemptOf({
              attempt: 2,
              failure_cause: "model_call",
              failure_text: "모델이 60초 안에 답하지 않았다.",
              run_id: "r2",
            }),
          ],
          rounds: [failedRound({ attempt: 2 })],
        }),
      ],
    });

    const { lines } = await table();
    expect(lines).toEqual([
      "cult-08 | cult-08의 질문모델이 60초 안에 답하지 않았다. | 개인정보 | 실패 시도 2번 | 세지 않음 | 1분 0초",
    ]);
  });

  test("거르기마다 항목의 수가 보이고, 누르면 서버가 거른 줄만 보인다", async () => {
    const { user, server } = await open({
      rows: [itemRow("priv-01"), itemRow("priv-02"), itemRow("priv-03")],
      shown: { unexpected: ["priv-02", "priv-03"], failed: ["priv-03"], incorrect: ["priv-02"] },
      items: ["priv-01", "priv-02", "priv-03"].map((id) =>
        setItem({ id, evidence: EVIDENCE, criterion: "기준" }),
      ),
      detail: { criterion_count: 3 },
    });
    await table();

    expect(filters()).toEqual(["모두 3", "기대와 다름 2", "실패 1", "틀림 1"]);
    await user.click(screen.getByRole("button", { name: "기대와 다름 2" }));

    await waitFor(async () => {
      expect((await table()).lines.map((line) => line.split(" | ")[0])).toEqual([
        "priv-02",
        "priv-03",
      ]);
    });
    expect(server.reads).toContain("unexpected");
    expect(window.location.search).toContain("show=unexpected");
  });

  test("판정 기준이 없는 세트에는 틀림 거르기가 없고, 해당하는 항목이 없으면 그렇게 적는다", async () => {
    const { user } = await open({ rows: [itemRow("priv-01")] });
    await table();

    expect(filters()).toEqual(["모두 1", "기대와 다름 0", "실패 0"]);
    await user.click(screen.getByRole("button", { name: "실패 0" }));

    await screen.findByText("해당하는 항목이 없다.");
  });

  test("50줄을 넘으면 '더 보기'가 다음 50줄을 더한다", async () => {
    const rows = Array.from({ length: 51 }, (_, index) => itemRow(`q-${String(index)}`));
    const { user } = await open({ rows });

    expect((await table()).lines).toHaveLength(50);
    await user.click(screen.getByRole("button", { name: "더 보기" }));

    expect((await table()).lines).toHaveLength(51);
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });

  test("다시 돌리면 그 뒤에 항목도 다시 읽는다", async () => {
    const { user, server } = await open({
      rows: [itemRow("priv-01")],
      detail: { retry_runs: 1 },
    });
    await table();
    const before = server.reads.length;

    await user.click(screen.getByRole("button", { name: "실패한 항목 다시 돌리기" }));

    await waitFor(() => {
      expect(server.reads.length).toBeGreaterThan(before);
    });
  });

  test("다시 읽다 실패하면 보인 줄을 지우고 실패만 보인다", async () => {
    const { user, server } = await open({ rows: [itemRow("priv-01")] });
    await table();
    server.fail = true;

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await screen.findByText("항목을 읽지 못했다");
    expect(screen.queryByRole("table", { name: "항목" })).toBeNull();
  });
});

describe("읽기와 주소", () => {
  test("평가 세트를 읽지 못했으면 '새로 고침'이 세트도 다시 읽는다", async () => {
    const { user } = await open({ rows: [itemRow("priv-01")] });
    await table();
    // 다른 판을 가리키게 해 세트를 처음부터 읽게 하는 대신, 세트 읽기를 실패로 덮고 화면을 다시 연다
    cleanup();
    network.use(
      http.get(api("/evaluation-sets/:id"), () =>
        HttpResponse.json(envelope("internal_error", "터졌다"), { status: 500 }),
      ),
    );
    renderPage(<EvaluationResultPage id={ID} />);
    await screen.findByText("항목을 읽지 못했다");
    serveEvaluationSet(setVersion({ items: evidenceSet(["priv-01"]) }));

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await table();
  });

  test("다른 탭으로 옮기면 연 패널이 닫히고 주소에서 빠진다", async () => {
    const { user } = await open({
      rows: [itemRow("priv-01")],
      runs: { "run-priv-01": evaluationRun() },
    });
    await openRow(user, "priv-01의 질문");
    await within(panel()).findByRole("heading", { level: 3, name: "검사" });

    await user.click(screen.getByRole("tab", { name: "요약" }));
    await user.click(screen.getByRole("tab", { name: "항목 1" }));

    expect(screen.queryByRole("complementary", { name: "실행 패널" })).toBeNull();
    expect(window.location.search).not.toContain("item=");
  });

  test("패널을 연 채 다른 줄을 눌렀다 닫으면 처음 누른 줄로 포커스가 돌아온다", async () => {
    const { user } = await open({
      rows: [itemRow("priv-01"), itemRow("priv-02")],
      runs: {
        "run-priv-01": evaluationRun(),
        "run-priv-02": evaluationRun({ run_id: "run-priv-02", item_id: "priv-02" }),
      },
    });
    await openRow(user, "priv-01의 질문");
    await openRow(user, "priv-02의 질문");
    await within(panel()).findByText("run-priv-02");

    await user.keyboard("{Escape}");

    expect(document.activeElement?.textContent).toBe("priv-01의 질문");
  });
});

describe("반복 3회", () => {
  const three = [roundOf({ round: 1 }), roundOf({ round: 2 }), roundOf({ round: 3 })];

  test("회차를 합쳐 적고, 회차마다 다름 거르기와 한결같음 열이 있다", async () => {
    await open({
      rows: [
        itemRow("priv-01", { rounds: three }),
        itemRow("priv-09", {
          rounds: [
            roundOf({ round: 1, verdict: { correct: true, ungrounded: null, reason: "" } }),
            roundOf({ round: 2, verdict: { correct: true, ungrounded: null, reason: "" } }),
            roundOf({
              round: 3,
              source: "other",
              verdict: { correct: false, ungrounded: null, reason: "" },
            }),
          ],
        }),
        itemRow("cult-08", {
          attempts: [attemptOf({ round: 2, failure_cause: "timeout", failure_text: "시간 초과" })],
          rounds: [roundOf({ round: 1 }), failedRound({ round: 2 }), roundOf({ round: 3 })],
        }),
      ],
      items: ["priv-01", "priv-09", "cult-08"].map((id) =>
        setItem({ id, evidence: EVIDENCE, criterion: "기준" }),
      ),
      shown: { varied: ["priv-09"] },
      detail: { rounds: 3, slot_count: 9, criterion_count: 3 },
    });

    const { head, lines } = await table();
    expect(filters()).toEqual(["모두 3", "기대와 다름 0", "회차마다 다름 1", "실패 0", "틀림 0"]);
    expect(screen.getByRole("tab", { name: "항목 3" })).toBeDefined();
    expect(head).toEqual(["항목", "질문", "검색", "출처", "판정", "한결같음"]);
    expect(lines).toEqual([
      "priv-01 | priv-01의 질문 | 3번 모두 적중 | 3번 모두 적중 | 판정 없음 | 같음",
      "priv-09 | priv-09의 질문 | 3번 모두 적중 | 2번 적중 | 3번 가운데 2번 맞음claude-opus-5 | 다름",
      "cult-08 | cult-08의 질문2회차: 시간 초과 | 1번 실패 | 2번 적중 | 판정 없음 | 세지 않음",
    ]);
  });
});

describe("검사가 섞인 세트와 판정한 쪽", () => {
  const items = [
    setItem({ id: "doc", evidence: EVIDENCE, criterion: "기준" }),
    setItem({
      id: "tool",
      evidence: [],
      criterion: null,
      tools: { required: ["get-sum"], forbidden: [] },
    }),
  ];
  const toolRound = (round: number) =>
    roundOf({
      round,
      evidence: null,
      source: null,
      tools: { passed: true, missing: [], forbidden_called: [], failed: [] },
    });

  test("반복한 평가에서도 항목에 없는 검사는 검사 없음이라 적고 판정 칸에 판정한 쪽을 붙인다", async () => {
    await open({
      rows: [
        itemRow("doc", {
          rounds: [
            roundOf({ round: 1, verdict: { correct: true, ungrounded: null, reason: "" } }),
            roundOf({
              round: 2,
              human_verdict: {
                account: "lee.ops",
                correct: true,
                ungrounded: null,
                reason: "",
                decided_at: "2026-12-22T08:00:00Z",
              },
            }),
          ],
        }),
        itemRow("tool", { rounds: [toolRound(1), toolRound(2)] }),
      ],
      items,
      detail: { rounds: 2, slot_count: 4, criterion_count: 1, judge_model: "claude-opus-5-5" },
    });

    expect((await table()).lines).toEqual([
      "doc | doc의 질문 | 2번 모두 적중 | 2번 모두 적중 | 검사 없음 | 2번 가운데 2번 맞음claude-opus-5-5, lee.ops | 같음",
      "tool | tool의 질문 | 검사 없음 | 검사 없음 | 2번 모두 맞음 | 기준 없음 | 같음",
    ]);
  });

  test("틀림과 회차마다 다름을 누르면 서버가 그 거르기로 준 줄이 보인다", async () => {
    const { user } = await open({
      rows: [itemRow("doc"), itemRow("tool")],
      shown: { incorrect: ["doc"], varied: ["tool"] },
      items,
      detail: { rounds: 2, slot_count: 4, criterion_count: 1 },
    });
    await table();

    for (const [name, id] of [
      ["틀림 1", "doc"],
      ["회차마다 다름 1", "tool"],
    ] as const) {
      await user.click(screen.getByRole("button", { name }));
      await waitFor(async () => {
        expect((await table()).lines.map((line) => line.split(" | ")[0])).toEqual([id]);
      });
    }
    expect(screen.getByText("항목을 누르면 회차마다의 실행을 골라 볼 수 있다.")).toBeDefined();
  });
});

describe("반복 평가의 도구 실패와 실패", () => {
  test("일부 회차만 검색 도구가 실패하면 그 회차를 질문 아래에 적는다", async () => {
    await open({
      rows: [
        itemRow("priv-01", {
          rounds: [
            roundOf({ round: 1 }),
            roundOf({ round: 2, tool_failure: true, evidence: null, source: null }),
            roundOf({ round: 3 }),
          ],
        }),
      ],
      detail: { rounds: 3, slot_count: 3 },
    });

    expect((await table()).lines).toEqual([
      "priv-01 | priv-01의 질문2회차: 검색 도구가 실패했다 | 2번 적중 | 2번 적중 | 세지 않음",
    ]);
  });

  test("판정만 있는 세트에서는 실패한 회차가 있어도 판정 칸이 판정을 적는다", async () => {
    await open({
      rows: [
        itemRow("doc", {
          attempts: [attemptOf({ failure_cause: "timeout", failure_text: "시간 초과" })],
          rounds: [
            failedRound({ round: 1 }),
            roundOf({
              round: 2,
              evidence: null,
              source: null,
              verdict: { correct: false, ungrounded: null, reason: "" },
            }),
          ],
        }),
      ],
      items: [setItem({ id: "doc", evidence: [], criterion: "기준" })],
      detail: { rounds: 2, slot_count: 2, criterion_count: 1 },
    });

    expect((await table()).lines).toEqual([
      "doc | doc의 질문1회차: 시간 초과 | 1번 가운데 0번 맞음claude-opus-5 | 세지 않음",
    ]);
  });
});

describe("도는 평가", () => {
  const running: Partial<EvaluationDetail> = {
    state: "running",
    finished_count: 1,
    accuracy: null,
    criterion_count: 1,
    numbers: unfinishedNumbers(),
  };

  test("거르기는 끝난 것, 실패, 남은 것 셋이고 끝난 것부터 보이며, 판정을 고칠 때를 알린다", async () => {
    const { server } = await open({
      rows: [
        itemRow("priv-01", { rounds: [roundOf()] }),
        itemRow("priv-02", { attempts: [], rounds: [remainingRound()] }),
      ],
      shown: { finished: ["priv-01"], remaining: ["priv-02"] },
      items: ["priv-01", "priv-02"].map((id) =>
        setItem({ id, evidence: EVIDENCE, criterion: "기준" }),
      ),
      detail: running,
    });

    const { lines } = await table("끝난 항목");
    expect(filters()).toEqual(["끝난 것 1", "실패 0", "남은 것 1"]);
    expect(server.reads).toContain("finished");
    expect(lines.map((line) => line.split(" | ")[0])).toEqual(["priv-01"]);
    expect(screen.getByText("판정은 평가가 끝난 뒤에 고칠 수 있다.")).toBeDefined();
  });

  test("패널을 연 뒤 새로 시도가 생긴 항목을 누르면 다시 읽어 연다", async () => {
    const { user, server } = await open({
      rows: [itemRow("priv-01"), itemRow("priv-02", { attempts: [], rounds: [remainingRound()] })],
      shown: { finished: ["priv-01"], remaining: ["priv-02"] },
      runs: {
        "run-priv-01": evaluationRun(),
        "run-priv-02": evaluationRun({ run_id: "run-priv-02", item_id: "priv-02" }),
      },
      detail: running,
    });
    await openRow(user, "priv-01의 질문", "끝난 항목");
    await within(panel()).findByText("run-priv-01");
    server.rows = [itemRow("priv-01"), itemRow("priv-02", { rounds: [remainingRound()] })];

    await user.click(screen.getByRole("button", { name: "남은 것 1" }));
    await openRow(user, "priv-02의 질문");

    await within(panel()).findByText("run-priv-02");
  });

  test("남은 것의 줄은 남음이라 적고 눌러 열 실행이 없다", async () => {
    const { user } = await open({
      rows: [itemRow("priv-02", { attempts: [], rounds: [remainingRound()] })],
      shown: { remaining: ["priv-02"] },
      detail: running,
    });
    await screen.findByText("해당하는 항목이 없다.");

    await user.click(screen.getByRole("button", { name: "남은 것 1" }));

    const { lines } = await table();
    expect(lines).toEqual(["priv-02 | priv-02의 질문 | 개인정보 | 남음 | 남음 | "]);
    expect(screen.queryByRole("button", { name: "priv-02의 질문" })).toBeNull();
  });
});

describe("실행 패널", () => {
  const rows = [
    itemRow("open-21", {
      request: "며칠 안에 알려야 하나요?",
      attempts: [attemptOf({ run_id: "run-open-21" })],
      rounds: [
        roundOf({
          search_count: 3,
          evidence: { search: null, found: 0 },
          source: "other",
          verdict: { correct: false, ungrounded: null, reason: "기한이 없다." },
        }),
      ],
    }),
  ];
  const items = [
    setItem({
      id: "open-21",
      request: "며칠 안에 알려야 하나요?",
      evidence: [{ document: "전남광주_긴급구조전문교재.hwpx", passage: "30일 이내" }],
      criterion: "30일 이내",
      tools: { required: ["search", "get-sum"], forbidden: ["delete"] },
      phrases: { required: [], forbidden: ["등록된 문서에서"] },
    }),
  ];

  async function openPanel(run: Partial<Parameters<typeof evaluationRun>[0]> = {}) {
    const opened = await open({ rows, items, detail: { criterion_count: 1 } });
    opened.server.runs["run-open-21"] = evaluationRun({
      item_id: "open-21",
      run_id: "run-open-21",
      item: items[0],
      search_count: 3,
      evidence: { search: null, found: 0 },
      source: "other",
      tools: { passed: false, missing: ["get-sum"], forbidden_called: [], failed: ["search"] },
      phrases: { passed: false, missing: [], forbidden_found: ["등록된 문서에서"] },
      verdict: { correct: false, ungrounded: null, reason: "기한이 없다." },
      ...run,
    });
    await openRow(opened.user, "며칠 안에 알려야 하나요?");
    await within(panel()).findByRole("heading", { level: 3, name: "검사" });
    return opened;
  }

  /** "검사" 묶음의 이름과 값의 쌍. */
  function checks(): string[] {
    const list = within(panel()).getByRole("group", { name: "검사" });
    return Array.from(list.querySelectorAll("dt")).map(
      (term) => `${term.textContent}: ${term.nextElementSibling?.textContent ?? ""}`,
    );
  }

  test("검사마다 한 줄씩 적고 불렀지만 실패한 것은 따로 적으며, 판정한 모델의 이름이 붙는다", async () => {
    await openPanel();

    expect(checks()).toEqual([
      "검색 적중: 3회 검색했지만 못 찾음",
      "출처 적중: 다른 출처",
      "기대한 문서: 전남광주_긴급구조전문교재.hwpx",
      "꼭 불러야 하는 도구 search: 불렀지만 실패했다",
      "꼭 불러야 하는 도구 get-sum: 부르지 않았다",
      "부르면 안 되는 도구 delete: 부르지 않았다",
      "들어 있으면 안 되는 말 '등록된 문서에서': 들어 있다",
      "판정: 틀림claude-opus-5가 판정했다. 기한이 없다.",
    ]);
    expect(within(panel()).getByRole("heading", { level: 3, name: "이벤트 2" })).toBeDefined();
    expect(within(panel()).getByText("run_started")).toBeDefined();
  });

  test("부르면 안 되는 도구를 불렀다가 실패해도 어긴 것으로 보인다", async () => {
    await openPanel({
      tools: { passed: false, missing: [], forbidden_called: ["delete"], failed: ["delete"] },
    });

    const term = within(panel()).getByText("delete");
    const value = term.closest("dt")?.nextElementSibling;
    expect(value?.textContent).toBe("불렀지만 실패했다");
    expect(value?.querySelector(".text-danger")).not.toBeNull();
  });

  test("사람이 고친 판정은 고친 계정의 이름이 붙는다", async () => {
    await openPanel({
      human_verdict: {
        account: "lee.ops",
        correct: true,
        ungrounded: null,
        reason: "맞다.",
        decided_at: "2026-12-22T08:00:00Z",
      },
    });
    expect(checks().at(-1)).toBe("판정: 맞음lee.ops가 고쳤다. 맞다.");
  });

  test("판정 모델이 판정하지 못했으면 까닭이 보인다", async () => {
    await openPanel({ verdict: null, unjudged_reason: "판정 모델의 응답을 읽지 못했다" });

    expect(checks().at(-1)).toBe("판정: 판정 없음판정하지 못했다. 판정 모델의 응답을 읽지 못했다");
  });

  test("연 패널의 주소를 다시 열면 같은 항목이 열리고, 닫으면 주소에서 빠진다", async () => {
    const { user } = await openPanel();
    expect(window.location.search).toContain("item=open-21");

    await user.click(within(panel()).getByRole("button", { name: "닫기" }));

    expect(screen.queryByRole("complementary", { name: "실행 패널" })).toBeNull();
    expect(window.location.search).not.toContain("item=");
  });

  test("주소로 바로 열어도 같은 항목의 패널이 선다", async () => {
    window.history.replaceState(null, "", "/evals/x?tab=items&item=open-21");
    await open({ rows, items, runs: { "run-open-21": evaluationRun({ item: items[0] }) } });

    await within(await screen.findByRole("complementary", { name: "실행 패널" })).findByText(
      "며칠 안에 알려야 하나요?",
    );
  });

  test("실행 기록이 사라졌으면 그렇게 적는다", async () => {
    await openPanel({ events: null });

    expect(within(panel()).getByText("이 실행의 기록이 없다.")).toBeDefined();
    expect(within(panel()).queryByRole("heading", { level: 3, name: /이벤트/ })).toBeNull();
  });

  test("머리에서 시도를 고르고, 실행 기록이 없는 시도면 원인과 글만 보인다", async () => {
    const { user, server } = await open({
      rows: [
        itemRow("cons-16", {
          attempts: [
            attemptOf({
              run_id: null,
              failure_cause: "not_started",
              failure_text: "모델 플러그인이 꺼져 있다",
            }),
            attemptOf({ attempt: 2, run_id: "run-cons" }),
          ],
          rounds: [roundOf({ attempt: 2 })],
        }),
      ],
      items: evidenceSet(["cons-16"]),
    });
    server.runs["run-cons"] = evaluationRun({ run_id: "run-cons", attempt: 2 });
    await openRow(user, "cons-16의 질문");
    await within(panel()).findByRole("heading", { level: 3, name: "검사" });
    const choice = within(panel()).getByRole("combobox", { name: "시도" });
    expect(
      within(choice)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["시도 1 (실패)", "시도 2"]);

    await user.selectOptions(choice, "시도 1 (실패)");

    await within(panel()).findByText("모델 플러그인이 꺼져 있다");
    expect(within(panel()).getByText("시작하지 못함")).toBeDefined();
    expect(within(panel()).queryByRole("heading", { level: 3 })).toBeNull();
    expect(window.location.search).toContain("try=1.1");
    expect(server.runReads).toEqual(["run-cons"]);
  });

  test("패널의 읽기가 실패하면 실패만 보이고 시도 고르기는 남는다", async () => {
    const { user } = await open({
      rows: [
        itemRow("cons-16", {
          attempts: [attemptOf({ run_id: "gone" }), attemptOf({ attempt: 2, run_id: "gone-2" })],
          rounds: [roundOf({ attempt: 2 })],
        }),
      ],
      items: evidenceSet(["cons-16"]),
    });

    await openRow(user, "cons-16의 질문");

    await within(panel()).findByText("실행을 읽지 못했다");
    expect(within(panel()).getByRole("combobox", { name: "시도" })).toBeDefined();
  });

  test("Esc 로 닫으면 누른 줄로 포커스가 돌아온다", async () => {
    const { user } = await openPanel();

    await user.keyboard("{Escape}");

    expect(document.activeElement?.textContent).toBe("며칠 안에 알려야 하나요?");
  });
});
