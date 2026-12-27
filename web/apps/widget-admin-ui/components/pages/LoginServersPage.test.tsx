// 로그인 서버의 목록 화면(portal-login-admin 티켓 06). 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 화면 부품은 표(넓은 폭)와
// 카드(좁은 폭)를 함께 그리고 어느 쪽이 보이는지는 CSS 가 가른다. jsdom 은 CSS 를 풀지 않으므로 줄의 칸은 표 안에서만 읽는다.

import type { components } from "@agent-os/widget-admin-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { LoginServersPage } from "./LoginServersPage";

type LoginServer = components["schemas"]["LoginServer"];

function loginServer(name: string, rest: Partial<LoginServer> = {}): LoginServer {
  return {
    name,
    method: "oidc",
    issuer: `https://${name}.example.com`,
    client_id: "agent-os",
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid", "profile"],
    session: "fixed",
    session_minutes: 480,
    logout: "local",
    secret_state: "set",
    sites: [],
    save_number: "1",
    last_changed_at: null,
    last_changed_by: null,
    ...rest,
  };
}

/** 위젯 관리 서버가 로그인 서버 목록으로 답한다. 호출 횟수를 센다. */
function serveLoginServers(...answers: readonly (readonly LoginServer[])[]): {
  readonly calls: () => number;
} {
  let calls = 0;
  network.use(
    http.get(operatorPath("/login-servers"), () => {
      const answer = answers[Math.min(calls, answers.length - 1)];
      calls += 1;
      return HttpResponse.json({ login_servers: answer, addresses: null });
    }),
  );
  return { calls: () => calls };
}

/** 표의 본문 줄들. 줄마다 이름 칸(줄 머리)과 나머지 칸의 글자를 모은다. */
async function tableRows(): Promise<string[][]> {
  const table = await screen.findByRole("table");
  const body = table.querySelector("tbody");
  if (body === null) {
    throw new Error("표에 본문이 없다");
  }
  return within(body)
    .getAllByRole("row")
    .map((row) => [
      within(row).getByRole("rowheader").textContent.trim(),
      ...within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    ]);
}

/** 그 이름의 줄의 칸들(줄 머리를 뺀 것). */
async function cellsOf(name: string): Promise<HTMLElement[]> {
  const table = await screen.findByRole("table");
  const row = within(table).getByRole("rowheader", { name }).closest("tr");
  if (row === null) {
    throw new Error(`"${name}" 줄이 없다`);
  }
  return within(row).getAllByRole("cell");
}

/** 브라우저의 시간대로 "YYYY-MM-DD HH:mm" 을 적는다. 화면과 같은 값을 시험 안에서 따로 짓는다. */
function localMinute(iso: string): string {
  const at = new Date(iso);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${String(at.getFullYear())}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`;
}

const ALERT_TITLE = "비밀 값을 다시 넣어야 하는 로그인 서버가 있다";
const ALERT_REASON =
  "저장해 둔 비밀 값을 풀지 못한다. 위젯 테스트 페이지의 서명 키가 바뀌면 이렇게 된다. 비밀 값을 다시 넣을 때까지 이 로그인 서버로는 로그인하지 못한다.";

/** 목록 위의 알림. 없으면 null. */
function reenterAlert(): HTMLElement | null {
  const title = screen.queryByText(ALERT_TITLE);
  const box = title?.closest("[role='status']") ?? null;
  return box instanceof HTMLElement ? box : null;
}

describe("값이 있을 때", () => {
  test("줄마다 이름, 로그인 서버 주소, 비밀 값의 상태, 쓰는 사이트, 마지막으로 바꾼 때와 계정이 서고 차례는 서버가 답한 이름 차례다", async () => {
    serveLoginServers([
      loginServer("corp", {
        issuer: "https://login.example.com",
        sites: ["help-center", "intranet"],
        last_changed_at: "2026-12-22T14:10:00+09:00",
        last_changed_by: "ops-lead",
      }),
      loginServer("lab", {
        issuer: "https://sso.lab.example/realms/staff",
        last_changed_at: "2026-12-15T17:48:00+09:00",
        last_changed_by: "kim.dev",
      }),
    ]);

    renderPage(<LoginServersPage />);

    expect(await tableRows()).toEqual([
      [
        "corp",
        "https://login.example.com",
        "설정됨",
        "help-center, intranet",
        `${localMinute("2026-12-22T14:10:00+09:00")} ops-lead`,
      ],
      [
        "lab",
        "https://sso.lab.example/realms/staff",
        "설정됨",
        "없음",
        `${localMinute("2026-12-15T17:48:00+09:00")} kim.dev`,
      ],
    ]);
    const heads = within(screen.getByRole("table")).getAllByRole("columnheader");
    expect(heads.map((head) => head.textContent.trim())).toEqual([
      "이름",
      "로그인 서버 주소",
      "비밀 값",
      "쓰는 사이트",
      "마지막으로 바꾼 때",
    ]);
  });

  test("머리에 제목과 수가 서고, 이름은 그 항목의 화면으로, 등록 단추는 등록 화면으로 가는 링크다", async () => {
    serveLoginServers([loginServer("corp"), loginServer("partner")]);

    renderPage(<LoginServersPage />);

    const table = await screen.findByRole("table");
    expect(screen.getByRole("heading", { level: 1, name: /^로그인 서버/ })).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(within(table).getByRole("link", { name: "corp" }).getAttribute("href")).toBe(
      "/login-servers/corp",
    );
    expect(screen.getByRole("link", { name: "로그인 서버 등록" }).getAttribute("href")).toBe(
      "/new-login-server",
    );
  });

  test("쓰는 사이트는 이름마다 그 사이트의 화면으로 가는 링크이고, 없으면 흐린 없음이다", async () => {
    serveLoginServers([
      loginServer("corp", { sites: ["help-center", "a b/c"] }),
      loginServer("lab"),
    ]);

    renderPage(<LoginServersPage />);

    const used = (await cellsOf("corp"))[2];
    const links = within(used ?? document.body).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/sites/help-center",
      "/sites/a%20b%2Fc",
    ]);
    const none = (await cellsOf("lab"))[2];
    expect(none?.textContent.trim()).toBe("없음");
    expect(none?.querySelector(".text-text-muted")).not.toBeNull();
    expect(none?.querySelector("a")).toBeNull();
  });

  test("비밀 값의 상태 셋은 아이콘의 색과 글자를 함께 써서 가른다", async () => {
    serveLoginServers([
      loginServer("corp", { secret_state: "set" }),
      loginServer("lab", { secret_state: "unknown" }),
      loginServer("partner", { secret_state: "must_reenter" }),
    ]);

    renderPage(<LoginServersPage />);

    const set = (await cellsOf("corp"))[1];
    const reenter = (await cellsOf("partner"))[1];
    const unknown = (await cellsOf("lab"))[1];
    expect(set?.textContent.trim()).toBe("설정됨");
    expect(set?.querySelector(".text-success svg")).not.toBeNull();
    expect(reenter?.textContent.trim()).toBe("다시 넣어야 함");
    expect(reenter?.querySelector(".text-warning svg")).not.toBeNull();
    expect(unknown?.textContent.trim()).toBe("확인하지 못함");
    expect(unknown?.querySelector(".text-text-muted svg")).not.toBeNull();
  });

  test("바꾼 기록이 없는 줄은 마지막으로 바꾼 때 칸이 비어 보인다", async () => {
    serveLoginServers([loginServer("corp")]);

    renderPage(<LoginServersPage />);

    expect((await cellsOf("corp"))[3]?.textContent.trim()).toBe("");
  });

  test("좁은 폭의 카드도 같은 줄을 담는다", async () => {
    serveLoginServers([
      loginServer("corp", {
        issuer: "https://login.example.com",
        secret_state: "must_reenter",
        sites: ["help-center"],
        last_changed_at: "2026-12-22T14:10:00+09:00",
        last_changed_by: "ops-lead",
      }),
    ]);

    renderPage(<LoginServersPage />);

    const list = await screen.findByRole("list", { name: "로그인 서버" });
    const card = within(list).getByRole("listitem");
    expect(within(card).getByRole("link", { name: "corp" }).getAttribute("href")).toBe(
      "/login-servers/corp",
    );
    expect(within(card).getByRole("link", { name: "help-center" }).getAttribute("href")).toBe(
      "/sites/help-center",
    );
    expect(card.textContent).toContain("https://login.example.com");
    expect(card.textContent).toContain("다시 넣어야 함");
    expect(card.textContent).toContain(`${localMinute("2026-12-22T14:10:00+09:00")} ops-lead`);
  });
});

describe("비밀 값을 다시 넣어야 하는 알림", () => {
  test("하나면 그 이름과 까닭을 말하는 알림이 표 위에 서고 이름은 그 항목의 화면으로 가는 링크다", async () => {
    serveLoginServers([
      loginServer("corp"),
      loginServer("partner", { secret_state: "must_reenter" }),
    ]);

    renderPage(<LoginServersPage />);

    await screen.findByRole("table");
    const alert = reenterAlert();
    expect(alert?.textContent).toContain(`partner: ${ALERT_REASON}`);
    const links = within(alert ?? document.body).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["partner", "/login-servers/partner"],
    ]);
    expect(alert?.compareDocumentPosition(screen.getByRole("table")) ?? 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  test("여럿이어도 알림은 하나이고 이름을 이름의 차례로 모두 이어 적으며 이름마다 링크다", async () => {
    serveLoginServers([
      loginServer("corp", { secret_state: "must_reenter" }),
      loginServer("lab"),
      loginServer("partner", { secret_state: "must_reenter" }),
    ]);

    renderPage(<LoginServersPage />);

    await screen.findByRole("table");
    expect(screen.getAllByText(ALERT_TITLE)).toHaveLength(1);
    const alert = reenterAlert();
    expect(alert?.textContent).toContain(`corp, partner: ${ALERT_REASON}`);
    const links = within(alert ?? document.body).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/login-servers/corp",
      "/login-servers/partner",
    ]);
  });

  test("다시 넣어야 하는 것이 없으면 알림이 서지 않는다", async () => {
    serveLoginServers([loginServer("corp")]);

    renderPage(<LoginServersPage />);

    await screen.findByRole("table");
    expect(screen.queryByText(ALERT_TITLE)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("확인하지 못함만 있으면 알림을 세우지 않는다", async () => {
    serveLoginServers([loginServer("corp", { secret_state: "unknown" })]);

    renderPage(<LoginServersPage />);

    await screen.findByRole("table");
    expect(screen.queryByText(ALERT_TITLE)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("빈 목록", () => {
  test("언제 필요한지 말하고 등록 단추가 서며 표는 없다", async () => {
    serveLoginServers([]);

    renderPage(<LoginServersPage />);

    expect(await screen.findByRole("heading", { name: "등록된 로그인 서버가 없다" })).toBeTruthy();
    expect(
      screen.getByText(
        "익명으로만 질문을 받는 사이트에는 필요 없다. 로그인한 사람의 질문을 위젯 테스트 페이지에서 시험하려면 회사의 로그인 서버를 하나 등록하고, 사이트에서 그것을 고른다.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("0")).toBeTruthy();
    const registers = screen.getAllByRole("link", { name: "로그인 서버 등록" });
    expect(registers).toHaveLength(2);
    for (const link of registers) {
      expect(link.getAttribute("href")).toBe("/new-login-server");
    }
  });
});

describe("새로 고침", () => {
  test("누르면 목록을 다시 받아 오고 그사이 바뀐 줄이 새 값으로 선다", async () => {
    const sent = serveLoginServers(
      [loginServer("corp")],
      [loginServer("corp", { secret_state: "must_reenter" }), loginServer("lab")],
    );
    const user = userEvent.setup();
    renderPage(<LoginServersPage />);
    expect((await tableRows()).map((row) => row[0])).toEqual(["corp"]);
    expect(sent.calls()).toBe(1);

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(async () => {
      expect((await tableRows()).map((row) => row[0])).toEqual(["corp", "lab"]);
    });
    expect(screen.getByText(ALERT_TITLE)).toBeTruthy();
    expect(sent.calls()).toBe(2);
  });

  test("다시 받아 오는 동안 보인 줄을 지우지 않고 단추가 불러오는 중이 된다", async () => {
    let calls = 0;
    network.use(
      http.get(operatorPath("/login-servers"), async () => {
        calls += 1;
        if (calls > 1) {
          await delay("infinite");
        }
        return HttpResponse.json({ login_servers: [loginServer("corp")], addresses: null });
      }),
    );
    const user = userEvent.setup();
    renderPage(<LoginServersPage />);
    await tableRows();

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "새로 고침" }).getAttribute("aria-busy")).toBe(
        "true",
      );
    });
    expect((await tableRows()).map((row) => row[0])).toEqual(["corp"]);
  });
});

describe("읽는 중과 실패", () => {
  test("처음 받아 오는 동안은 진행 표시만 서고 빈 목록이라는 글은 서지 않는다", async () => {
    network.use(
      http.get(operatorPath("/login-servers"), async () => {
        await delay("infinite");
        return HttpResponse.json({ login_servers: [], addresses: null });
      }),
    );

    renderPage(<LoginServersPage />);

    expect(
      await screen.findByRole("progressbar", { name: "로그인 서버 목록을 불러오는 중" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "등록된 로그인 서버가 없다" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("받아 오지 못하면 서버의 메시지와 추적 식별자를 알리고 빈 목록이라고 하지 않는다", async () => {
    network.use(
      http.get(operatorPath("/login-servers"), () =>
        HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다", "req-0042"), {
          status: 500,
        }),
      ),
    );

    renderPage(<LoginServersPage />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("로그인 서버 목록을 읽지 못했다");
    expect(alert.textContent).toContain("서버가 요청을 처리하지 못했다");
    expect(alert.textContent).toContain("req-0042");
    expect(screen.queryByRole("heading", { name: "등록된 로그인 서버가 없다" })).toBeNull();
  });

  test("보인 뒤 다시 읽다 실패하면 옛 줄과 알림을 지우고 실패만 보인다", async () => {
    let calls = 0;
    network.use(
      http.get(operatorPath("/login-servers"), () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json({
            login_servers: [loginServer("corp", { secret_state: "must_reenter" })],
            addresses: null,
          });
        }
        return HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
          status: 500,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(<LoginServersPage />);
    await tableRows();

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(ALERT_TITLE)).toBeNull();
  });
});
