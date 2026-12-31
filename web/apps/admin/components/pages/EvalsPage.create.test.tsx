// 평가 첫 화면의 빈 평가 세트 만들기(answer-eval 티켓 27, 그림 empty·home-a-sets): "평가 세트 생성" 단추, 이름만 적는 창,
// 보내기 전에 막는 이름, 409, 만든 세트의 화면에서 첫 항목 저장, 권한. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { pushed } from "../../testing/router";
import { evaluationSet, serveEvaluations } from "../../testing/evaluations";
import {
  SET_ID,
  serveEvaluationSet,
  serveSetFile,
  serveSetSave,
  setVersion,
} from "../../testing/evaluationSets";
import { signedIn } from "../../testing/session";
import { EvalsPage } from "./EvalsPage";
import { EvaluationSetPage } from "./EvaluationSetPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

beforeEach(() => {
  permissions.manage = true;
  permissions.decideApprovals = true;
});

/** 이름만 적은 창이 보내는 본문. 설정과 항목은 서버의 기본값과 같은 빈 값이다. */
const nameOnly = (name: string) => ({
  name,
  settings: {
    reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
    judging_instructions: "",
  },
  items: [],
});

/** 평가 세트 탭을 열고 "평가 세트 생성"을 눌러 창을 연다. `leave` 는 화면을 떠난다. */
async function openDialog(): Promise<{
  readonly user: UserEvent;
  readonly dialog: HTMLElement;
  readonly leave: () => void;
}> {
  signedIn();
  history.replaceState(null, "", "/evals?tab=sets");
  const cache = new Map();
  const { rerender } = renderPage(<EvalsPage />, cache);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "평가 세트 생성" }));
  // 화면만 뺀다. `unmount` 는 SWR 캐시까지 내려, 만든 뒤의 다시 읽기가 던져 이동 전에 끊긴다.
  const leave = (): void => {
    rerender(<SWRConfig value={{ provider: () => cache }}>{null}</SWRConfig>);
  };
  return { user, dialog: screen.getByRole("dialog", { name: "평가 세트 생성" }), leave };
}

const nameField = (dialog: HTMLElement) => within(dialog).getByRole("textbox", { name: "이름" });

async function enter(user: UserEvent, dialog: HTMLElement, name: string): Promise<void> {
  await user.click(nameField(dialog));
  await user.paste(name);
  await user.click(within(dialog).getByRole("button", { name: "만들기" }));
}

describe("생성 단추", () => {
  test("평가 세트가 없는 빈 화면에서 파일 올리기 옆에 선다", async () => {
    serveEvaluations({ evaluations: [], sets: [] });
    signedIn();
    renderPage(<EvalsPage />);

    expect(await screen.findByRole("button", { name: "평가 세트 생성" })).toBeDefined();
    expect(screen.getByRole("button", { name: "파일 올리기" })).toBeDefined();
  });

  test("평가 관리 권한이 없으면 평가 세트 탭에도 빈 화면에도 없다", async () => {
    permissions.manage = false;
    serveEvaluations();
    signedIn();
    history.replaceState(null, "", "/evals?tab=sets");
    const { unmount } = renderPage(<EvalsPage />);
    await screen.findByRole("table", { name: "평가 세트" });
    expect(screen.queryByRole("button", { name: "평가 세트 생성" })).toBeNull();
    unmount();

    serveEvaluations({ evaluations: [], sets: [] });
    renderPage(<EvalsPage />);
    await screen.findByRole("heading", { name: "평가 세트가 없다" });
    expect(screen.queryByRole("button", { name: "평가 세트 생성" })).toBeNull();
  });
});

describe("이름만으로 만들기", () => {
  test("양끝 공백을 지운 이름만 적어 만들고 그 세트의 화면으로 간다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await enter(user, dialog, "  새 세트  ");

    await waitFor(() => {
      expect(pushed()).toEqual([`/evals/sets/${SET_ID}`]);
    });
    expect(server.creates).toEqual([nameOnly("새 세트")]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("만든 뒤에는 평가 목록과 세트 목록을 다시 읽는다", async () => {
    const lists = serveEvaluations();
    serveSetFile();
    const { user, dialog } = await openDialog();
    const reads = lists.reads.length;
    lists.sets = [evaluationSet(), evaluationSet({ id: "other", name: "새 세트" })];

    await enter(user, dialog, "새 세트");

    expect(await screen.findByRole("tab", { name: "평가 세트 2" })).toBeDefined();
    expect(lists.reads.length).toBeGreaterThan(reads);
  });

  test("만든 빈 세트의 화면에서 첫 항목을 더해 판 2로 저장한다", async () => {
    serveEvaluations({ evaluations: [], sets: [] });
    serveSetFile();
    signedIn();
    const cache = new Map();
    const { unmount } = renderPage(<EvalsPage />, cache);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "평가 세트 생성" }));
    await enter(user, screen.getByRole("dialog", { name: "평가 세트 생성" }), "새 세트");
    await waitFor(() => {
      expect(pushed()).toEqual([`/evals/sets/${SET_ID}`]);
    });
    unmount();

    const empty = setVersion({
      name: "새 세트",
      version: 1,
      latest_version: 1,
      items: [],
      versions: [
        {
          version: 1,
          saved_at: "2026-12-20T15:12:00Z",
          saved_by: "kim.dev",
          item_count: 0,
          criterion_count: 0,
        },
      ],
    });
    serveEvaluationSet(empty);
    const saved = serveSetSave();
    history.replaceState(null, "", `/evals/sets/${SET_ID}`);
    renderPage(<EvaluationSetPage setId={SET_ID} />, cache);
    expect(await screen.findByText("항목이 없다")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "항목 추가" }));
    const form = screen.getByRole("dialog", { name: "항목 추가" });
    await user.type(within(form).getByRole("textbox", { name: "항목 번호" }), "first-01");
    await user.type(
      within(form).getByRole("textbox", { name: "에이전트에게 보낼 요청" }),
      "첫 질문",
    );
    await user.click(within(form).getByText("판정 기준"));
    await user.type(within(form).getByRole("textbox", { name: "기대하는 답의 요지" }), "요지");
    await user.click(within(form).getByRole("button", { name: "목록에 반영" }));
    await user.click(screen.getByRole("button", { name: "판 2로 저장" }));

    await waitFor(() => {
      expect(saved.saves).toHaveLength(1);
    });
    expect(saved.saves[0]?.base_version).toBe(1);
    expect(saved.saves[0]?.base_name).toBe("새 세트");
    expect(saved.saves[0]?.items.map((item) => item.id)).toEqual(["first-01"]);
  });

  test("만드는 중에 화면을 떠나면 응답이 와도 만든 세트로 옮기지 않는다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    let answer: () => void = () => {};
    const waiting = new Promise<void>((resolve) => {
      answer = resolve;
    });
    // 답을 붙잡았다가 넘긴다. 답은 `serveSetFile` 이 한다.
    network.use(
      http.post(api("/evaluation-sets"), async () => {
        await waiting;
      }),
    );
    const { user, dialog, leave } = await openDialog();
    await enter(user, dialog, "새 세트");

    leave();
    answer();
    await waitFor(() => {
      expect(server.creates).toHaveLength(1);
    });
    // 답이 화면 코드에 닿을 틈을 준다.
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(pushed()).toEqual([]);
  });

  test("취소하면 창이 닫히고 아무것도 만들지 않는다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.creates).toEqual([]);
  });
});

describe("이름", () => {
  test.each([
    ["빈 이름", "", "이름을 적는다"],
    ["공백만 적은 이름", "   ", "이름을 적는다"],
    ["101자", "가".repeat(101), "이름은 100자까지다"],
    ["101자의 이모지", "😀".repeat(101), "이름은 100자까지다"],
  ])("%s은 보내지 않고 알리며 적은 것은 남는다", async (_, name, message) => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    if (name !== "") {
      await user.click(nameField(dialog));
      await user.paste(name);
    }
    await user.click(within(dialog).getByRole("button", { name: "만들기" }));

    expect(within(dialog).getByText(message)).toBeDefined();
    expect(nameField(dialog)).toHaveProperty("value", name);
    expect(server.creates).toEqual([]);
  });

  test("이모지 100개짜리 이름은 잘리지 않고 그대로 보낸다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await enter(user, dialog, "😀".repeat(100));

    await waitFor(() => {
      expect(server.creates).toEqual([nameOnly("😀".repeat(100))]);
    });
  });

  test("겹친 이름이면 서버의 글이 창에 보이고 적은 이름은 남는다", async () => {
    serveEvaluations();
    network.use(
      http.post(api("/evaluation-sets"), () =>
        HttpResponse.json(envelope("conflict", "같은 이름의 평가 세트가 있다"), { status: 409 }),
      ),
    );
    const { user, dialog } = await openDialog();

    await enter(user, dialog, "공개 문서 질문");

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "같은 이름의 평가 세트가 있다",
    );
    expect(nameField(dialog)).toHaveProperty("value", "공개 문서 질문");
    expect(pushed()).toEqual([]);
  });

  test("거절된 뒤 보낼 수 없는 이름으로 다시 누르면 앞 거절의 알림은 걷힌다", async () => {
    serveEvaluations();
    network.use(
      http.post(api("/evaluation-sets"), () =>
        HttpResponse.json(envelope("conflict", "같은 이름의 평가 세트가 있다"), { status: 409 }),
      ),
    );
    const { user, dialog } = await openDialog();
    await enter(user, dialog, "공개 문서 질문");
    await within(dialog).findByText("같은 이름의 평가 세트가 있다");

    await user.clear(nameField(dialog));
    await user.click(within(dialog).getByRole("button", { name: "만들기" }));

    expect(within(dialog).getByText("이름을 적는다")).toBeDefined();
    expect(within(dialog).queryByText("같은 이름의 평가 세트가 있다")).toBeNull();
  });

  test("거절된 뒤 목록을 다시 읽다 실패해도 창과 적은 이름이 남는다", async () => {
    serveEvaluations();
    network.use(
      http.post(api("/evaluation-sets"), () => {
        network.use(
          http.get(api("/evaluation-sets"), () =>
            HttpResponse.json(envelope("internal_error", "서버 안의 오류다"), { status: 500 }),
          ),
        );
        return HttpResponse.json(envelope("conflict", "같은 이름의 평가 세트가 있다"), {
          status: 409,
        });
      }),
    );
    const { user, dialog } = await openDialog();

    await enter(user, dialog, "공개 문서 질문");

    expect(await screen.findByText("평가 세트를 읽지 못했다")).toBeDefined();
    expect(screen.getByRole("dialog", { name: "평가 세트 생성" })).toBeDefined();
    expect(nameField(dialog)).toHaveProperty("value", "공개 문서 질문");
    // 창의 거절 글은 목록을 다시 읽은 뒤에 온다. 위의 알림보다 늦게 그려질 수 있어 기다린다.
    expect(await within(dialog).findByText("같은 이름의 평가 세트가 있다")).toBeDefined();
  });
});
