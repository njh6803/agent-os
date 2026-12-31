// 결과 화면 머리의 "견주기"와 "내려받기"(answer-eval 티켓 23, 그림 run-b·report). 상태와 권한에 따라 서는 것과, 내려받는 창이
// 그 평가의 보고서를 받아 저장하는 것이 행동이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { EvaluationDetail } from "../../api/evaluations";
import { evaluationDetail, serveEvaluation, unfinishedNumbers } from "../../testing/evaluations";
import { api, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { router } from "../../testing/router";
import { signedIn } from "../../testing/session";
import { EvaluationResultPage } from "./EvaluationResultPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

const ID = "11111111-0000-4000-8000-000000000001";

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

async function open(changes: Partial<EvaluationDetail> = {}): Promise<UserEvent> {
  signedIn();
  serveEvaluation(evaluationDetail(changes));
  renderPage(<EvaluationResultPage id={ID} />);
  await screen.findByRole("heading", { level: 1, name: "공개 문서 질문 판 3" });
  return userEvent.setup();
}

function headNames(): string[] {
  return screen
    .queryAllByRole("button", { name: /^(견주기|내려받기)$/ })
    .map((button) => button.textContent);
}

describe("견주기와 내려받기 단추", () => {
  test.each([
    ["다 끝난", {}, ["견주기", "내려받기"]],
    [
      "모든 자리를 한 번씩 돈 중단된",
      { state: "interrupted", interruption: "stopped" },
      ["견주기", "내려받기"],
    ],
    [
      "돌지 않은 자리가 있는 중단된",
      { state: "interrupted", interruption: "stopped", finished_count: 88, accuracy: null },
      ["내려받기"],
    ],
    ["도는", { state: "running", finished_count: 24, accuracy: null }, []],
    ["기다리는", { state: "queued", finished_count: 0, accuracy: null }, []],
    ["중지하는 중인", { state: "stopping", finished_count: 24, accuracy: null }, []],
  ] as const)("%s 평가", async (_, changes, expected) => {
    await open({
      ...(changes satisfies Partial<EvaluationDetail>),
      ...("accuracy" in changes ? { numbers: unfinishedNumbers() } : {}),
    });

    expect(headNames()).toEqual(expected);
  });

  test("'평가 관리' 권한이 없으면 내려받기는 없고 견주기는 남는다", async () => {
    permissions.manage = false;
    await open();

    expect(headNames()).toEqual(["견주기"]);
  });

  test("'견주기'는 이 평가를 견줄 평가로 세운 견주기 화면으로 간다", async () => {
    const user = await open();

    await user.click(screen.getByRole("button", { name: "견주기" }));

    expect(router.push).toHaveBeenCalledWith(`/evals/compare?other=${ID}`);
  });
});

describe("내려받기 창", () => {
  test("판정이 없는 답의 수를 알리고, 고른 것으로 받아 서버가 준 이름으로 저장한다", async () => {
    const asked: string[] = [];
    network.use(
      http.get(api("/evaluations/:id/report"), ({ request, params }) => {
        const query = new URL(request.url).searchParams;
        asked.push(
          `${String(params["id"])} ${query.get("format") ?? ""} ${query.get("texts") ?? ""}`,
        );
        return HttpResponse.json({
          file_name: "evaluation-20261222-2104-11111111.html",
          media_type: "text/html",
          text: "<!doctype html>",
        });
      }),
    );
    const user = await open();

    await user.click(screen.getByRole("button", { name: "내려받기" }));
    const dialog = screen.getByRole("dialog", { name: "평가 보고서 내려받기" });
    expect(within(dialog).getByText("판정이 없는 답이 1개 있다")).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "내려받기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(asked).toEqual([`${ID} html false`]);
    expect(saved.map((file) => file.name)).toEqual(["evaluation-20261222-2104-11111111.html"]);
    expect(await saved[0]?.blob.text()).toBe("<!doctype html>");
  });

  test("모든 자리를 돌았어도 판정을 받기 전에 끊긴 답을 보고서처럼 센다", async () => {
    // 서버의 정답률 옆 수(`accuracy.unjudged`)는 답이 없거나 까닭이 적힌 것만 센다
    const user = await open({
      state: "interrupted",
      interruption: "stopped",
      accuracy: { correct: 39, counted: 49, unjudged: 0 },
    });

    await user.click(screen.getByRole("button", { name: "내려받기" }));

    expect(within(screen.getByRole("dialog")).getByText("판정이 없는 답이 1개 있다")).toBeDefined();
  });

  test("돌지 않은 자리가 있는 중단된 평가도 판정이 없는 수를 알린다", async () => {
    const user = await open({
      state: "interrupted",
      interruption: "stopped",
      finished_count: 88,
      accuracy: null,
      numbers: unfinishedNumbers({
        verdicts: {
          criterion_slots: 50,
          judged_by_model: 20,
          judged_by_human: 1,
          no_answer: 0,
          not_judged: 2,
          tool_failure_judged: 0,
        },
      }),
    });

    await user.click(screen.getByRole("button", { name: "내려받기" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("판정이 없는 자리가 29개 있다")).toBeDefined();
    expect(within(dialog).getByText(/^아직 돌지 않은 자리도 든 수다\./)).toBeDefined();
  });

  test("취소하면 받지 않고 닫는다", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "내려받기" }));

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saved).toEqual([]);
  });
});
