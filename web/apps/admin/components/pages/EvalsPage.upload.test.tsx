// 평가 첫 화면의 파일 올리기(answer-eval 티켓 17, 명세 "파일을 올리는 길"): 보내기 전에 막는 것, 검사의 미리 보기와 틀린 줄,
// 새 세트 만들기와 있는 세트의 새 판 저장, 409 둘과 413, 권한. 목록은 `EvalsPage.test.tsx` 가 본다. 주 이음매다. 화면을 그려
// 보고 HTTP 만 MSW 가 받는다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { evaluationSet, serveEvaluations } from "../../testing/evaluations";
import { checkedFile, SET_ID, serveSetFile, setItem } from "../../testing/evaluationSets";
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

const FILE_TEXT = '{"id":"priv-01","request":"질문","criterion":"요지"}\n';

function jsonl(text: string = FILE_TEXT, name = "public-docs.jsonl"): File {
  return new File([text], name);
}

/** 평가 세트 탭을 열고 "파일 올리기"를 눌러 창을 연다. */
async function openDialog(): Promise<{ readonly user: UserEvent; readonly dialog: HTMLElement }> {
  signedIn();
  history.replaceState(null, "", "/evals?tab=sets");
  renderPage(<EvalsPage />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "파일 올리기" }));
  return { user, dialog: screen.getByRole("dialog", { name: "파일 올리기" }) };
}

/** 시험이 손으로 여는 문. 가짜 서버의 답을 원하는 때에 보낸다. */
function deferred(): { readonly opened: Promise<void>; readonly open: () => void } {
  let open: () => void = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

/** 문이 열린 뒤의 답이 화면에 닿을 틈을 준다. */
function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

async function choose(user: UserEvent, file: File): Promise<void> {
  await user.upload(screen.getByLabelText("평가 세트 파일"), file);
}

function saveButton(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("button", { name: /저장$/ });
}

describe("올리기 단추", () => {
  test("평가 세트가 없는 빈 화면에서도 파일을 올릴 수 있다", async () => {
    serveEvaluations({ evaluations: [], sets: [] });
    signedIn();
    renderPage(<EvalsPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "파일 올리기" }));

    expect(screen.getByRole("dialog", { name: "파일 올리기" })).toBeDefined();
  });

  test("평가 관리 권한이 없으면 올리기 단추가 없다", async () => {
    permissions.manage = false;
    serveEvaluations();
    signedIn();
    history.replaceState(null, "", "/evals?tab=sets");
    renderPage(<EvalsPage />);
    await screen.findByRole("table", { name: "평가 세트" });

    expect(screen.queryByRole("button", { name: "파일 올리기" })).toBeNull();
  });

  test("권한이 없으면 빈 화면에도 올리기 단추가 없다", async () => {
    permissions.manage = false;
    serveEvaluations({ evaluations: [], sets: [] });
    signedIn();
    renderPage(<EvalsPage />);
    await screen.findByRole("heading", { name: "평가 세트가 없다" });

    expect(screen.queryByRole("button", { name: "파일 올리기" })).toBeNull();
  });

  test("평가 세트 줄의 이름은 그 세트의 화면으로 가는 링크다", async () => {
    serveEvaluations();
    signedIn();
    history.replaceState(null, "", "/evals?tab=sets");
    renderPage(<EvalsPage />);
    const table = await screen.findByRole("table", { name: "평가 세트" });

    expect(within(table).getByRole("link", { name: "공개 문서 질문" }).getAttribute("href")).toBe(
      `/evals/sets/${SET_ID}`,
    );
  });
});

describe("보내기 전에 알리는 것", () => {
  test("UTF-8 이 아닌 파일은 보내지 않고 알린다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await choose(user, new File([new Uint8Array([0xb0, 0xa1, 0x0a])], "euc-kr.jsonl"));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "UTF-8로 저장한 파일이 아니다. 편집기에서 UTF-8로 다시 저장한다",
    );
    expect(server.checks).toEqual([]);
    expect(saveButton(dialog)).toHaveProperty("disabled", true);
  });

  test("500,000바이트를 넘는 파일은 보내지 않고 알린다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await choose(user, jsonl("a".repeat(500_001)));

    expect((await within(dialog).findByRole("alert")).textContent).toContain("500,000바이트");
    expect(server.checks).toEqual([]);
    expect(saveButton(dialog)).toHaveProperty("disabled", true);
  });

  test("꼭 500,000바이트인 파일은 보낸다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user } = await openDialog();

    await choose(user, jsonl("a".repeat(500_000)));

    await waitFor(() => {
      expect(server.checks.length).toBe(1);
    });
  });
});

describe("미리 보기", () => {
  test("고른 파일의 글을 검사에 보내고 수와 앞의 항목 셋과 설정의 출처를 보인다", async () => {
    serveEvaluations();
    const server = serveSetFile(() =>
      checkedFile({
        items: [1, 2, 3, 4].map((n) =>
          setItem({ id: `priv-0${String(n)}`, request: `${String(n)}번 질문` }),
        ),
      }),
    );
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect(await within(dialog).findByText(/항목 4개, 판정 기준 4개/)).toBeDefined();
    expect(within(dialog).getByText(/앞의 3개만 보인다/)).toBeDefined();
    const table = within(dialog).getByRole("table", { name: "파일의 앞 항목" });
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((cell) => cell.textContent),
    ).toEqual(["priv-01", "priv-02", "priv-03"]);
    expect(table.textContent).toContain("1번 질문");
    expect(table.textContent).toContain("개인정보");
    expect(within(dialog).getByText("public-docs.jsonl")).toBeDefined();
    expect(server.checks).toEqual([{ set_id: null, text: FILE_TEXT }]);
  });

  test("새 평가 세트에 설정 줄이 없으면 설정이 비어 있다고 적는다", async () => {
    serveEvaluations();
    serveSetFile();
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect(
      await within(dialog).findByText(
        "읽는 법과 판정 지시문이 비어 있다. 저장한 뒤 설정에서 적는다.",
      ),
    ).toBeDefined();
  });

  test("있는 세트에 설정 줄이 없으면 앞 판의 것을 쓴다고 적고 그 세트를 바탕으로 검사한다", async () => {
    serveEvaluations();
    const server = serveSetFile((body) =>
      checkedFile({ settings_from: body.set_id === null ? "none" : "previous" }),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await within(dialog).findByText(/비어 있다/);

    await user.selectOptions(within(dialog).getByLabelText("어디에 넣을까"), SET_ID);

    expect(
      await within(dialog).findByText("읽는 법과 판정 지시문은 판 3의 것을 그대로 쓴다."),
    ).toBeDefined();
    expect(server.checks.at(-1)).toEqual({ set_id: SET_ID, text: FILE_TEXT });
    expect(saveButton(dialog).textContent).toBe("판 4로 저장");
  });

  test("파일에 설정 줄이 있으면 파일의 것을 쓴다고 적는다", async () => {
    serveEvaluations();
    serveSetFile(() => checkedFile({ settings_from: "file" }));
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect(
      await within(dialog).findByText("읽는 법과 판정 지시문은 파일에 적힌 것을 쓴다."),
    ).toBeDefined();
  });

  test("늦게 온 앞 검사의 답은 화면을 덮지 않는다", async () => {
    serveEvaluations();
    const gate = deferred();
    let answered = false;
    network.use(
      http.post(api("/evaluation-sets/check"), async ({ request }) => {
        const toExisting = (await request.text()).includes(SET_ID);
        if (!toExisting) {
          // 새 세트를 바탕으로 한 첫 답은 문이 열릴 때까지 잡아 둔다
          await gate.opened;
          answered = true;
        }
        return HttpResponse.json(checkedFile({ settings_from: toExisting ? "previous" : "none" }));
      }),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await user.selectOptions(within(dialog).getByLabelText("어디에 넣을까"), SET_ID);
    await within(dialog).findByText(/판 3의 것을 그대로 쓴다/);

    gate.open();
    await waitFor(() => {
      expect(answered).toBe(true);
    });
    await settled();

    expect(within(dialog).queryByText(/비어 있다/)).toBeNull();
    expect(within(dialog).getByText(/판 3의 것을 그대로 쓴다/)).toBeDefined();
  });

  test("틀린 줄이 있으면 줄과 칸과 까닭과 모두 몇 개인지를 보이고 저장할 수 없다", async () => {
    serveEvaluations();
    serveSetFile(() =>
      checkedFile({
        problem_count: 4,
        problems: [
          { line: 12, field: "criterion", reason: "1자 이상의 글이어야 한다" },
          { line: 48, field: "id", reason: "3번 줄과 항목 번호가 같다" },
          { line: 131, field: "evidence.0.document", reason: "1자 이상의 글이어야 한다" },
          { line: null, field: "settings.reading", reason: "읽는 법이 비어 있다" },
        ],
      }),
    );
    const { user, dialog } = await openDialog();
    // 새 세트면 이름이 비어 단추가 막혀 있다. 있는 세트를 골라, 틀린 줄만이 저장을 막는지 본다
    await user.selectOptions(within(dialog).getByLabelText("어디에 넣을까"), SET_ID);

    await choose(user, jsonl());

    const table = await within(dialog).findByRole("table", { name: "틀린 줄" });
    const rows = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) => Array.from(row.children, (cell) => cell.textContent));
    expect(rows).toEqual([
      ["12", "판정 기준", "1자 이상의 글이어야 한다"],
      ["48", "항목 번호", "3번 줄과 항목 번호가 같다"],
      ["131", "문서 근거 1의 문서 이름", "1자 이상의 글이어야 한다"],
      ["전체", "읽는 법", "읽는 법이 비어 있다"],
    ]);
    const alert = within(dialog).getByRole("alert");
    expect(alert.textContent).toContain("틀린 줄이 4개 있다");
    expect(saveButton(dialog)).toHaveProperty("disabled", true);
  });

  test("틀린 줄이 백 개를 넘으면 앞의 것만 보인다고 적는다", async () => {
    serveEvaluations();
    serveSetFile(() =>
      checkedFile({
        problem_count: 250,
        problems: [{ line: 1, field: null, reason: "JSON 객체가 아니다" }],
      }),
    );
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect(await within(dialog).findByText("앞의 1개만 보인다.")).toBeDefined();
    expect(within(dialog).getByRole("alert").textContent).toContain("틀린 줄이 250개 있다");
  });

  test("앞단이 본문이 크다고 거절하면 파일을 보내지 못했다고 알린다", async () => {
    serveEvaluations();
    network.use(
      http.post(
        api("/evaluation-sets/check"),
        () => new HttpResponse("<html>413 Request Entity Too Large</html>", { status: 413 }),
      ),
    );
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "파일을 보내지 못했다",
    );
    expect(saveButton(dialog)).toHaveProperty("disabled", true);
    expect(within(dialog).getByText("public-docs.jsonl")).toBeDefined();
  });

  test("검사가 크기의 상한으로 거절하면 그 까닭을 보인다", async () => {
    serveEvaluations();
    network.use(
      http.post(api("/evaluation-sets/check"), () =>
        HttpResponse.json(
          {
            ...envelope("invalid_request", "요청이 올바르지 않다"),
            violations: [{ field: "body.text", message: "항목은 1,000개까지다" }],
          },
          { status: 422 },
        ),
      ),
    );
    const { user, dialog } = await openDialog();

    await choose(user, jsonl());

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "항목은 1,000개까지다",
    );
  });
});

describe("저장", () => {
  test("새 평가 세트는 이름을 적어야 저장되고 읽어 낸 항목과 설정을 만들기로 보낸다", async () => {
    serveEvaluations();
    const checked = checkedFile();
    const server = serveSetFile(() => checked);
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await within(dialog).findByText(/항목 1개/);
    expect(saveButton(dialog)).toHaveProperty("disabled", true);

    await user.type(within(dialog).getByLabelText("이름"), "새 세트 ");
    await user.click(saveButton(dialog));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.creates).toEqual([
      { name: "새 세트", settings: checked.settings, items: checked.items },
    ]);
  });

  test("저장한 뒤에는 평가 세트 탭에 있고 목록을 다시 읽는다", async () => {
    const lists = serveEvaluations({ evaluations: [], sets: [] });
    serveSetFile();
    signedIn();
    renderPage(<EvalsPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "파일 올리기" }));
    const dialog = screen.getByRole("dialog", { name: "파일 올리기" });
    await choose(user, jsonl());
    await within(dialog).findByText(/항목 1개/);
    lists.sets = [evaluationSet({ name: "새 세트" })];

    await user.type(within(dialog).getByLabelText("이름"), "새 세트");
    await user.click(saveButton(dialog));

    const tab = await screen.findByRole("tab", { name: "평가 세트 1" });
    expect(tab).toHaveProperty("ariaSelected", "true");
    expect(location.search).toBe("?tab=sets");
  });

  test("있는 세트의 새 판은 바탕 판과 바탕 이름을 함께 보낸다", async () => {
    serveEvaluations();
    const checked = checkedFile({ settings_from: "previous" });
    const server = serveSetFile(() => checked);
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await user.selectOptions(within(dialog).getByLabelText("어디에 넣을까"), SET_ID);
    await within(dialog).findByText(/판 3의 것/);

    await user.click(saveButton(dialog));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.saves).toEqual([
      {
        id: SET_ID,
        body: {
          base_version: 3,
          base_name: "공개 문서 질문",
          name: "공개 문서 질문",
          settings: checked.settings,
          items: checked.items,
        },
      },
    ]);
  });

  test("먼저 저장한 사람이 있으면 까닭이 보이고 파일은 남으며, 최신 판을 바탕으로 다시 저장할 수 있다", async () => {
    const lists = serveEvaluations();
    const server = serveSetFile(() => checkedFile({ settings_from: "previous" }));
    network.use(
      http.put(
        api("/evaluation-sets/:id"),
        () => {
          lists.sets = [evaluationSet({ version: 5 })];
          return HttpResponse.json(envelope("conflict", "다른 사람이 먼저 저장해 최신 판이 5다."), {
            status: 409,
          });
        },
        { once: true },
      ),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await user.selectOptions(within(dialog).getByLabelText("어디에 넣을까"), SET_ID);
    await within(dialog).findByText(/판 3의 것/);

    await user.click(saveButton(dialog));

    expect(await within(dialog).findByText("다른 사람이 먼저 저장해 최신 판이 5다.")).toBeDefined();
    expect(within(dialog).getByText("public-docs.jsonl")).toBeDefined();
    expect(
      await within(dialog).findByText("읽는 법과 판정 지시문은 판 5의 것을 그대로 쓴다."),
    ).toBeDefined();
    expect(saveButton(dialog).textContent).toBe("판 6으로 저장");

    await user.click(saveButton(dialog));
    await waitFor(() => {
      expect(server.saves.map((save) => save.body.base_version)).toEqual([5]);
    });
  });

  test("고른 세트가 그사이 지워지면 그렇게 알리고, 넣을 곳을 다시 골라야 저장할 수 있다", async () => {
    const lists = serveEvaluations();
    const server = serveSetFile();
    network.use(
      http.put(api("/evaluation-sets/:id"), () => {
        lists.sets = [];
        return HttpResponse.json(envelope("not_found", "그런 평가 세트가 없다"), { status: 404 });
      }),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    const target = within(dialog).getByLabelText("어디에 넣을까");
    await user.selectOptions(target, SET_ID);
    await within(dialog).findByText(/항목 1개/);

    await user.click(saveButton(dialog));

    expect(await within(dialog).findByText("고른 평가 세트가 없다")).toBeDefined();
    expect(target).toHaveProperty("value", SET_ID);
    expect(saveButton(dialog)).toHaveProperty("disabled", true);
    // 지워진 세트를 두고 한 검사의 미리 보기("앞 판의 것을 쓴다")는 남기지 않는다.
    expect(within(dialog).queryByRole("region", { name: "미리 보기" })).toBeNull();

    await user.selectOptions(target, "새 평가 세트");
    await within(dialog).findByText(/항목 1개/);
    await user.type(within(dialog).getByLabelText("이름"), "다시 만든 세트");
    await user.click(saveButton(dialog));

    await waitFor(() => {
      expect(server.creates).toHaveLength(1);
    });
  });

  test("저장하는 동안에는 넣을 곳을 바꿀 수 없다", async () => {
    serveEvaluations();
    serveSetFile();
    const gate = deferred();
    network.use(
      http.put(api("/evaluation-sets/:id"), async () => {
        await gate.opened;
        return HttpResponse.json(envelope("conflict", "먼저 저장한 사람이 있다"), { status: 409 });
      }),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    const target = within(dialog).getByLabelText("어디에 넣을까");
    await user.selectOptions(target, SET_ID);
    await within(dialog).findByText(/항목 1개/);

    await user.click(saveButton(dialog));

    expect(target).toHaveProperty("disabled", true);
    gate.open();
    await within(dialog).findByText("먼저 저장한 사람이 있다");
    expect(target).toHaveProperty("disabled", false);
  });

  test("거절된 뒤 목록을 다시 읽다 실패해도 창과 고른 파일이 남는다", async () => {
    serveEvaluations();
    serveSetFile();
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
    await choose(user, jsonl());
    await within(dialog).findByText(/항목 1개/);
    await user.type(within(dialog).getByLabelText("이름"), "공개 문서 질문");

    await user.click(saveButton(dialog));

    expect(await screen.findByText("평가 세트를 읽지 못했다")).toBeDefined();
    expect(screen.getByRole("dialog", { name: "파일 올리기" })).toBeDefined();
    expect(within(dialog).getByText("public-docs.jsonl")).toBeDefined();
    // 창의 거절 글은 목록을 다시 읽은 뒤에 온다. 위의 알림보다 늦게 그려질 수 있어 기다린다.
    expect(await within(dialog).findByText("같은 이름의 평가 세트가 있다")).toBeDefined();
  });

  test("이름이 겹치면 까닭이 보이고 고른 파일과 적은 이름은 남는다", async () => {
    serveEvaluations();
    serveSetFile();
    network.use(
      http.post(api("/evaluation-sets"), () =>
        HttpResponse.json(envelope("conflict", "같은 이름의 평가 세트가 있다"), { status: 409 }),
      ),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await within(dialog).findByText(/항목 1개/);
    await user.type(within(dialog).getByLabelText("이름"), "공개 문서 질문");

    await user.click(saveButton(dialog));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "같은 이름의 평가 세트가 있다",
    );
    expect(within(dialog).getByText("public-docs.jsonl")).toBeDefined();
    expect(within(dialog).getByLabelText("이름")).toHaveProperty("value", "공개 문서 질문");
    expect(saveButton(dialog)).toHaveProperty("disabled", false);
  });

  test("저장할 때 앞단이 본문이 크다고 거절하면 파일을 보내지 못했다고 알린다", async () => {
    serveEvaluations();
    serveSetFile();
    network.use(
      http.post(api("/evaluation-sets"), () => new HttpResponse("too large", { status: 413 })),
    );
    const { user, dialog } = await openDialog();
    await choose(user, jsonl());
    await within(dialog).findByText(/항목 1개/);
    await user.type(within(dialog).getByLabelText("이름"), "새 세트");

    await user.click(saveButton(dialog));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "파일을 보내지 못했다",
    );
  });

  test("취소하면 창이 닫히고 아무것도 저장하지 않는다", async () => {
    serveEvaluations();
    const server = serveSetFile();
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.creates).toEqual([]);
  });
});
