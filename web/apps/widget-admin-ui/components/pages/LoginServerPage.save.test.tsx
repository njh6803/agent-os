// 로그인 서버 하나의 화면에서 저장하고, 저장하지 못하고, 떠나는 것(portal-login-admin 티켓 08). 읽기와 비밀 값 칸의 상태는
// `LoginServerPage.test.tsx` 가 본다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { type Cache, SWRConfig, unstable_serialize } from "swr";
import { describe, expect, test } from "vitest";
import {
  cancelSecretButton,
  changeSecretButton,
  conflict,
  detailOf,
  oneLoginServer,
  openLoginServer,
  openSecretField,
  portalUnavailable,
  querySaveBar,
  rejected,
  saveBarOf,
  saveButton,
  saved,
  secretBox,
  secretInput,
  serveLoginServer,
  serveSave,
} from "../../testing/loginServerPage";
import { pushed, replaced } from "../../testing/navigation";
import { envelope, network, operatorPath } from "../../testing/network";
import { clientIdField, issuerField, nameField, openMore } from "../../testing/newLoginServerPage";
import { siteFixture } from "../../testing/site";
import {
  serveSave as serveSiteSave,
  serveSite,
  SITE_PATH,
  tab,
  VALUES,
} from "../../testing/sitePage";
import { StartValuesProvider } from "../../hooks/links";
import { loginServerKeys } from "../../hooks/queries/loginServers";
import { LoginServerPage } from "./LoginServerPage";
import { SitePage } from "./SitePage";

const LOGINS_END = "저장하면 로그인해 있던 사람의 로그인이 풀린다.";
const NEXT_LOGIN = "저장하면 다음 로그인과 로그아웃부터 바뀐다.";

const notice = () => within(saveBarOf()).getByRole("alert");

describe("저장 띠", () => {
  test("바뀐 칸이 있으면 수와 되돌리기와 저장이 서고 되돌리면 저장해 둔 값이 돌아온다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await user.type(issuerField(), "x");

    expect(saveBarOf().textContent).toContain("바뀐 칸 2개");
    await user.click(within(saveBarOf()).getByRole("button", { name: "되돌리기" }));

    expect(nameField()).toHaveProperty("value", "corp");
    expect(issuerField()).toHaveProperty("value", "https://login.example.com");
    expect(querySaveBar()).toBeNull();
    expect(openSecretField()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "corp" }));
  });

  test.each([
    { label: "이름", field: () => nameField() },
    { label: "로그인 서버 주소", field: () => issuerField() },
    { label: "클라이언트 식별자", field: () => clientIdField() },
  ])("$label 를 고치면 로그인이 풀린다고 말한다", async ({ field }) => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();

    await user.type(field(), "x");

    expect(saveBarOf().textContent).toContain(LOGINS_END);
  });

  test("사람을 구별하는 값의 이름을 고치면 로그인이 풀린다고 말한다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await openMore(user);

    await user.type(screen.getByRole("textbox", { name: /^사람을 구별하는 값의 이름/ }), "x");

    expect(saveBarOf().textContent).toContain(LOGINS_END);
  });

  test("다른 칸만 고치면 다음 로그인과 로그아웃부터 바뀐다고 말한다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await openMore(user);

    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    expect(saveBarOf().textContent).toContain(NEXT_LOGIN);
    expect(saveBarOf().textContent).not.toContain(LOGINS_END);
  });
});

describe("저장", () => {
  test("비밀 값을 바꾸지 않았으면 비워 보내고 받은 저장 번호를 싣는다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved(detailOf({ logout: "login_server" })));
    const user = await openLoginServer();
    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    await user.click(saveButton());

    await waitFor(() => {
      expect(querySaveBar()).toBeNull();
    });
    expect(bodies).toEqual([
      {
        name: "corp",
        method: "oidc",
        issuer: "https://login.example.com",
        client_id: "agent-os-portal",
        client_secret: null,
        client_auth: "basic",
        subject_claim: "sub",
        scopes: ["openid", "profile"],
        session: "fixed",
        session_minutes: 480,
        logout: "login_server",
        save_number: "7",
      },
    ]);
    expect(replaced).toEqual([]);
    expect(pushed).toEqual([]);
  });

  test("칸을 열고 비워 둔 채 다른 칸을 저장해도 비밀 값을 비워 보낸다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await user.click(changeSecretButton());
    await user.type(nameField(), "x");
    await user.type(nameField(), "{Backspace}");
    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    await user.click(saveButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ client_secret: null });
  });

  test("다시 넣어야 하는 항목도 다른 칸만 고치면 비운 채 저장한다", async () => {
    serveLoginServer("corp", detailOf({ secret_state: "must_reenter" }));
    const bodies = serveSave("corp", () => saved(detailOf({ secret_state: "must_reenter" })));
    const user = await openLoginServer();
    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    await user.click(saveButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ client_secret: null });
  });

  test("저장이 되면 넣은 비밀 값이 화면에 없고 설정됨으로 돌아간다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved(detailOf({ save_number: "8" })));
    const user = await openLoginServer();
    await user.click(changeSecretButton());
    await user.type(secretInput(), "new-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(openSecretField()).toBeNull();
    });
    expect(bodies[0]).toMatchObject({ client_secret: "new-secret" });
    expect(screen.queryByDisplayValue("new-secret")).toBeNull();
    expect(secretBox().textContent).toContain("설정됨");
    expect(querySaveBar()).toBeNull();
    expect(screen.queryByText("저장한 값은 다시 보여 주지 않는다.")).toBeTruthy();
  });

  test("서버가 답한 값으로 다시 채우고 다음 저장은 새 저장 번호를 싣는다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () =>
      saved(
        detailOf({
          client_id: "trimmed-id",
          save_number: "8",
          last_changed_by: "second-operator",
        }),
      ),
    );
    const user = await openLoginServer();
    await user.type(clientIdField(), "-new ");
    await user.type(secretInput(), "first-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(clientIdField()).toHaveProperty("value", "trimmed-id");
    });
    expect(screen.getByRole("banner").textContent).toContain("second-operator");

    await user.type(clientIdField(), "-2");
    await user.type(secretInput(), "new-secret");
    await user.click(saveButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(2);
    });
    expect(bodies[1]).toMatchObject({ save_number: "8" });
  });

  test("저장을 보내는 동안 바꾸기는 쓸 수 없다", async () => {
    serveLoginServer("corp", detailOf());
    let release: (response: Response) => void = () => undefined;
    serveSave(
      "corp",
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    expect(changeSecretButton()).toHaveProperty("disabled", true);
    release(saved());
    // 저장이 끝나기 전에 시험이 끝나면 치워진 캐시에 쓰려다 오류가 난다.
    await waitFor(() => {
      expect(querySaveBar()).toBeNull();
    });
  });

  test("저장에 실패하면 넣은 비밀 값과 고친 값이 남는다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", () => new Response("broken", { status: 500 }));
    const user = await openLoginServer();
    await user.click(changeSecretButton());
    await user.type(secretInput(), "new-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(notice().textContent).toBe("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
    expect(secretInput()).toHaveProperty("value", "new-secret");
    expect(cancelSecretButton()).toBeTruthy();
  });

  test("비밀 값을 넣은 저장에서 위젯 테스트 페이지의 서버가 답하지 않으면 암호화의 글이다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", portalUnavailable);
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await user.click(changeSecretButton());
    await user.type(secretInput(), "new-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(notice().textContent).toContain(
        "저장하지 못했다. 위젯 테스트 페이지의 서버가 답하지 않는다.",
      );
    });
    expect(notice().textContent).toContain(
      "비밀 값은 그 서버가 암호화해야 저장된다. 그 서버가 켜져 있는지, 위젯 관리 서버에 그 서버의 주소(WIDGET_ADMIN_PORTAL_URL)를 적었는지 본 뒤 다시 저장한다. 넣은 값은 이 화면에 남아 있다.",
    );
    expect(secretInput()).toHaveProperty("value", "new-secret");
  });

  test("이름만 바꾼 저장에서 서버가 답하지 않으면 새 주소의 글이다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", portalUnavailable);
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    await waitFor(() => {
      expect(notice().textContent).toContain(
        "이름을 바꾸려면 그 서버에서 새 주소를 받아야 한다. 그 서버가 켜져 있는지, 위젯 관리 서버에 그 서버의 주소(WIDGET_ADMIN_PORTAL_URL)를 적었는지 본 뒤 다시 저장한다. 고친 값은 이 화면에 남아 있다.",
      );
    });
    expect(nameField()).toHaveProperty("value", "corp-2");
  });

  test("다른 계정이 먼저 고쳤으면 그렇게 말하고 값을 남기며 새로 불러오면 그 값으로 선다", async () => {
    serveLoginServer("corp", detailOf(), detailOf({ client_id: "someone-else", save_number: "9" }));
    serveSave("corp", conflict);
    const user = await openLoginServer();
    await user.type(issuerField(), "x");
    await user.type(secretInput(), "new-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(notice().textContent).toBe(
        "다른 계정이 이 로그인 서버를 먼저 고쳤다. 새로 불러온 뒤 다시 고친다.",
      );
    });
    expect(issuerField()).toHaveProperty("value", "https://login.example.comx");

    await user.click(within(saveBarOf()).getByRole("button", { name: "새로 불러오기" }));

    await waitFor(() => {
      expect(clientIdField()).toHaveProperty("value", "someone-else");
    });
    expect(issuerField()).toHaveProperty("value", "https://login.example.com");
    expect(openSecretField()).toBeNull();
    expect(querySaveBar()).toBeNull();
  });

  test("새로 불러오지 못하면 고친 값과 까닭이 남는다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", conflict);
    const user = await openLoginServer();
    await user.type(issuerField(), "x");
    await user.click(saveButton());
    await screen.findByRole("button", { name: "새로 불러오기" });
    network.use(
      http.get(oneLoginServer("corp"), () => new HttpResponse("broken", { status: 500 })),
    );

    await user.click(screen.getByRole("button", { name: "새로 불러오기" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "새로 불러오기" }).getAttribute("aria-busy"),
      ).toBeNull();
    });
    expect(issuerField()).toHaveProperty("value", "https://login.example.comx");
    expect(notice().textContent).toContain("다른 계정이 이 로그인 서버를 먼저 고쳤다.");
  });

  test("비밀 값을 비운 저장이 거절되면 주소를 더 고쳐도 까닭이 남고 되돌리면 칸이 닫힌다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", () => rejected(["client_secret", "required"]));
    const user = await openLoginServer();
    await user.type(issuerField(), "x");

    await user.click(saveButton());

    await waitFor(() => {
      expect(screen.getByText("비밀 값을 넣는다.")).toBeTruthy();
    });
    expect(notice().textContent).toBe("저장하지 못했다. 칸 1개를 고친다.");
    expect(document.activeElement).toBe(secretInput());

    await user.type(issuerField(), "y");

    expect(screen.getByText("비밀 값을 넣는다.")).toBeTruthy();
    expect(notice().textContent).toBe("저장하지 못했다. 칸 1개를 고친다.");

    await user.type(issuerField(), "{Backspace}{Backspace}");

    expect(openSecretField()).toBeNull();
  });

  test("다시 넣어야 하는 항목에 새 값을 저장하면 설정됨으로 닫힌다", async () => {
    serveLoginServer("corp", detailOf({ secret_state: "must_reenter" }));
    const bodies = serveSave("corp", () => saved(detailOf({ save_number: "8" })));
    const user = await openLoginServer();
    await user.type(secretInput(), "new-secret");

    await user.click(saveButton());

    await waitFor(() => {
      expect(openSecretField()).toBeNull();
    });
    expect(bodies[0]).toMatchObject({ client_secret: "new-secret" });
    expect(secretBox().textContent).toContain("설정됨");
    expect(screen.queryByText("다시 넣어야 함")).toBeNull();
  });

  test("이름이 겹치면 칸 아래에 까닭이 서고 이름 칸에 초점이 간다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", () => rejected(["name", "name_taken"]));
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    await waitFor(() => {
      expect(screen.getByText("이 이름의 로그인 서버가 이미 있다.")).toBeTruthy();
    });
    expect(notice().textContent).toBe("저장하지 못했다. 칸 1개를 고친다.");
    expect(document.activeElement).toBe(nameField());
  });

  test("로그인이 끝났으면 다시 로그인하라고 말하고 값은 남는다", async () => {
    serveLoginServer("corp", detailOf());
    serveSave("corp", () =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    );
    network.use(
      http.post(operatorPath("/refresh"), () =>
        HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
      ),
    );
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    await waitFor(() => {
      expect(notice().textContent).toBe(
        "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다.",
      );
    });
    expect(nameField()).toHaveProperty("value", "corp-2");
  });
});

describe("이름을 바꾸는 저장", () => {
  const renamed = () => saved(detailOf({ name: "corp-2", save_number: "8" }));

  test("성공하면 새 이름의 주소로 갈아 끼워 옮겨 가고 새 화면은 기다림 없이 선다", async () => {
    serveLoginServer("corp", detailOf());
    serveLoginServer("corp-2", detailOf({ name: "corp-2", save_number: "8" }));
    serveSave("corp", renamed);
    const cache: Cache = new Map();
    const config = { provider: () => cache };
    const user = userEvent.setup();
    const view = render(
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    await waitFor(() => {
      expect(replaced).toEqual(["/login-servers/corp-2"]);
    });
    expect(pushed).toEqual([]);
    view.rerender(
      <SWRConfig value={config}>
        <LoginServerPage name="corp-2" />
      </SWRConfig>,
    );
    expect(screen.queryByText("로그인 서버를 불러오는 중이다.")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "corp-2" })).toBeTruthy();
  });

  test("옮겨 간 뒤 옛 이름을 다시 열면 앞서 읽은 값을 보이지 않는다", async () => {
    serveLoginServer("corp", detailOf());
    serveLoginServer("corp-2", detailOf({ name: "corp-2" }));
    serveSave("corp", renamed);
    const cache: Cache = new Map();
    // 같은 키의 읽기를 잠깐(기본 2초) 하나로 묶는 SWR 의 동작은 끈다. 시험은 옮겨 가고 바로 옛 이름을 다시 열어, 묶이면 새로 읽지
    // 않는다.
    const config = { provider: () => cache, dedupingInterval: 0 };
    const user = userEvent.setup();
    const page = (name: string) => (
      <SWRConfig value={config}>
        <LoginServerPage key={name} name={name} />
      </SWRConfig>
    );
    const view = render(page("corp"));
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    await waitFor(() => {
      expect(replaced).toEqual(["/login-servers/corp-2"]);
    });
    view.rerender(page("corp-2"));
    await screen.findByRole("heading", { level: 1, name: "corp-2" });
    network.use(
      http.get(oneLoginServer("corp"), () =>
        HttpResponse.json(envelope("not_found", "없다"), { status: 404 }),
      ),
    );

    view.rerender(page("corp"));

    expect(screen.queryByRole("textbox", { name: /^이름/ })).toBeNull();
    expect((await screen.findByRole("alert")).textContent).toBe("이 이름의 로그인 서버가 없다.");
  });

  test("옮겨 간 뒤 그 항목을 쓰는 사이트 화면은 새로 읽은 로그인 주소로 선다", async () => {
    const loginUrl = (name: string) => `https://visit.example.com/portal/login/${name}/start`;
    serveSite(siteFixture({ login_url: loginUrl("corp") }));
    serveLoginServer("corp", detailOf());
    serveLoginServer("corp-2", detailOf({ name: "corp-2" }));
    serveSave("corp", renamed);
    const cache: Cache = new Map();
    const config = { provider: () => cache, dedupingInterval: 0 };
    const user = userEvent.setup();
    const sitePage = (
      <SWRConfig value={config}>
        <StartValuesProvider values={VALUES}>
          <SitePage name="help-center" />
        </StartValuesProvider>
      </SWRConfig>
    );
    const view = render(sitePage);
    await screen.findByRole("heading", { name: "help-center" });
    view.rerender(
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    await waitFor(() => {
      expect(replaced).toEqual(["/login-servers/corp-2"]);
    });
    serveSite(siteFixture({ login_url: loginUrl("corp-2"), save_number: "8" }));

    view.rerender(sitePage);

    await screen.findByRole("heading", { name: "help-center" });
    await user.click(tab("로그인과 로그아웃"));
    expect(screen.getByRole("textbox", { name: /^로그인 주소/ })).toHaveProperty(
      "value",
      loginUrl("corp-2"),
    );
  });

  test("저장하는 중에 떠나면 성공 답이 새 화면으로 끌어오지 않는다", async () => {
    serveLoginServer("corp", detailOf());
    const answer = held();
    serveSave("corp", () => answer.response);
    const cache: Cache = new Map();
    const config = { provider: () => cache };
    const user = userEvent.setup();
    const view = render(
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    view.rerender(
      <SWRConfig value={config}>
        <p>다른 화면</p>
      </SWRConfig>,
    );

    answer.release(renamed());
    // 성공 답이 처리됐다. 훅이 새 이름의 키를 채운 뒤 옮겨 갈지 정하는 것까지는 요청 없이 이어져, 한 차례 넘기면 끝나 있다.
    await waitFor(() => {
      expect(cache.get(unstable_serialize(loginServerKeys.one("corp-2")))?.data).toBeDefined();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(replaced).toEqual([]);
  });

  // 아래 셋은 답이 늦게 온 때다. 이름을 바꾼 저장은 읽어 둔 값(사이트, 옛 이름의 항목)을 비우는데, 그때 그 값으로 서 있는 화면이 있다.
  test("저장하는 중에 사이트 화면으로 가면 늦게 온 성공 답이 그 화면의 고친 값을 버리지 않는다", async () => {
    serveSite(siteFixture({ save_number: "7" }));
    const siteSaves = serveSiteSave(() => conflict());
    serveLoginServer("corp", detailOf());
    const answer = held();
    serveSave("corp", () => answer.response);
    const cache: Cache = new Map();
    const config = { provider: () => cache, dedupingInterval: 0 };
    const user = userEvent.setup();
    const view = render(
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    view.rerender(
      <SWRConfig value={config}>
        <StartValuesProvider values={VALUES}>
          <SitePage name="help-center" />
        </StartValuesProvider>
      </SWRConfig>,
    );
    await screen.findByRole("heading", { name: "help-center" });
    await user.click(tab("글"));
    const intro = () => screen.getByRole("textbox", { name: /^소개 한 줄/ });
    await user.type(intro(), " 밤에도");
    let reads = 0;
    network.use(
      http.get(SITE_PATH(), () => {
        reads += 1;
        return HttpResponse.json(siteFixture({ save_number: "8" }));
      }),
    );

    answer.release(renamed());

    await waitFor(() => {
      expect(reads).toBe(1);
    });
    expect(screen.queryByText("사이트를 불러오는 중이다.")).toBeNull();
    expect(intro()).toHaveProperty("value", expect.stringContaining(" 밤에도"));
    // 양식은 처음 받은 저장 번호를 싣는다. 새 번호를 옛 값에 실어 덮어쓰지 않는다.
    await user.click(within(saveBarOf()).getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(siteSaves).toHaveLength(1);
    });
    expect(siteSaves[0]).toMatchObject({ save_number: "7" });
  });

  test("사이트를 읽는 중에 성공 답이 와도 사이트 화면이 선다", async () => {
    serveLoginServer("corp", detailOf());
    const answer = held();
    serveSave("corp", () => answer.response);
    const firstRead = held();
    let reads = 0;
    network.use(
      http.get(SITE_PATH(), () => {
        reads += 1;
        return reads === 1 ? firstRead.response : HttpResponse.json(siteFixture());
      }),
    );
    const cache: Cache = new Map();
    const config = { provider: () => cache, dedupingInterval: 0 };
    const user = userEvent.setup();
    const view = render(
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    view.rerender(
      <SWRConfig value={config}>
        <StartValuesProvider values={VALUES}>
          <SitePage name="help-center" />
        </StartValuesProvider>
      </SWRConfig>,
    );
    await waitFor(() => {
      expect(reads).toBe(1);
    });

    answer.release(renamed());
    // 성공 답이 처리됐다. 훅은 새 이름의 키를 채운 바로 뒤에 같은 차례에서 사이트 값을 비운다.
    await waitFor(() => {
      expect(cache.get(unstable_serialize(loginServerKeys.one("corp-2")))?.data).toBeDefined();
    });
    firstRead.release(HttpResponse.json(siteFixture()));

    expect(await screen.findByRole("heading", { name: "help-center" })).toBeTruthy();
  });

  test("저장하는 중에 떠났다가 옛 이름을 다시 열면 늦게 온 성공 답 뒤에 없는 이름이라고 말한다", async () => {
    let reads = 0;
    let gone = false;
    network.use(
      http.get(oneLoginServer("corp"), () => {
        reads += 1;
        return gone
          ? HttpResponse.json(envelope("not_found", "없다"), { status: 404 })
          : HttpResponse.json(detailOf());
      }),
    );
    const answer = held();
    serveSave("corp", () => answer.response);
    const cache: Cache = new Map();
    const config = { provider: () => cache, dedupingInterval: 0 };
    const user = userEvent.setup();
    const page = (
      <SWRConfig value={config}>
        <LoginServerPage name="corp" />
      </SWRConfig>
    );
    const view = render(page);
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    view.rerender(
      <SWRConfig value={config}>
        <p>다른 화면</p>
      </SWRConfig>,
    );
    view.rerender(page);
    await waitFor(() => {
      expect(reads).toBe(2);
    });
    gone = true;

    answer.release(renamed());

    expect((await screen.findByRole("alert")).textContent).toBe("이 이름의 로그인 서버가 없다.");
  });
});

/** 시험이 놓아 줄 때까지 붙잡아 두는 응답. */
function held(): {
  readonly response: Promise<Response>;
  readonly release: (response: Response) => void;
} {
  let release: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { response, release };
}

describe("저장하지 않고 떠나려 하면", () => {
  test("확인 창이 뜨고 머무르면 고친 값이 남는다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(screen.getByRole("link", { name: "로그인 서버 목록" }));

    const dialog = screen.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
    expect(dialog.textContent).toContain("바뀐 칸 1개를 저장하지 않았다.");
    await user.click(within(dialog).getByRole("button", { name: "머무르기" }));
    expect(nameField()).toHaveProperty("value", "corp-2");
  });

  test("비밀 값 칸을 연 것만으로는 묻지 않는다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.click(changeSecretButton());

    await user.click(screen.getByRole("link", { name: "로그인 서버 목록" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
