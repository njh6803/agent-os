// 로그인 서버 등록 화면(portal-login-admin 티켓 07). 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { screen, waitFor, within } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { pushed } from "../../testing/navigation";
import {
  ADDRESSES,
  clientIdField,
  created,
  fillReceived,
  issuerField,
  LOGIN_SERVERS,
  nameField,
  openMore,
  openNewLoginServer,
  registerButton,
  saveBar,
  secretField,
  serveAddresses,
  serveRegister,
} from "../../testing/newLoginServerPage";
import { envelope, network, operatorPath } from "../../testing/network";

const LOGIN_REDIRECT = "로그인을 마치고 돌아오는 주소 (Redirect URI)";
const LOGOUT_REDIRECT = "로그아웃하고 돌아오는 주소 (Post-logout Redirect URI)";

/** 주소 상자에서 라벨 하나의 줄. */
const addressRow = (label: string) => screen.getByRole("group", { name: label });
const addressBox = () => screen.getByRole("region", { name: "회사 로그인 서버에 등록할 주소" });
const notice = () => within(saveBar()).getByRole("alert");

/** 거절 줄 하나. 서버가 보내는 꼴이다. */
function violation(field: string, reason: string) {
  return { field: `body.${field}`, message: "rejected", reason, site: null };
}

function rejected(...violations: ReturnType<typeof violation>[]): Response {
  return HttpResponse.json(
    { ...envelope("invalid_request", "값이 어긋났다"), violations },
    { status: 422 },
  );
}

describe("처음 화면", () => {
  test("제목, 돌아가는 링크, 저장 띠가 서고 저장 띠는 새 로그인 서버, 취소, 등록이다", async () => {
    serveAddresses();
    await openNewLoginServer();

    expect(screen.getByRole("link", { name: "로그인 서버 목록" }).getAttribute("href")).toBe(
      "/login-servers",
    );
    expect(saveBar().textContent).toContain("새 로그인 서버");
    expect(within(saveBar()).getByRole("link", { name: "취소" }).getAttribute("href")).toBe(
      "/login-servers",
    );
    expect(registerButton()).toBeTruthy();
  });

  test("로그인 서버 주소의 도움말은 받은 주소를 글자 그대로 넣으라고 말한다", async () => {
    serveAddresses();
    await openNewLoginServer();

    expect(
      screen.getByText("https://로 시작한다. 회사에서 받은 주소를 글자 그대로 넣는다."),
    ).toBeTruthy();
  });

  test("비밀 값은 가린 입력이고 브라우저가 저장한 비밀번호로 채우지 않게 둔다", async () => {
    serveAddresses();
    await openNewLoginServer();

    expect(secretField().getAttribute("type")).toBe("password");
    expect(secretField().getAttribute("autocomplete")).toBe("new-password");
  });
});

describe("회사에 등록할 주소", () => {
  test("이름을 적는 대로 돌아오는 주소가 바뀌고 이름 부분이 또렷하다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await screen.findByText("아래에 이름을 적으면 등록할 주소가 여기에 나온다.");

    await user.type(nameField(), "corp");

    expect(addressRow(LOGIN_REDIRECT).textContent).toContain(
      "https://agent.example.com/portal/login/corp/callback",
    );
    expect(addressRow(LOGIN_REDIRECT).querySelector("b")?.textContent).toBe("corp");

    await user.type(nameField(), "-2");

    expect(addressRow(LOGIN_REDIRECT).textContent).toContain("/portal/login/corp-2/callback");
  });

  test("이름이 비었거나 꼴이 틀리면 주소 대신 안내 글을 보인다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();

    await user.type(nameField(), "Corp");

    expect(
      await screen.findByText("아래에 이름을 적으면 등록할 주소가 여기에 나온다."),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: LOGIN_REDIRECT })).toBeNull();
  });

  test("로그아웃하고 돌아오는 주소는 로그아웃을 로그인 서버에서도 함께 할 때만 보인다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await user.type(nameField(), "corp");
    await screen.findByRole("group", { name: LOGIN_REDIRECT });
    expect(screen.queryByRole("group", { name: LOGOUT_REDIRECT })).toBeNull();

    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    expect(addressRow(LOGOUT_REDIRECT).textContent).toContain(
      "https://agent.example.com/portal/logout/corp/done",
    );
  });

  test("주소의 틀을 얻지 못하면 그 까닭을 말하고 저장은 막지 않는다", async () => {
    serveAddresses(null);
    const bodies = serveRegister(() => created());
    const user = await openNewLoginServer();

    expect(
      await screen.findByText(
        "위젯 테스트 페이지의 서버가 답하지 않아 등록할 주소를 보이지 못한다. 그 서버가 켜진 뒤 이 화면을 다시 연다.",
      ),
    ).toBeTruthy();
    await fillReceived(user);
    await user.click(registerButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });

  test("사이트가 받지 않는 공개 주소면 주소 아래에 그 까닭을 더한다", async () => {
    serveAddresses({ ...ADDRESSES, accepted_by_sites: false });
    const user = await openNewLoginServer();

    await user.type(nameField(), "corp");

    await screen.findByRole("group", { name: LOGIN_REDIRECT });
    expect(addressBox().textContent).toContain(
      "위젯 테스트 페이지의 주소가 https://로 시작하지 않아 사이트의 로그인 주소로 저장되지 않는다. 위젯 테스트 페이지의 설정 파일에서 공개 주소(public_origin)를 고친다.",
    );
  });

  test("사이트가 받지 않는 공개 주소여도 저장은 막지 않는다", async () => {
    serveAddresses({ ...ADDRESSES, accepted_by_sites: false });
    const bodies = serveRegister(() => created());
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });
});

describe("복사", () => {
  test("누르면 클립보드에 주소가 들고 단추의 글이 잠시 복사했다가 된다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await user.type(nameField(), "corp");

    await user.click(await screen.findByRole("button", { name: `복사: ${LOGIN_REDIRECT}` }));

    await expect(navigator.clipboard.readText()).resolves.toBe(
      "https://agent.example.com/portal/login/corp/callback",
    );
    expect(screen.getByRole("button", { name: `복사했다: ${LOGIN_REDIRECT}` }).textContent).toBe(
      "복사했다",
    );
    expect(within(addressBox()).getByRole("status").textContent).toBe("복사했다");
    await waitFor(
      () => {
        expect(screen.getByRole("button", { name: `복사: ${LOGIN_REDIRECT}` })).toBeTruthy();
      },
      { timeout: 4000 },
    );
  });

  test("복사한 뒤 이름을 바꾸면 새 주소 옆에는 복사했다가 남지 않는다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await user.type(nameField(), "corp");
    await user.click(await screen.findByRole("button", { name: `복사: ${LOGIN_REDIRECT}` }));
    expect(screen.getByRole("button", { name: `복사했다: ${LOGIN_REDIRECT}` })).toBeTruthy();

    await user.type(nameField(), "-2");

    expect(screen.getByRole("button", { name: `복사: ${LOGIN_REDIRECT}` })).toBeTruthy();
    expect(within(addressBox()).getByRole("status").textContent).toBe("");
  });

  test("브라우저가 복사를 막으면 복사하지 못했다가 되고 화면 읽기 프로그램이 읽는다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await user.type(nameField(), "corp");
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));

    await user.click(await screen.findByRole("button", { name: `복사: ${LOGIN_REDIRECT}` }));

    expect(
      await screen.findByRole("button", { name: `복사하지 못했다: ${LOGIN_REDIRECT}` }),
    ).toBeTruthy();
    expect(within(addressBox()).getByRole("status").textContent).toBe("복사하지 못했다");
  });
});

describe("나머지 설정", () => {
  test("접힌 채이고 모두 기본값이면 그 뜻을 말한다", async () => {
    serveAddresses();
    await openNewLoginServer();

    expect(screen.getByRole("button", { name: "나머지 설정" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    expect(
      screen.getByText(
        "모두 기본값이다. 로그인은 8시간 동안 유지되고, 로그아웃은 위젯 테스트 페이지에서만 된다.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /^정한 시간 동안/ })).toBeNull();
  });

  test("기본값과 다른 칸의 수와 이름을 말한다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await openMore(user);

    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));
    await user.click(screen.getByRole("radio", { name: /^요청의 본문에/ }));

    expect(
      screen.getByText("기본값과 다른 칸이 2개다: 로그아웃, 비밀 값을 보내는 방법."),
    ).toBeTruthy();
  });

  test("로그인 서버가 정한 시간까지를 고르면 길이 칸이 없다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await openMore(user);
    expect(screen.getByRole("textbox", { name: "유지하는 시간(분)" })).toBeTruthy();

    await user.click(screen.getByRole("radio", { name: /^로그인 서버가 정한 시간까지/ }));

    expect(screen.queryByRole("textbox", { name: "유지하는 시간(분)" })).toBeNull();
  });
});

describe("등록", () => {
  test("이름과 값 셋만 적고 등록하면 나머지가 처음 값으로 모두 간다", async () => {
    serveAddresses();
    const bodies = serveRegister(() => created());
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers/corp"]);
    });
    expect(bodies).toEqual([
      {
        name: "corp",
        method: "oidc",
        issuer: "https://login.example.com",
        client_id: "agent-os-portal",
        client_secret: "s3cret-value",
        client_auth: "basic",
        subject_claim: "sub",
        scopes: ["openid", "profile"],
        session: "fixed",
        session_minutes: 480,
        logout: "local",
      },
    ]);
  });

  test("펼쳐 고친 값을 그대로 보내고 로그인 서버가 정한 시간까지면 길이를 비운다", async () => {
    serveAddresses();
    const bodies = serveRegister(() => created());
    const user = await openNewLoginServer();
    await fillReceived(user);
    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버가 정한 시간까지/ }));
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));
    await user.click(screen.getByRole("radio", { name: /^요청의 본문에/ }));
    const claim = screen.getByRole("textbox", { name: /^사람을 구별하는 값의 이름/ });
    await user.clear(claim);
    await user.type(claim, "employee_id");
    const scopes = screen.getByRole("textbox", { name: /^로그인 서버에 요청할 정보/ });
    await user.clear(scopes);
    await user.type(scopes, "openid  profile email");

    await user.click(registerButton());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({
      client_auth: "post",
      subject_claim: "employee_id",
      scopes: ["openid", "profile", "email"],
      session: "id_token",
      session_minutes: null,
      logout: "login_server",
    });
  });

  test("등록 뒤 화면에 비밀 값이 남지 않는다", async () => {
    serveAddresses();
    serveRegister(() => created());
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers/corp"]);
    });
    expect(screen.queryByDisplayValue("s3cret-value")).toBeNull();
  });

  test("등록이 되어 목록을 다시 읽는 동안에도 등록할 주소가 남는다", async () => {
    serveAddresses();
    serveRegister(() => created());
    const user = await openNewLoginServer();
    await fillReceived(user);
    await screen.findByRole("group", { name: LOGIN_REDIRECT });
    // 다시 읽는 요청이 답하지 않는 동안을 본다.
    network.use(http.get(LOGIN_SERVERS(), () => delay("infinite")));

    await user.click(registerButton());

    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers/corp"]);
    });
    expect(addressRow(LOGIN_REDIRECT).textContent).toContain("/portal/login/corp/callback");
  });
});

describe("저장하지 못했을 때", () => {
  test("서버가 거절한 까닭이 칸마다 아래에 서고 저장 띠가 고칠 칸의 수를 말한다", async () => {
    serveAddresses();
    serveRegister(() =>
      rejected(
        violation("name", "name_taken"),
        violation("issuer", "not_url"),
        violation("client_id", "bad_format"),
        violation("client_secret", "required"),
      ),
    );
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(notice().textContent).toBe("저장하지 못했다. 칸 4개를 고친다.");
    });
    expect(screen.getByText("이 이름의 로그인 서버가 이미 있다.")).toBeTruthy();
    expect(
      screen.getByText(
        "https://로 시작하는 주소를 넣는다. 주소에 사용자 이름과 비밀번호, ?와 # 뒤의 글을 넣지 않는다.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "영문, 숫자, 기호로 된 한 줄만 받는다. 복사할 때 다른 글자가 섞이지 않았는지 본다.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("비밀 값을 넣는다.")).toBeTruthy();
    expect(document.activeElement).toBe(nameField());
  });

  test("접힌 칸이 거절되면 펼쳐진 채 서고 그 칸에 초점이 간다", async () => {
    serveAddresses();
    serveRegister(() => rejected(violation("scopes", "required")));
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "나머지 설정" }).getAttribute("aria-expanded"),
      ).toBe("true");
    });
    expect(screen.getByText("openid가 들어 있어야 한다.")).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: /^로그인 서버에 요청할 정보/ }),
    );
  });

  test("접힌 유지 시간 칸이 거절되면 펼쳐지고 칸 아래에 까닭이 서며 그 칸에 초점이 간다", async () => {
    serveAddresses();
    serveRegister(() => rejected(violation("session_minutes", "out_of_range")));
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    const minutes = await screen.findByRole("textbox", { name: "유지하는 시간(분)" });
    expect(screen.getByText("1에서 43200 사이의 수를 넣는다.")).toBeTruthy();
    expect(minutes.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(minutes);
  });

  test("거절된 칸을 고치면 그 칸의 오류가 사라진다", async () => {
    serveAddresses();
    serveRegister(() => rejected(violation("name", "name_taken"), violation("issuer", "not_url")));
    const user = await openNewLoginServer();
    await fillReceived(user);
    await user.click(registerButton());
    await screen.findByText("이 이름의 로그인 서버가 이미 있다.");

    await user.type(nameField(), "2");

    expect(screen.queryByText("이 이름의 로그인 서버가 이미 있다.")).toBeNull();
    expect(notice().textContent).toBe("저장하지 못했다. 칸 1개를 고친다.");
  });

  test("옮길 수 없는 까닭은 저장 띠가 저장 실패로 알린다", async () => {
    serveAddresses();
    serveRegister(() => rejected(violation("logout", "malformed")));
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(notice().textContent).toBe("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
  });

  test("위젯 테스트 페이지의 서버가 답하지 않으면 비밀 값 저장의 글을 보이고 값을 남긴다", async () => {
    serveAddresses();
    serveRegister(() =>
      HttpResponse.json(envelope("portal_unavailable", "암호화하지 못했다"), { status: 502 }),
    );
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(notice().textContent).toContain(
        "저장하지 못했다. 위젯 테스트 페이지의 서버가 답하지 않는다.",
      );
    });
    expect(notice().textContent).toContain(
      "비밀 값은 그 서버가 암호화해야 저장된다. 그 서버가 켜져 있는지, 위젯 관리 서버에 그 서버의 주소(WIDGET_ADMIN_PORTAL_URL)를 적었는지 본 뒤 다시 저장한다. 넣은 값은 이 화면에 남아 있다.",
    );
    expect(screen.getByDisplayValue("s3cret-value")).toBeTruthy();
    expect(pushed).toEqual([]);
  });

  test("중계가 낸 502 는 일반 저장 실패의 글이다", async () => {
    serveAddresses();
    serveRegister(() => new Response("bad gateway", { status: 502 }));
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(notice().textContent).toBe("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
  });

  test("로그인이 끝났으면 다시 로그인하라고 말하고 값은 남는다", async () => {
    serveAddresses();
    serveRegister(() =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    );
    network.use(
      http.post(operatorPath("/refresh"), () =>
        HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
      ),
    );
    const user = await openNewLoginServer();
    await fillReceived(user);

    await user.click(registerButton());

    await waitFor(() => {
      expect(notice().textContent).toBe(
        "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다.",
      );
    });
    expect(issuerField()).toBeTruthy();
    expect(clientIdField()).toBeTruthy();
    expect(screen.getByDisplayValue("s3cret-value")).toBeTruthy();
  });
});
