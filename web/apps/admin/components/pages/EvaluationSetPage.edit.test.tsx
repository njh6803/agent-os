// 평가 세트를 화면에서 고치기(answer-eval 티켓 18, 그림 set-detail·set-item·set-settings): 항목을 더하고 고치고 지워 한 번에
// 저장하기, 설정 고치기, 저장하지 않고 떠날 때, 권한이 없을 때. 읽기 화면은 `EvaluationSetPage.test.tsx` 가 본다. 주 이음매다.
// 화면을 그려 보고 HTTP 만 MSW 가 받는다. 권한은 지금 두 단계가 모두 참이라, 거짓을 보는 사례는 권한을 내는 함수를 가짜로
// 바꾼다(명세 "화면"의 '보기'만 있는 계정).
//
// 링크를 누른 끝에 jsdom 이 이동을 흉내 내지 못해 오류를 내므로, 누름이 닿았는지는 문서 맨 끝(거품 단계)의 감시자로 본다.
// 감시자는 이동을 막는다. 확인 창이 링크를 멈춰 두었다면 첫 누름은 이 감시자에 닿지 않는다(캡처 단계에서 멈췄기 때문이다).

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import {
  SET_ID,
  serveEvaluationSet,
  serveSetSave,
  setItem,
  setVersion,
} from "../../testing/evaluationSets";
import { signedIn } from "../../testing/session";
import { EvaluationSetPage } from "./EvaluationSetPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

let reached: string[] = [];

function watchClicks(event: MouseEvent): void {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (link === null) {
    return;
  }
  event.preventDefault();
  reached.push(link.getAttribute("href") ?? "");
}

beforeEach(() => {
  permissions.manage = true;
  reached = [];
  document.addEventListener("click", watchClicks);
});

afterEach(() => {
  document.removeEventListener("click", watchClicks);
});

const BASE = setVersion({
  items: [
    setItem({ id: "priv-01", request: "첫 질문" }),
    setItem({ id: "priv-02", request: "둘째 질문" }),
    setItem({ id: "priv-03", request: "셋째 질문" }),
  ],
});

async function open(search = ""): Promise<UserEvent> {
  signedIn();
  history.replaceState(null, "", `/evals/sets/${SET_ID}${search}`);
  renderPage(<EvaluationSetPage setId={SET_ID} />);
  await screen.findByRole("heading", { level: 1 });
  await screen.findByRole("button", { name: "새로 고침" });
  return userEvent.setup();
}

/** 넓은 폭의 표. 좁은 폭의 목록도 함께 그려지므로(CSS 로 하나만 보인다) 줄의 단추는 표 안에서 찾는다. */
const itemTable = () => screen.getByRole("table", { name: "항목" });

function rows(): (string | null)[][] {
  return within(itemTable())
    .getAllByRole("row")
    .slice(1)
    .map((row) => Array.from(row.children, (cell) => cell.textContent));
}

/** 줄 끝의 메뉴를 열고 항목을 고른다. */
async function rowAction(user: UserEvent, id: string, action: "수정" | "삭제"): Promise<void> {
  await user.click(within(itemTable()).getByRole("button", { name: `${id} 항목의 동작` }));
  await user.click(screen.getByRole("menuitem", { name: action }));
}

const itemDialog = () => screen.getByRole("dialog", { name: /^항목 (수정|추가)$/ });

async function retype(user: UserEvent, label: string | RegExp, value: string): Promise<void> {
  const field = within(itemDialog()).getByRole("textbox", { name: label });
  await user.clear(field);
  if (value !== "") {
    await user.type(field, value);
  }
}

async function apply(user: UserEvent): Promise<void> {
  await user.click(within(itemDialog()).getByRole("button", { name: "목록에 반영" }));
}

/** 질문을 고쳐 고친 항목 하나를 만든다. */
async function editRequest(user: UserEvent, id: string, request: string): Promise<void> {
  await rowAction(user, id, "수정");
  await retype(user, "에이전트에게 보낼 요청", request);
  await apply(user);
}

const unsaved = (count: number) =>
  screen.queryByText(`고친 항목 ${String(count)}개를 아직 저장하지 않았다`);

describe("항목 고치기", () => {
  test("여러 항목을 고치고 더하고 지워 판 하나로 한 번에 저장한다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave();
    const user = await open();

    await editRequest(user, "priv-01", "고친 첫 질문");
    await rowAction(user, "priv-02", "삭제");
    await user.click(screen.getByRole("button", { name: "항목 추가" }));
    await retype(user, "항목 번호", "new-01");
    await retype(user, "에이전트에게 보낼 요청", "새 질문");
    await user.click(within(itemDialog()).getByText("판정 기준"));
    await retype(user, "기대하는 답의 요지", "새 요지");
    await apply(user);

    expect(unsaved(3)).not.toBeNull();
    expect(rows().map((cells) => cells.slice(0, 2))).toEqual([
      ["priv-01 고침", "고친 첫 질문"],
      ["priv-03", "셋째 질문"],
      ["new-01 새 항목", "새 질문"],
    ]);
    expect(
      screen.getByText(
        "저장하면 판 4가 생기고 판 3은 그대로 남는다. 판 3으로 돌린 평가의 결과도 바뀌지 않는다.",
      ),
    ).toBeDefined();
    expect(server.saves).toEqual([]);

    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(unsaved(3)).toBeNull();
    });
    expect(server.saves).toHaveLength(1);
    expect(server.saves[0]).toEqual({
      base_version: 3,
      base_name: "공개 문서 질문",
      name: "공개 문서 질문",
      settings: BASE.settings,
      items: [
        { ...BASE.items[0], request: "고친 첫 질문" },
        BASE.items[2],
        {
          id: "new-01",
          type: null,
          request: "새 질문",
          evidence: [],
          criterion: "새 요지",
          tools: { required: [], forbidden: [] },
          phrases: { required: [], forbidden: [] },
        },
      ],
    });
    expect(screen.queryByRole("button", { name: /로 저장$/ })).toBeNull();
  });

  test("항목 수정 창에서 유형과 근거 여럿, 요지, 도구, 글귀를 고친다", async () => {
    serveEvaluationSet(setVersion({ items: [setItem({ id: "a", criterion: null })] }));
    const server = serveSetSave();
    const user = await open();

    await rowAction(user, "a", "수정");
    await retype(user, /^유형/, "휴가");
    await user.click(within(itemDialog()).getByText("문서 근거"));
    await user.click(within(itemDialog()).getByRole("button", { name: "근거 추가" }));
    await user.click(within(itemDialog()).getByRole("button", { name: "근거 추가" }));
    const first = within(itemDialog()).getByRole("group", { name: "근거 1" });
    await user.type(
      within(first).getByRole("textbox", { name: "기대하는 근거의 문서 이름" }),
      "a.docx",
    );
    await user.type(
      within(first).getByRole("textbox", { name: "문서에 있어야 하는 구절" }),
      "구절 하나",
    );
    const second = within(itemDialog()).getByRole("group", { name: "근거 2" });
    await user.type(
      within(second).getByRole("textbox", { name: "기대하는 근거의 문서 이름" }),
      "b.docx",
    );
    await user.type(
      within(second).getByRole("textbox", { name: "문서에 있어야 하는 구절" }),
      "구절 둘",
    );
    await user.click(within(itemDialog()).getByText("판정 기준"));
    await retype(user, "기대하는 답의 요지", "요지");
    await user.click(within(itemDialog()).getByText("도구 호출"));
    await retype(user, "꼭 불러야 하는 도구", "search{Enter}{Enter}get_document ");
    await retype(user, "부르면 안 되는 도구", "send_mail");
    await user.click(within(itemDialog()).getByText("답의 글귀"));
    await retype(user, "들어 있어야 하는 말", "연차{Enter}하루");
    await retype(user, "있으면 안 되는 말", "찾지 못했");
    await apply(user);
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]?.items).toEqual([
      {
        id: "a",
        type: "휴가",
        request: "어린이의 정보를 처리하려면 누구의 동의를 받나요?",
        evidence: [
          { document: "a.docx", passage: "구절 하나" },
          { document: "b.docx", passage: "구절 둘" },
        ],
        criterion: "요지",
        tools: { required: ["search", "get_document"], forbidden: ["send_mail"] },
        phrases: { required: ["연차", "하루"], forbidden: ["찾지 못했"] },
      },
    ]);
  });

  test("근거를 지우고 요지를 비우면 비운 대로 저장한다", async () => {
    serveEvaluationSet(
      setVersion({
        items: [setItem({ id: "a", evidence: [{ document: "a.docx", passage: "구절" }] })],
      }),
    );
    const server = serveSetSave();
    const user = await open();

    await rowAction(user, "a", "수정");
    await user.click(within(itemDialog()).getByRole("button", { name: "근거 1 지우기" }));
    await retype(user, "기대하는 답의 요지", "");
    await apply(user);
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]?.items[0]).toMatchObject({ evidence: [], criterion: null });
  });

  test("바꾼 것 없이 반영하면 고친 것으로 세지 않고, 취소는 아무것도 바꾸지 않는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();

    await rowAction(user, "priv-01", "수정");
    await apply(user);
    expect(screen.queryByText(/저장하지 않았다/)).toBeNull();

    await rowAction(user, "priv-01", "수정");
    await retype(user, "에이전트에게 보낼 요청", "버릴 글");
    await user.click(within(itemDialog()).getByRole("button", { name: "취소" }));

    expect(screen.queryByText(/저장하지 않았다/)).toBeNull();
    expect(rows()[0]?.[1]).toBe("첫 질문");
  });

  test("요청을 비워 반영한 항목도 이름 있는 단추로 다시 열 수 있다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();

    await editRequest(user, "priv-01", "");
    await user.click(within(itemTable()).getByRole("button", { name: "요청이 비어 있다" }));

    expect(itemDialog()).toBeDefined();
  });

  test("질문을 눌러도 수정 창이 열린다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();

    await user.click(within(itemTable()).getByRole("button", { name: "둘째 질문" }));

    expect(within(itemDialog()).getByRole("textbox", { name: "항목 번호" })).toHaveProperty(
      "value",
      "priv-02",
    );
  });

  test("되돌리기는 모두 버리고 저장된 판을 다시 보인다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    await rowAction(user, "priv-02", "삭제");

    await user.click(screen.getByRole("button", { name: "되돌리기" }));

    expect(screen.queryByText(/저장하지 않았다/)).toBeNull();
    expect(rows().map((cells) => cells[1])).toEqual(["첫 질문", "둘째 질문", "셋째 질문"]);
  });

  test("항목이 50개를 넘어도 더한 항목이 보인다", async () => {
    serveEvaluationSet(
      setVersion({
        items: Array.from({ length: 60 }, (_, n) => setItem({ id: `item-${String(n)}` })),
      }),
    );
    const user = await open();

    await user.click(screen.getByRole("button", { name: "항목 추가" }));
    await retype(user, "항목 번호", "last");
    await retype(user, "에이전트에게 보낼 요청", "새 질문");
    await apply(user);

    expect(rows()).toHaveLength(61);
    expect(rows().at(-1)?.[0]).toBe("last 새 항목");
  });
});

describe("바탕 판과 바탕 이름", () => {
  const NEWER = setVersion({
    name: "다른 이름",
    version: 4,
    latest_version: 4,
    items: [setItem({ id: "other-01", request: "다른 사람의 질문" })],
    versions: [1, 2, 3, 4].map((version) => ({
      version,
      saved_at: "2026-12-20T15:12:00Z",
      saved_by: "lee.dev",
      item_count: 1,
      criterion_count: 1,
    })),
  });

  test("고치는 동안 최신 판이 다시 읽혀도 고치기 시작한 때의 것을 보낸다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave();
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");

    const later = serveEvaluationSet(NEWER);
    await user.click(screen.getByRole("button", { name: "새로 고침" }));
    await screen.findByText("다른 사람이 판 4를 저장했다");

    expect(later.reads).toEqual([null]);
    expect(rows().map((cells) => cells[1])).toEqual(["고친 질문", "둘째 질문", "셋째 질문"]);
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]).toMatchObject({
      base_version: 3,
      base_name: "공개 문서 질문",
      name: "공개 문서 질문",
    });
  });

  test("수정 창을 연 뒤 다시 읽혀도 창을 열 때의 판을 바탕으로 삼는다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave();
    const user = await open();
    await rowAction(user, "priv-01", "수정");

    serveEvaluationSet(NEWER);
    await user.click(screen.getByRole("button", { name: "새로 고침", hidden: true }));
    await screen.findByRole("heading", { level: 1, name: "다른 이름", hidden: true });
    await retype(user, "에이전트에게 보낼 요청", "고친 질문");
    await apply(user);
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]).toMatchObject({ base_version: 3, base_name: "공개 문서 질문" });
    expect(server.saves[0]?.items).toHaveLength(3);
  });

  test("남이 저장한 판이 있으면 고치던 판을 그대로 보이며 알리고, 남의 판도 골라 읽는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");

    serveEvaluationSet(NEWER, BASE);
    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await screen.findByText("다른 사람이 판 4를 저장했다");
    expect(screen.getByRole("heading", { level: 1, name: "공개 문서 질문" })).toBeDefined();
    expect(screen.getByText(/판 3으로 저장했다\./)).toBeDefined();
    expect(screen.getByRole("combobox", { name: "판" })).toHaveProperty("value", "3");
    expect(rows()[0]?.[1]).toBe("고친 질문");

    await user.selectOptions(screen.getByRole("combobox", { name: "판" }), "4");
    await waitFor(() => {
      expect(rows()[0]?.[1]).toBe("다른 사람의 질문");
    });
    expect(screen.getByRole("combobox", { name: "판" })).toHaveProperty("value", "4");
    expect(screen.queryByRole("button", { name: "항목 추가" })).toBeNull();
    expect(screen.getByText(/고친 것은 남아 있고/)).toBeDefined();

    await user.click(screen.getByRole("button", { name: "고치던 판 보기" }));
    expect(rows()[0]?.[1]).toBe("고친 질문");
    expect(unsaved(1)).not.toBeNull();
  });

  test("옛 판을 읽어 오는 동안에는 앞 판이 남아 있어도 고치지 못한다", async () => {
    const gate: { open: () => void } = { open: () => undefined };
    const waiting = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    serveEvaluationSet(BASE);
    const user = await open();
    network.use(
      http.get(api("/evaluation-sets/:id"), async () => {
        await waiting;
        return HttpResponse.json(setVersion({ version: 2, latest_version: 3, items: BASE.items }));
      }),
    );

    await user.selectOptions(screen.getByRole("combobox", { name: "판" }), "2");

    expect(screen.queryByRole("button", { name: "항목 추가" })).toBeNull();
    gate.open();
    await screen.findByText("옛 판이라 고칠 수 없다");
  });

  test("다시 읽다 실패해 내용이 사라져도 고친 것은 남는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    network.use(
      http.get(api("/evaluation-sets/:id"), () =>
        HttpResponse.json(envelope("internal_error", "서버 안의 오류다"), { status: 500 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "새로 고침" }));
    expect((await screen.findByRole("alert")).textContent).toContain("서버 안의 오류다");

    serveEvaluationSet(BASE);
    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(rows()[0]?.[1]).toBe("고친 질문");
    expect(unsaved(1)).not.toBeNull();
  });

  test("옛 판을 보는 동안에도 고친 것은 남고 최신 판으로 돌아오면 이어 고친다", async () => {
    const old = setVersion({
      version: 2,
      latest_version: 3,
      items: [setItem({ id: "old-01", request: "옛 질문" })],
    });
    serveEvaluationSet(BASE, old);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");

    await user.selectOptions(screen.getByRole("combobox", { name: "판" }), "2");
    await screen.findByText("옛 판이라 고칠 수 없다");
    expect(rows()[0]?.[1]).toBe("옛 질문");
    expect(screen.queryByRole("button", { name: /로 저장$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "항목 추가" })).toBeNull();
    expect(screen.getByText(/고친 것은 남아 있고/)).toBeDefined();

    await user.click(screen.getByRole("button", { name: "고치던 판 보기" }));

    await waitFor(() => {
      expect(screen.queryByText("옛 판이라 고칠 수 없다")).toBeNull();
    });
    expect(rows()[0]?.[1]).toBe("고친 질문");
    expect(unsaved(1)).not.toBeNull();
  });
});

describe("저장 실패", () => {
  test("먼저 저장한 사람이 있다는 409 의 글을 보이고 고친 것을 남긴다", async () => {
    serveEvaluationSet(BASE);
    const message = "다른 사람이 먼저 저장해 최신 판이 4다. 고친 것을 옮겨 적은 뒤 다시 저장한다";
    const server = serveSetSave(() =>
      HttpResponse.json(envelope("conflict", message), { status: 409 }),
    );
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    const later = serveEvaluationSet(
      setVersion({ version: 4, latest_version: 4, items: BASE.items }),
    );

    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 세트를 저장하지 못했다");
    expect(alert.textContent).toContain(message);
    await waitFor(() => {
      expect(later.reads).toEqual([null]);
    });
    expect(server.saves).toHaveLength(1);
    expect(rows()[0]?.[1]).toBe("고친 질문");
    expect(unsaved(1)).not.toBeNull();

    // 다시 저장해도 고치기 시작한 때의 바탕을 보낸다.
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));
    await waitFor(() => {
      expect(server.saves).toHaveLength(2);
    });
    expect(server.saves[1]?.base_version).toBe(3);
  });

  test("422 의 글을 어느 항목의 어느 칸인지와 함께 보이고 고친 것을 남긴다", async () => {
    serveEvaluationSet(BASE);
    serveSetSave(() =>
      HttpResponse.json(
        {
          ...envelope("invalid_request", "요청의 형식이 올바르지 않다"),
          violations: [
            { field: "body.items.1.request", message: "String should have at least 1 character" },
            { field: "body.items.2", message: "평가 검사가 하나도 없다" },
            {
              field: "body.settings.reading.tool",
              message: "읽는 법을 적으면 꼭 있어야 하는 칸이다",
            },
          ],
        },
        { status: 422 },
      ),
    );
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");

    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("요청의 형식이 올바르지 않다");
    expect(
      within(alert)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "항목 priv-02의 요청: String should have at least 1 character",
      "항목 priv-03: 평가 검사가 하나도 없다",
      "읽는 법의 검색 도구: 읽는 법을 적으면 꼭 있어야 하는 칸이다",
    ]);
    expect(rows()[0]?.[1]).toBe("고친 질문");
  });
});

describe("설정 고치기", () => {
  test("이름만 고치면 저장 단추가 바뀌고 판이 그대로라고 적는다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave(undefined, BASE);
    const user = await open("?view=settings");
    expect(screen.getByRole("button", { name: "판 4로 저장" })).toHaveProperty("disabled", true);

    const name = screen.getByRole("textbox", { name: "이름" });
    await user.clear(name);
    await user.type(name, "새 이름");

    expect(screen.getByText(/이름만 바꾸면 판은 그대로다/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]).toEqual({
      base_version: 3,
      base_name: "공개 문서 질문",
      name: "새 이름",
      settings: BASE.settings,
      items: BASE.items,
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "취소" })).toBeNull();
    });
    // 판이 그대로라 다음에 고치면 판 4 가 생긴다.
    expect(screen.getByRole("button", { name: "판 4로 저장" })).toBeDefined();
  });

  test("이름의 양끝에 공백만 넣으면 고친 것이 아니고, 칸에는 적은 대로 남는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open("?view=settings");

    await user.type(screen.getByRole("textbox", { name: "이름" }), " ");

    expect(screen.getByRole("textbox", { name: "이름" })).toHaveProperty(
      "value",
      "공개 문서 질문 ",
    );
    expect(screen.getByRole("button", { name: "판 4로 저장" })).toHaveProperty("disabled", true);
    expect(screen.queryByRole("button", { name: "취소" })).toBeNull();
    await user.click(screen.getByRole("link", { name: "평가 세트" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(reached).toEqual(["/evals?tab=sets"]);
  });

  test("읽는 법과 판정 지시문을 고쳐 항목과 한 번에 저장한다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave();
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    await user.click(screen.getByRole("button", { name: "설정" }));

    await user.type(screen.getByRole("textbox", { name: "검색 도구" }), "search");
    await user.type(screen.getByRole("textbox", { name: "문서 이름이 든 칸" }), "key");
    await user.type(screen.getByRole("textbox", { name: "본문이 든 칸" }), "text");
    await user.type(screen.getByRole("textbox", { name: "제목이 든 칸" }), "title");
    await user.type(screen.getByRole("textbox", { name: "갱신일이 든 칸" }), "updated_at");
    await user.type(screen.getByRole("textbox", { name: "답의 출처 줄 모양" }), "{{번호}. {{제목}");
    await user.type(screen.getByRole("textbox", { name: /^판정 지시문/ }), "요지와 다르면 틀렸다.");
    expect(screen.getByText(/저장하면 판 4가 생기고/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));

    await waitFor(() => {
      expect(server.saves).toHaveLength(1);
    });
    expect(server.saves[0]?.settings).toEqual({
      reading: {
        tool: "search",
        document: "key",
        text: "text",
        title: "title",
        updated_at: "updated_at",
        source_line: "{번호}. {제목}",
      },
      judging_instructions: "요지와 다르면 틀렸다.",
    });
    expect(server.saves[0]?.items[0]).toMatchObject({ request: "고친 질문" });
  });

  test("지시문이 비었을 때 읽는 법에 맞는 제품의 기본 글을 보고, 응답의 모양은 제품이 붙인다고 적는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open("?view=settings");

    expect(screen.getByText(/응답의 모양은 제품이 뒤에 붙인다/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "기본 지시문 보기" }));
    expect(screen.getByText("없는 기본")).toBeDefined();

    await user.type(screen.getByRole("textbox", { name: "검색 도구" }), "search");
    expect(screen.getByText("읽는 법이 있는 기본")).toBeDefined();
    expect(screen.queryByText("없는 기본")).toBeNull();

    await user.click(screen.getByRole("button", { name: "기본 지시문 닫기" }));
    expect(screen.queryByText("읽는 법이 있는 기본")).toBeNull();
  });

  test("취소는 설정과 이름의 고침만 버리고 항목으로 돌아간다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.type(screen.getByRole("textbox", { name: "이름" }), " 고침");

    await user.click(screen.getByRole("button", { name: "취소" }));

    expect(rows()[0]?.[1]).toBe("고친 질문");
    expect(unsaved(1)).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "설정" }));
    expect(screen.getByRole("textbox", { name: "이름" })).toHaveProperty("value", "공개 문서 질문");
  });
});

describe("저장하지 않고 떠날 때", () => {
  const backLink = () => screen.getByRole("link", { name: "평가 세트" });
  const leaveDialog = () => screen.queryByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });

  test("고친 것이 없으면 묻지 않고, 브라우저의 닫기도 막지 않는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();

    await user.click(backLink());
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);

    expect(leaveDialog()).toBeNull();
    expect(reached).toEqual(["/evals?tab=sets"]);
    expect(event.defaultPrevented).toBe(false);
  });

  test("머무르면 고친 것이 남고, 버리고 떠나면 그 링크로 간다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    await rowAction(user, "priv-02", "삭제");

    await user.click(backLink());
    const box = screen.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
    expect(box.textContent).toContain("고친 항목 2개를 저장하지 않았다");
    await user.click(within(box).getByRole("button", { name: "머무르기" }));
    expect(leaveDialog()).toBeNull();
    expect(reached).toEqual([]);
    expect(rows()[0]?.[1]).toBe("고친 질문");

    await user.click(backLink());
    await user.click(screen.getByRole("button", { name: "버리고 떠나기" }));
    expect(reached).toEqual(["/evals?tab=sets"]);
  });

  test("설정만 고쳤으면 설정이라고 묻고, 브라우저의 닫기도 막는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open("?view=settings");
    await user.type(screen.getByRole("textbox", { name: /^판정 지시문/ }), "글");

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    await user.click(screen.getByRole("link", { name: "평가" }));
    expect(leaveDialog()?.textContent).toContain("고친 설정을 저장하지 않았다");
  });
});

describe("평가 관리 권한이 없으면", () => {
  test("고치는 단추가 없고 질문은 글이며 설정은 읽기만 한다", async () => {
    permissions.manage = false;
    serveEvaluationSet(BASE);
    const user = await open();

    expect(screen.queryByRole("button", { name: "항목 추가" })).toBeNull();
    expect(screen.queryByRole("button", { name: /항목의 동작$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "첫 질문" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "설정" }));

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /저장$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "취소" })).toBeNull();
    expect(screen.getByText("비어 있어 기본 지시문을 쓴다.")).toBeDefined();
  });
});

describe("저장과 읽기가 가는 동안", () => {
  const OTHERS = setVersion({
    version: 4,
    latest_version: 4,
    items: [setItem({ id: "other-01", request: "다른 사람의 질문" })],
    versions: [1, 2, 3, 4].map((version) => ({
      version,
      saved_at: "2026-12-20T15:12:00Z",
      saved_by: "lee.dev",
      item_count: 1,
      criterion_count: 1,
    })),
  });

  /** 여는 쪽이 `open` 을 부를 때까지 응답을 붙든다. */
  function gate(): { readonly passed: Promise<void>; readonly open: () => void } {
    const hold: { open: () => void } = { open: () => undefined };
    const passed = new Promise<void>((resolve) => {
      hold.open = resolve;
    });
    return {
      passed,
      open: () => {
        hold.open();
      },
    };
  }

  test("고친 채 다른 판을 읽어 오는 동안 남이 저장했다고 알리지 않는다", async () => {
    serveEvaluationSet(BASE);
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    const reading = gate();
    network.use(
      http.get(api("/evaluation-sets/:id"), async () => {
        await reading.passed;
        return HttpResponse.json(setVersion({ version: 2, latest_version: 3, items: BASE.items }));
      }),
    );

    await user.selectOptions(screen.getByRole("combobox", { name: "판" }), "2");

    expect(screen.queryByText(/다른 사람이 저장한 판/)).toBeNull();
    reading.open();
    await screen.findByText("옛 판이라 고칠 수 없다");
  });

  test("내 저장이 성공하는 동안 남이 저장했다는 경고가 서지 않는다", async () => {
    serveEvaluationSet(BASE);
    serveSetSave();
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");
    const seen: string[] = [];
    const watcher = new MutationObserver(() => {
      seen.push(document.body.textContent);
    });
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true });

    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));
    await waitFor(() => {
      expect(unsaved(1)).toBeNull();
    });
    watcher.disconnect();

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((text) => text.includes("다른 사람이 판 4를 저장했다"))).toHaveLength(0);
  });

  test("저장이 가는 중에 떠나려 하면 저장됐는지 알 수 없다고 묻는다", async () => {
    serveEvaluationSet(BASE);
    const saving = gate();
    network.use(
      http.put(api("/evaluation-sets/:id"), async () => {
        await saving.passed;
        return HttpResponse.json(setVersion({ version: 4, latest_version: 4, items: BASE.items }));
      }),
    );
    const user = await open();
    await editRequest(user, "priv-01", "고친 질문");

    await user.click(screen.getByRole("button", { name: "판 4로 저장" }));
    await user.click(screen.getByRole("link", { name: "평가 세트" }));

    const box = screen.getByRole("dialog", { name: "저장이 아직 끝나지 않았다" });
    expect(box.textContent).toContain("저장되지 않았으면 고친 것이 사라진다");
    expect(within(box).queryByRole("button", { name: "버리고 떠나기" })).toBeNull();
    await user.click(within(box).getByRole("button", { name: "떠나기" }));
    expect(reached).toEqual(["/evals?tab=sets"]);
    saving.open();
  });

  test("이름의 공백만 남긴 채 남이 새 판을 저장하면 최신 판을 따른다", async () => {
    serveEvaluationSet(BASE);
    const server = serveSetSave();
    const user = await open("?view=settings");
    await user.type(screen.getByRole("textbox", { name: "이름" }), " ");

    serveEvaluationSet(OTHERS);
    await user.click(screen.getByRole("button", { name: "새로 고침" }));
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "판" })).toHaveProperty("value", "4");
    });
    expect(screen.queryByText("다른 사람이 판 4를 저장했다")).toBeNull();

    await user.click(screen.getByRole("button", { name: "항목 보기" }));
    await editRequest(user, "other-01", "고친 질문");
    await user.click(screen.getByRole("button", { name: "판 5로 저장" }));
    await waitFor(() => {
      expect(server.saves[0]?.base_version).toBe(4);
    });
  });
});
