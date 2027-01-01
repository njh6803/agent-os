// 평가 첫 화면의 쓰기(answer-eval 티켓 16): 상태마다의 줄 메뉴, 중지·이어 돌리기·다시 돌리기, 삭제 확인 창과 409, 평가
// 세트 삭제, 권한. 읽기와 화면 모양은 `EvalsPage.test.tsx` 가 본다. 권한은 지금 두 단계가 모두 참이라, 거짓을 보는 사례는
// 권한을 내는 함수를 가짜로 바꾼다(명세 "화면"의 '보기'만 있는 계정).

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Evaluation } from "../../api/evaluations";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { router } from "../../testing/router";
import { evaluation, evaluationSet, serveEvaluations } from "../../testing/evaluations";
import { signedIn } from "../../testing/session";
import { EvalsPage } from "./EvalsPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

beforeEach(() => {
  permissions.manage = true;
  permissions.decideApprovals = true;
});

const DATE = "2026-12-22 16:04";

async function open(): Promise<UserEvent> {
  signedIn();
  renderPage(<EvalsPage />);
  await screen.findByRole("table", { name: /^평가/ });
  return userEvent.setup();
}

/** 그 평가의 줄 메뉴를 열고 항목의 글자를 돌려준다. 메뉴 단추가 없으면 빈 배열이다. */
async function menuItems(user: UserEvent): Promise<string[]> {
  const table = screen.getByRole("table", { name: "평가" });
  const button = within(table).queryByRole("button", { name: `${DATE} 평가의 동작` });
  if (button === null) {
    return [];
  }
  await user.click(button);
  return within(screen.getByRole("menu"))
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
}

async function choose(user: UserEvent, label: string | RegExp): Promise<void> {
  const table = screen.getByRole("table", { name: "평가" });
  await user.click(within(table).getByRole("button", { name: `${DATE} 평가의 동작` }));
  await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: label }));
}

function only(
  changes: Partial<Evaluation>,
  { workerRunning = true }: { readonly workerRunning?: boolean } = {},
) {
  const active =
    changes.state === "queued" || changes.state === "running" || changes.state === "stopping";
  return serveEvaluations({
    worker_running: workerRunning,
    active: active ? [evaluation(changes)] : [],
    evaluations: active ? [] : [evaluation(changes)],
  });
}

const RETRY = "실패한 항목 다시 돌리기(실행 2개, 판정 1개)";

describe("상태마다의 메뉴", () => {
  test.each([
    ["기다리는", { state: "queued" }, ["중지"]],
    ["도는", { state: "running" }, ["중지"]],
    [
      "중단된",
      { state: "interrupted", interruption: "stopped" },
      ["견주기", "이어 돌리기", "삭제"],
    ],
    [
      "돌지 않은 자리가 있는 중단된",
      { state: "interrupted", interruption: "stopped", finished_count: 1 },
      ["이어 돌리기", "삭제"],
    ],
    ["다 끝난", { state: "finished" }, ["견주기", "삭제"]],
    ["실행과 판정이 남은 끝난", { retry_runs: 2, retry_verdicts: 1 }, ["견주기", RETRY, "삭제"]],
    [
      "실행만 남은 끝난",
      { retry_runs: 2 },
      ["견주기", "실패한 항목 다시 돌리기(실행 2개)", "삭제"],
    ],
    [
      "판정만 남은 끝난",
      { retry_verdicts: 1 },
      ["견주기", "실패한 항목 다시 돌리기(판정 1개)", "삭제"],
    ],
    [
      "여러 회차를 돌린 끝난",
      { rounds: 3, retry_runs: 2 },
      ["견주기", "실패한 항목 다시 돌리기(실행 2번)", "삭제"],
    ],
  ] as const)("%s 평가의 메뉴는 할 수 있는 것만 보인다", async (_, changes, expected) => {
    only(changes);
    const user = await open();

    expect(await menuItems(user)).toEqual(expected);
  });

  test("중지하는 중인 평가는 worker가 떠 있으면 메뉴가 없다", async () => {
    only({ state: "stopping" });
    const user = await open();

    expect(await menuItems(user)).toEqual([]);
  });

  test("중지하는 중인 평가는 worker가 떠 있지 않으면 중지할 수 있다", async () => {
    only({ state: "stopping" }, { workerRunning: false });
    const user = await open();

    expect(await menuItems(user)).toEqual(["중지"]);
  });

  test("미리 승인한 도구가 있는 평가는 '승인 결정' 권한이 있어야 다시 돌리기와 이어 돌리기가 보인다", async () => {
    permissions.decideApprovals = false;
    only({ state: "interrupted", has_approved_tools: true });
    const user = await open();

    expect(await menuItems(user)).toEqual(["견주기", "삭제"]);
  });

  test("다시 돌리기도 '승인 결정' 권한이 없으면 보이지 않는다", async () => {
    permissions.decideApprovals = false;
    only({ retry_runs: 2, has_approved_tools: true });
    const user = await open();

    expect(await menuItems(user)).toEqual(["견주기", "삭제"]);
  });

  test("미리 승인한 도구가 없으면 '승인 결정' 권한이 없어도 이어 돌릴 수 있다", async () => {
    permissions.decideApprovals = false;
    only({ state: "interrupted" });
    const user = await open();

    expect(await menuItems(user)).toEqual(["견주기", "이어 돌리기", "삭제"]);
  });

  test("'견주기'는 그 평가를 견줄 평가로 세운 견주기 화면으로 간다", async () => {
    only({});
    const user = await open();

    await choose(user, "견주기");

    expect(router.push).toHaveBeenCalledWith(
      "/evals/compare?other=11111111-0000-4000-8000-000000000001",
    );
  });
});

describe("중지, 이어 돌리기, 다시 돌리기", () => {
  test.each([
    ["중지", { state: "running" }, "stop"],
    ["이어 돌리기", { state: "interrupted" }, "resume"],
    [/^실패한 항목 다시 돌리기/, { retry_runs: 1 }, "retry"],
  ] as const)("%s 를 고르면 그 평가에 보내고 목록을 다시 읽는다", async (label, changes, sent) => {
    const server = only(changes);
    const user = await open();
    const reads = server.reads.length;

    await choose(user, label);

    await waitFor(() => {
      expect(server.writes).toEqual([`${sent} ${evaluation().id}`]);
      expect(server.reads.length).toBeGreaterThan(reads);
    });
  });

  test("서버가 409로 막으면 그 글을 보이고 목록을 다시 읽는다", async () => {
    const server = only({ state: "running" });
    network.use(
      http.post(api("/evaluations/:id/stop"), () =>
        HttpResponse.json(envelope("conflict", "이미 중지하는 중이다"), { status: 409 }),
      ),
    );
    const user = await open();
    const reads = server.reads.length;

    await choose(user, "중지");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가를 중지하지 못했다");
    expect(alert.textContent).toContain("이미 중지하는 중이다");
    await waitFor(() => {
      expect(server.reads.length).toBeGreaterThan(reads);
    });
    expect(screen.getByRole("table", { name: "평가" })).toBeDefined();
  });
});

describe("평가 삭제", () => {
  const INTERRUPTED = {
    state: "interrupted",
    interruption: "restored",
    model: "gpt-oss-20b",
    slot_count: 150,
    finished_count: 88,
  } as const;

  test("확인 창이 그 평가를 적고, 확인하기 전에는 지우지 않는다", async () => {
    const server = only(INTERRUPTED);
    const user = await open();

    await choose(user, "삭제");

    const dialog = screen.getByRole("dialog", { name: "평가를 삭제한다" });
    for (const value of [
      DATE,
      "공개 문서 질문 판 3",
      "gpt-oss-20b",
      "중단됨, 150개 가운데 88개가 끝났다",
      "평가의 결과와 판정, 끝난 88개의 실행 기록이 함께 지워지고 되돌릴 수 없다. 평가 세트는 남는다.",
    ]) {
      expect(within(dialog).getByText(value)).toBeDefined();
    }
    await user.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.writes).toEqual([]);
  });

  test("여러 번 도는 평가의 확인 창은 '번'에 맞는 조사를 쓴다", async () => {
    only({ ...INTERRUPTED, rounds: 3, slot_count: 465 });
    const user = await open();

    await choose(user, "삭제");

    const dialog = screen.getByRole("dialog", { name: "평가를 삭제한다" });
    expect(within(dialog).getByText("중단됨, 465번 가운데 88번이 끝났다")).toBeDefined();
  });

  test("확인하면 지우고 창을 닫고 목록에서 빠진다", async () => {
    const server = only(INTERRUPTED);
    const user = await open();
    await choose(user, "삭제");

    await user.click(screen.getByRole("button", { name: "평가 삭제" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("rowheader", { name: DATE })).toBeNull();
    });
    expect(server.writes).toEqual([`delete ${evaluation().id}`]);
  });

  test("409면 창이 열린 채 서버의 글이 서고 목록을 다시 읽는다", async () => {
    const server = only(INTERRUPTED);
    network.use(
      http.delete(api("/evaluations/:id"), () =>
        HttpResponse.json(envelope("conflict", "돌고 있는 평가는 지우지 못한다"), { status: 409 }),
      ),
    );
    const user = await open();
    await choose(user, "삭제");
    const reads = server.reads.length;

    await user.click(screen.getByRole("button", { name: "평가 삭제" }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain(
        "돌고 있는 평가는 지우지 못한다",
      );
    });
    await waitFor(() => {
      expect(server.reads.length).toBeGreaterThan(reads);
    });
  });
});

describe("평가 세트 삭제", () => {
  beforeEach(() => {
    history.replaceState(null, "", "/evals?tab=sets");
  });

  async function chooseDelete(user: UserEvent): Promise<void> {
    const table = screen.getByRole("table", { name: "평가 세트" });
    await user.click(
      within(table).getByRole("button", { name: "공개 문서 질문 평가 세트의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));
  }

  test("확인하면 지우고 줄이 빠진다", async () => {
    const server = serveEvaluations({ sets: [evaluationSet()] });
    const user = await open();
    await chooseDelete(user);

    await user.click(screen.getByRole("button", { name: "평가 세트 삭제" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toEqual([`delete-set ${evaluationSet().id}`]);
    expect(screen.queryByRole("table", { name: "평가 세트" })).toBeNull();
  });

  test("돌린 평가가 남아 있으면 까닭이 창에 보이고 세트가 남는다", async () => {
    serveEvaluations({ sets: [evaluationSet({ evaluation_count: 2 })] });
    network.use(
      http.delete(api("/evaluation-sets/:id"), () =>
        HttpResponse.json(envelope("conflict", "이 세트로 돌린 평가가 2개 있다"), { status: 409 }),
      ),
    );
    const user = await open();
    await chooseDelete(user);

    await user.click(screen.getByRole("button", { name: "평가 세트 삭제" }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(dialog.textContent).toContain("이 세트로 돌린 평가가 2개 있다");
    });
    expect(screen.getByRole("table", { name: "평가 세트" })).toBeDefined();
  });
});

describe("'평가 관리' 권한이 없는 계정", () => {
  beforeEach(() => {
    permissions.manage = false;
  });

  test("동작 열과 메뉴가 없고 볼 수만 있다고 적는다", async () => {
    only({ retry_runs: 2 });
    await open();

    expect(
      screen.getByText("보기 권한만 있어 평가를 시작하거나 고칠 수 없다. 결과는 볼 수 있다."),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: /의 동작$/ })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "동작" })).toBeNull();
    expect(screen.getByRole("button", { name: "새로 고침" })).toBeDefined();
  });

  test("평가 세트 탭에도 메뉴가 없다", async () => {
    history.replaceState(null, "", "/evals?tab=sets");
    serveEvaluations();
    await open();

    expect(screen.getByRole("table", { name: "평가 세트" })).toBeDefined();
    expect(screen.queryByRole("button", { name: /의 동작$/ })).toBeNull();
  });
});
