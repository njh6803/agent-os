// 사이트 목록 화면(portal-admin 티켓 06). 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 화면 부품은 표(넓은 폭)와 카드(좁은 폭)를
// 함께 그리고 어느 쪽이 보이는지는 CSS 가 가른다. jsdom 은 CSS 를 풀지 않으므로 줄의 칸은 표 안에서만 읽는다.

import type { components } from "@agent-os/widget-admin-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { SitesPage } from "./SitesPage";

type SiteSummary = components["schemas"]["SiteSummary"];

function site(name: string, rest: Partial<SiteSummary> = {}): SiteSummary {
  return {
    name,
    heading: null,
    agent: "support-bot",
    portal_enabled: false,
    issuer: null,
    assurance: null,
    last_changed_at: null,
    last_changed_by: null,
    portal_openness: null,
    ...rest,
  };
}

/** 위젯 테스트 페이지가 열지 않는 사이트. 까닭을 정하지 않으면 발급자가 사이트 파일에 없다. */
function closed(
  name: string,
  issuer: string,
  reasons: readonly components["schemas"]["ClosedReason"][] = ["issuer_not_in_site_file"],
): SiteSummary {
  return site(name, {
    heading: "파트너 체험",
    portal_enabled: true,
    issuer,
    assurance: "login",
    portal_openness: { state: "closed", reasons: [...reasons] },
  });
}

/** 위젯 관리 서버가 사이트 목록으로 답한다. 호출 횟수를 센다. */
function serveSites(...answers: readonly (readonly SiteSummary[])[]): {
  readonly calls: () => number;
} {
  let calls = 0;
  network.use(
    http.get(operatorPath("/sites"), () => {
      const answer = answers[Math.min(calls, answers.length - 1)];
      calls += 1;
      return HttpResponse.json({ sites: answer });
    }),
  );
  return { calls: () => calls };
}

/** 표의 본문 줄들. 줄마다 칸의 글자를 모은다. */
async function tableRows(): Promise<string[][]> {
  const table = await screen.findByRole("table");
  const body = table.querySelector("tbody");
  if (body === null) {
    throw new Error("표에 본문이 없다");
  }
  return within(body)
    .getAllByRole("row")
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    );
}

/** 브라우저의 시간대로 "YYYY-MM-DD HH:mm" 을 적는다. 화면과 같은 값을 시험 안에서 따로 짓는다. */
function localMinute(iso: string): string {
  const at = new Date(iso);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${String(at.getFullYear())}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`;
}

describe("값이 있을 때", () => {
  test("사이트마다 이름, 위젯 이름, 에이전트, 위젯 테스트 페이지 칸, 마지막으로 바꾼 때와 계정이 한 줄로 서고 차례는 서버가 답한 그대로다", async () => {
    serveSites([
      site("help-center", {
        heading: "고객센터 도우미",
        agent: "support-bot",
        portal_enabled: true,
        assurance: "both",
        last_changed_at: "2026-11-16T10:42:00+09:00",
        last_changed_by: "ops-lead",
      }),
      site("demo", {
        heading: "Agent OS 데모",
        agent: "calc",
        portal_enabled: true,
        assurance: "anonymous",
        last_changed_at: "2026-11-15T18:20:00+09:00",
        last_changed_by: "kim.dev",
      }),
      site("intranet", {
        heading: "사내 도우미",
        agent: "helpdesk",
        portal_enabled: true,
        assurance: "login",
      }),
    ]);

    renderPage(<SitesPage />);

    const rows = await tableRows();
    expect(rows).toEqual([
      [
        "help-center",
        "고객센터 도우미",
        "support-bot",
        "둘 다",
        `${localMinute("2026-11-16T10:42:00+09:00")} ops-lead`,
      ],
      [
        "demo",
        "Agent OS 데모",
        "calc",
        "익명",
        `${localMinute("2026-11-15T18:20:00+09:00")} kim.dev`,
      ],
      ["intranet", "사내 도우미", "helpdesk", "로그인", ""],
    ]);
    const heads = within(screen.getByRole("table")).getAllByRole("columnheader");
    expect(heads.map((head) => head.textContent.trim())).toEqual([
      "사이트 이름",
      "위젯 이름",
      "에이전트",
      "위젯 테스트 페이지",
      "마지막으로 바꾼 때",
    ]);
  });

  test("머리에 제목과 사이트 수가 서고, 사이트 이름은 그 사이트의 화면으로 가는 링크다", async () => {
    serveSites([site("help-center"), site("shop")]);

    renderPage(<SitesPage />);

    const title = await screen.findByRole("heading", { level: 1, name: /^사이트/ });
    expect(title.textContent).toContain("사이트");
    expect(screen.getByText("2")).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "help-center" }).getAttribute("href")).toBe(
      "/sites/help-center",
    );
    expect(within(table).getByRole("link", { name: "shop" }).getAttribute("href")).toBe(
      "/sites/shop",
    );
    expect(screen.getByRole("link", { name: "사이트 등록" }).getAttribute("href")).toBe("/new");
  });

  test("사이트 이름에 주소에서 뜻이 있는 글자가 있어도 링크가 한 조각으로 간다", async () => {
    serveSites([site("a b/c")]);

    renderPage(<SitesPage />);

    const link = await within(await screen.findByRole("table")).findByRole("link", {
      name: "a b/c",
    });
    expect(link.getAttribute("href")).toBe("/sites/a%20b%2Fc");
  });

  test("좁은 폭의 카드도 같은 줄을 담는다", async () => {
    serveSites([
      site("help-center", {
        heading: "고객센터 도우미",
        portal_enabled: true,
        assurance: "login",
        last_changed_at: "2026-11-16T10:42:00+09:00",
        last_changed_by: "ops-lead",
      }),
    ]);

    renderPage(<SitesPage />);

    const list = await screen.findByRole("list", { name: "사이트" });
    const card = within(list).getByRole("listitem");
    expect(within(card).getByRole("link", { name: "help-center" }).getAttribute("href")).toBe(
      "/sites/help-center",
    );
    expect(card.textContent).toContain("고객센터 도우미");
    expect(card.textContent).toContain("support-bot");
    expect(card.textContent).toContain("로그인");
    expect(card.textContent).toContain(`${localMinute("2026-11-16T10:42:00+09:00")} ops-lead`);
  });
});

describe("빈 칸의 표시", () => {
  test("위젯 이름이 비어 있으면 에이전트의 이름을 흐리게 보인다. 값이 있으면 흐리지 않다", async () => {
    serveSites([
      site("plain", { heading: null, agent: "support-bot" }),
      site("named", { heading: "고객센터 도우미", agent: "support-bot" }),
    ]);

    renderPage(<SitesPage />);

    const table = await screen.findByRole("table");
    const plain = within(table).getByRole("row", { name: /plain/ });
    const named = within(table).getByRole("row", { name: /named/ });
    const plainHeading = within(plain).getAllByRole("cell")[1];
    const namedHeading = within(named).getAllByRole("cell")[1];
    expect(plainHeading?.textContent.trim()).toBe("support-bot");
    expect(plainHeading?.className).toContain("text-text-muted");
    expect(namedHeading?.textContent.trim()).toBe("고객센터 도우미");
    expect(namedHeading?.className).not.toContain("text-text-muted");
  });

  test("위젯 이름도 에이전트도 비어 있으면 두 칸이 비어 보인다", async () => {
    serveSites([site("bare", { heading: null, agent: null })]);

    renderPage(<SitesPage />);

    expect(await tableRows()).toEqual([["bare", "", "", "담지 않음", ""]]);
  });

  test("위젯 테스트 페이지에 담지 않은 사이트는 흐린 담지 않음이고 담은 사이트는 신원 확인 방식이다", async () => {
    serveSites([
      site("kept-out", { portal_enabled: false, assurance: null }),
      site("kept-in", { portal_enabled: true, assurance: "anonymous" }),
    ]);

    renderPage(<SitesPage />);

    const table = await screen.findByRole("table");
    const out = within(within(table).getByRole("row", { name: /kept-out/ })).getAllByRole(
      "cell",
    )[3];
    const inn = within(within(table).getByRole("row", { name: /kept-in/ })).getAllByRole("cell")[3];
    expect(out?.textContent.trim()).toBe("담지 않음");
    expect(out?.className).toContain("text-text-muted");
    expect(inn?.textContent.trim()).toBe("익명");
    expect(inn?.className).not.toContain("text-text-muted");
  });

  test("바꾼 기록이 없는 줄은 마지막으로 바꾼 때와 계정 칸이 비어 보인다", async () => {
    serveSites([
      site("recorded", {
        last_changed_at: "2026-11-16T10:42:00+09:00",
        last_changed_by: "ops-lead",
      }),
      site("before-record", { last_changed_at: null, last_changed_by: null }),
    ]);

    renderPage(<SitesPage />);

    const rows = await tableRows();
    expect(rows[0]?.[4]).toBe(`${localMinute("2026-11-16T10:42:00+09:00")} ops-lead`);
    expect(rows[1]?.[4]).toBe("");
  });
});

/** 그 제목을 단 알림(`role="status"`의 상자). 없으면 던진다. */
function alertTitled(title: string): HTMLElement {
  const box = screen.getByText(title).closest("[role='status']");
  if (!(box instanceof HTMLElement)) {
    throw new Error(`알림 "${title}"이 서지 않았다`);
  }
  return box;
}

describe("위젯 테스트 페이지가 열지 않는 사이트", () => {
  const WARNING = "위젯 테스트 페이지가 열지 않는 사이트가 있다";
  const UNKNOWN = "위젯 테스트 페이지가 답하지 않아 사이트가 열리는지 확인하지 못했다.";

  test("닫힌 줄의 위젯 테스트 페이지 칸은 경고 아이콘과 열리지 않음이고, 열린 줄은 신원 확인 방식이다", async () => {
    serveSites([
      closed("partner-trial", "https://partner.example"),
      site("demo", {
        portal_enabled: true,
        issuer: "https://demo.example",
        assurance: "anonymous",
        portal_openness: { state: "open" },
      }),
    ]);

    renderPage(<SitesPage />);

    const table = await screen.findByRole("table");
    const cell = within(within(table).getByRole("row", { name: /partner-trial/ })).getAllByRole(
      "cell",
    )[3];
    const open = within(within(table).getByRole("row", { name: /demo/ })).getAllByRole("cell")[3];
    expect(cell?.textContent.trim()).toBe("열리지 않음");
    expect(cell?.querySelector("svg")).not.toBeNull();
    expect(cell?.querySelector(".text-warning")).not.toBeNull();
    expect(open?.textContent.trim()).toBe("익명");
    expect(open?.querySelector("svg")).toBeNull();
  });

  test("닫힌 사이트가 있으면 표 위에 경고 알림이 서고 사이트마다 한 줄로 발급자와 고치는 법을 적는다", async () => {
    serveSites([
      closed("partner-trial", "https://partner.example"),
      closed("other", "https://other.example"),
      site("shop"),
    ]);

    renderPage(<SitesPage />);

    await screen.findByRole("table");
    const alert = alertTitled(WARNING);
    const lines = within(alert).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent.trim())).toEqual([
      "partner-trial: 발급자 https://partner.example이 사이트 파일에 없다. 사이트 파일에 그 발급자를 더하고 위젯 테스트 페이지를 다시 띄우거나, 이 사이트의 발급자를 고친다.",
      "other: 발급자 https://other.example이 사이트 파일에 없다. 사이트 파일에 그 발급자를 더하고 위젯 테스트 페이지를 다시 띄우거나, 이 사이트의 발급자를 고친다.",
    ]);
    expect(alert.textContent).toContain("다른 사이트는 그대로 열린다.");
    expect(
      alert.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  test("까닭이 여럿이면 까닭마다의 문장을 이어 적는다", async () => {
    serveSites([
      closed("partner-trial", "https://partner.example", ["origin_not_allowed", "key_mismatch"]),
    ]);

    renderPage(<SitesPage />);

    await screen.findByRole("table");
    const line = within(alertTitled(WARNING)).getByRole("listitem").textContent.trim();
    expect(line).toBe(
      "partner-trial: 사이트 파일이 이 사이트에 허용한 출처에 위젯 테스트 페이지의 주소가 없다. 사이트 파일에 그 주소를 더하고 위젯 테스트 페이지를 다시 띄운다. 사이트 파일의 이 사이트 공개 키에 위젯 테스트 페이지의 키가 없다. 사이트 파일에 그 공개 키를 더하고 위젯 테스트 페이지를 다시 띄운다.",
    );
  });

  test("로그인 서버를 고르지 않아 닫힌 사이트는 고칠 자리를 적는다", async () => {
    serveSites([closed("partner-trial", "https://partner.example", ["login_server_missing"])]);

    renderPage(<SitesPage />);

    await screen.findByRole("table");
    const line = within(alertTitled(WARNING)).getByRole("listitem").textContent.trim();
    expect(line).toBe(
      'partner-trial: 이 사이트는 로그인을 받는데 로그인 서버를 고르지 않았다. "위젯 테스트 페이지" 탭의 "로그인 서버"에서 하나를 고른다.',
    );
  });

  test("좁은 폭의 카드도 열리지 않음을 보인다", async () => {
    serveSites([closed("partner-trial", "https://partner.example")]);

    renderPage(<SitesPage />);

    const card = within(await screen.findByRole("list", { name: "사이트" })).getByRole("listitem");
    expect(card.textContent).toContain("열리지 않음");
  });

  test("열리는지 확인하지 못했으면 칸은 신원 확인 방식만 보이고 표 위에 정보 알림 하나만 선다", async () => {
    serveSites([
      site("help-center", {
        portal_enabled: true,
        issuer: "https://help.example",
        assurance: "both",
        portal_openness: { state: "unknown" },
      }),
      site("demo", {
        portal_enabled: true,
        issuer: "https://demo.example",
        assurance: "login",
        portal_openness: { state: "unknown" },
      }),
    ]);

    renderPage(<SitesPage />);

    const rows = await tableRows();
    expect(rows.map((row) => row[3])).toEqual(["둘 다", "로그인"]);
    expect(screen.getAllByText(UNKNOWN)).toHaveLength(1);
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  test("모두 열리거나 담지 않은 사이트뿐이면 알림이 서지 않는다", async () => {
    serveSites([
      site("shop"),
      site("demo", {
        portal_enabled: true,
        issuer: "https://demo.example",
        assurance: "anonymous",
        portal_openness: { state: "open" },
      }),
    ]);

    renderPage(<SitesPage />);

    await screen.findByRole("table");
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(screen.queryByText(UNKNOWN)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("빈 목록", () => {
  test("등록된 사이트가 없다는 글과 사이트 등록 단추가 서고 표는 없다", async () => {
    serveSites([]);

    renderPage(<SitesPage />);

    expect(await screen.findByRole("heading", { name: "등록된 사이트가 없다" })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("0")).toBeTruthy();
    const registers = screen.getAllByRole("link", { name: "사이트 등록" });
    expect(registers.length).toBeGreaterThan(0);
    for (const link of registers) {
      expect(link.getAttribute("href")).toBe("/new");
    }
  });
});

describe("새로 고침", () => {
  test("누르면 목록을 다시 받아 오고 그사이 바뀐 줄이 새 값으로 선다", async () => {
    const sent = serveSites(
      [
        site("help-center", { heading: "고객센터 도우미", agent: "support-bot" }),
        site("demo", { heading: "Agent OS 데모" }),
      ],
      [
        site("help-center", { heading: "고객센터 도우미 2", agent: "calc" }),
        site("demo", { heading: "Agent OS 데모" }),
        site("shop", { heading: "쇼핑 도우미" }),
      ],
    );
    const user = userEvent.setup();
    renderPage(<SitesPage />);
    expect((await tableRows()).map((row) => row[0])).toEqual(["help-center", "demo"]);
    expect(sent.calls()).toBe(1);

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(async () => {
      expect((await tableRows()).map((row) => row[0])).toEqual(["help-center", "demo", "shop"]);
    });
    const rows = await tableRows();
    expect(rows[0]?.[1]).toBe("고객센터 도우미 2");
    expect(rows[0]?.[2]).toBe("calc");
    expect(sent.calls()).toBe(2);
  });

  test("다시 받아 오는 동안 보인 줄을 지우지 않고 단추가 불러오는 중이 된다", async () => {
    let calls = 0;
    network.use(
      http.get(operatorPath("/sites"), async () => {
        calls += 1;
        if (calls > 1) {
          await delay("infinite");
        }
        return HttpResponse.json({ sites: [site("help-center")] });
      }),
    );
    const user = userEvent.setup();
    renderPage(<SitesPage />);
    await tableRows();

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "새로 고침" }).getAttribute("aria-busy")).toBe(
        "true",
      );
    });
    expect((await tableRows()).map((row) => row[0])).toEqual(["help-center"]);
  });
});

describe("읽는 중과 실패", () => {
  test("처음 받아 오는 동안은 진행 표시만 서고 빈 목록이라는 글은 서지 않는다", async () => {
    network.use(
      http.get(operatorPath("/sites"), async () => {
        await delay("infinite");
        return HttpResponse.json({ sites: [] });
      }),
    );

    renderPage(<SitesPage />);

    expect(
      await screen.findByRole("progressbar", { name: "사이트 목록을 불러오는 중" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "등록된 사이트가 없다" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("받아 오지 못하면 서버의 메시지와 추적 식별자를 알리고 빈 목록이라고 하지 않는다", async () => {
    network.use(
      http.get(operatorPath("/sites"), () =>
        HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다", "req-0042"), {
          status: 500,
        }),
      ),
    );

    renderPage(<SitesPage />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("사이트 목록을 읽지 못했다");
    expect(alert.textContent).toContain("서버가 요청을 처리하지 못했다");
    expect(alert.textContent).toContain("req-0042");
    expect(screen.queryByRole("heading", { name: "등록된 사이트가 없다" })).toBeNull();
  });

  test("보인 뒤 다시 읽다 실패하면 옛 줄을 지우고 실패만 보인다", async () => {
    let calls = 0;
    network.use(
      http.get(operatorPath("/sites"), () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json({ sites: [site("help-center")] });
        }
        return HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
          status: 500,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(<SitesPage />);
    await tableRows();

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
