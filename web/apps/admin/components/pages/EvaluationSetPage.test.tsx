// 평가 세트 하나의 화면(answer-eval 티켓 17, 그림 set-detail·set-old): 항목(요청, 유형, 검사)과 설정 읽기, 옛 판, 실패. 주
// 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다. 서버의 UTC 시각은 이 파일의 시간대(America/New_York)로 5시간 늦게
// 적힌다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { SET_ID, serveEvaluationSet, setItem, setVersion } from "../../testing/evaluationSets";
import { signedIn } from "../../testing/session";
import { EvaluationSetPage } from "./EvaluationSetPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

beforeEach(() => {
  permissions.manage = true;
});

function open(search = ""): void {
  signedIn();
  history.replaceState(null, "", `/evals/sets/${SET_ID}${search}`);
  renderPage(<EvaluationSetPage setId={SET_ID} />);
}

async function itemTable(): Promise<HTMLElement> {
  return screen.findByRole("table", { name: "항목" });
}

/** 표의 줄마다의 칸 글. 머리 줄은 뺀다. */
function cells(table: HTMLElement): (string | null)[][] {
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => Array.from(row.children, (cell) => cell.textContent));
}

const OLD = setVersion({
  version: 2,
  latest_version: 3,
  saved_at: "2026-12-19T14:30:00Z",
  items: [setItem({ id: "old-01", request: "옛 질문" })],
});

describe("항목", () => {
  test("이름과 수와 마지막 저장을 머리에 적고 항목마다 번호와 요청과 유형과 검사를 보인다", async () => {
    serveEvaluationSet(
      setVersion({
        items: [
          setItem({
            id: "priv-01",
            request: "첫 질문",
            type: "개인정보",
            evidence: [{ document: "a.docx", passage: "구절" }],
          }),
          setItem({
            id: "hello-01",
            request: "안녕하세요",
            type: null,
            criterion: null,
            tools: { required: [], forbidden: ["search"] },
            phrases: { required: [], forbidden: ["없습니다"] },
          }),
        ],
      }),
    );
    open();

    expect(await screen.findByRole("heading", { level: 1, name: "공개 문서 질문" })).toBeDefined();
    expect(
      screen.getByText("항목 2개, 판정 기준 1개. 2026-12-20 10:12에 kim.dev가 판 3으로 저장했다."),
    ).toBeDefined();
    expect(cells(await itemTable())).toEqual([
      ["priv-01", "첫 질문", "개인정보", "문서 근거, 판정 기준", ""],
      ["hello-01", "안녕하세요", "없음", "도구 호출, 답의 글귀", ""],
    ]);
  });

  test("평가 세트 탭으로 돌아가는 링크가 있다", async () => {
    serveEvaluationSet(setVersion());
    open();
    await itemTable();

    expect(screen.getByRole("link", { name: "평가 세트" }).getAttribute("href")).toBe(
      "/evals?tab=sets",
    );
    expect(screen.getByRole("link", { name: "평가" }).getAttribute("aria-current")).toBe("page");
  });

  test("항목이 많으면 50개씩 보이고 더 보기로 마저 본다", async () => {
    serveEvaluationSet(
      setVersion({
        items: Array.from({ length: 60 }, (_, n) => setItem({ id: `item-${String(n)}` })),
      }),
    );
    open();
    expect(cells(await itemTable())).toHaveLength(50);

    await userEvent.setup().click(screen.getByRole("button", { name: "더 보기" }));

    expect(cells(await itemTable())).toHaveLength(60);
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });

  test("항목이 없는 판은 항목이 없다고 적는다", async () => {
    serveEvaluationSet(setVersion({ items: [] }));
    open();

    expect(await screen.findByText("항목이 없다")).toBeDefined();
    expect(screen.queryByRole("table", { name: "항목" })).toBeNull();
  });
});

// 읽기만 하는 설정은 '평가 관리' 권한이 없는 계정과 옛 판이 본다. 고치는 설정은 `EvaluationSetPage.edit.test.tsx` 가 본다.
describe("설정 읽기", () => {
  beforeEach(() => {
    permissions.manage = false;
  });

  test("설정 단추를 누르면 읽는 법의 칸과 판정 지시문을 읽는다", async () => {
    serveEvaluationSet(
      setVersion({
        settings: {
          reading: {
            tool: "search",
            document: "key",
            text: "text",
            title: "title",
            updated_at: "updated_at",
            source_line: "{번호}. {제목}",
          },
          judging_instructions: "요지와 다르면 틀렸다.\n짧아도 된다.",
        },
      }),
    );
    open();
    await itemTable();

    await userEvent.setup().click(screen.getByRole("button", { name: "설정" }));

    expect(await screen.findByRole("heading", { level: 1, name: "평가 세트 설정" })).toBeDefined();
    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    expect(terms).toEqual([
      "검색 도구",
      "문서 이름이 든 칸",
      "본문이 든 칸",
      "제목이 든 칸",
      "갱신일이 든 칸",
      "답의 출처 줄 모양",
    ]);
    expect(screen.getAllByRole("definition").map((definition) => definition.textContent)).toEqual([
      "search",
      "key",
      "text",
      "title",
      "updated_at",
      "{번호}. {제목}",
    ]);
    expect(screen.getByText(/요지와 다르면 틀렸다/)).toBeDefined();
    expect(location.search).toBe("?view=settings");
    expect(screen.queryByRole("table", { name: "항목" })).toBeNull();
  });

  test("읽는 법과 지시문이 비었으면 그렇게 적고, 항목 보기로 돌아온다", async () => {
    serveEvaluationSet(setVersion());
    open("?view=settings");

    expect(await screen.findByText("읽는 법이 비어 있다.")).toBeDefined();
    expect(screen.getByText("비어 있어 기본 지시문을 쓴다.")).toBeDefined();

    await userEvent.setup().click(screen.getByRole("button", { name: "항목 보기" }));

    expect(await itemTable()).toBeDefined();
    expect(location.search).toBe("");
  });
});

describe("옛 판", () => {
  test("주소의 판을 읽고 고칠 수 없다고 알리며 최신 판으로 가는 길을 둔다", async () => {
    const server = serveEvaluationSet(setVersion(), OLD);
    open("?version=2");

    expect(await screen.findByText("옛 판이라 고칠 수 없다")).toBeDefined();
    expect(cells(await itemTable())[0]?.[0]).toBe("old-01");
    expect(screen.getByRole("button", { name: "설정 보기" })).toBeDefined();
    expect(server.reads).toEqual(["2"]);

    await userEvent.setup().click(screen.getByRole("button", { name: "최신 판 보기" }));

    await waitFor(() => {
      expect(screen.queryByText("옛 판이라 고칠 수 없다")).toBeNull();
    });
    expect(location.search).toBe("");
    expect(server.reads).toEqual(["2", null]);
  });

  test("판을 고르는 칸은 최신 판부터 늘어놓고 고른 판을 읽는다", async () => {
    const server = serveEvaluationSet(setVersion(), OLD);
    open();
    await itemTable();
    const select = screen.getByRole("combobox", { name: "판" });
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["판 3(최신)", "판 2", "판 1"]);
    expect(select).toHaveProperty("value", "3");

    await userEvent.setup().selectOptions(select, "2");

    expect(await screen.findByText("옛 판이라 고칠 수 없다")).toBeDefined();
    expect(location.search).toBe("?version=2");
    expect(server.reads).toEqual([null, "2"]);
  });

  test("수가 아닌 판은 최신 판으로 읽는다", async () => {
    const server = serveEvaluationSet(setVersion());
    open("?version=abc");
    await itemTable();

    expect(server.reads).toEqual([null]);
  });
});

describe("실패", () => {
  test("없는 세트는 서버의 글과 함께 읽지 못했다고 알린다", async () => {
    serveEvaluationSet();
    open();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 세트를 읽지 못했다");
    expect(alert.textContent).toContain("평가 세트가 없다");
  });

  test("다시 읽다 실패하면 이미 보인 것을 지우고 실패만 보인다", async () => {
    serveEvaluationSet(setVersion());
    open();
    await itemTable();
    network.use(
      http.get(api("/evaluation-sets/:id"), () =>
        HttpResponse.json(envelope("internal_error", "서버 안의 오류다"), { status: 500 }),
      ),
    );

    await userEvent.setup().click(screen.getByRole("button", { name: "새로 고침" }));

    expect((await screen.findByRole("alert")).textContent).toContain("서버 안의 오류다");
    expect(screen.queryByRole("table", { name: "항목" })).toBeNull();
  });
});
