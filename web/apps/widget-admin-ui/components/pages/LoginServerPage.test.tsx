// 로그인 서버 하나의 화면(portal-login-admin 티켓 08). 읽기, 머리, 저장해 둔 값의 채움, 비밀 값 칸의 상태와 그 전이를 본다.
// 저장은 `LoginServerPage.save.test.tsx` 가 본다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { formatChangedAt } from "../../lib/site-form/header";
import {
  cancelSecretButton,
  changeSecretButton,
  detailOf,
  noCancelSecretButton,
  oneLoginServer,
  openLoginServer,
  openSecretField,
  querySaveBar,
  saveBarOf,
  secretBox,
  secretInput,
  serveLoginServer,
} from "../../testing/loginServerPage";
import { envelope, network } from "../../testing/network";
import { clientIdField, issuerField, nameField, openMore } from "../../testing/newLoginServerPage";
import { renderPage } from "../../testing/render";
import { LoginServerPage } from "./LoginServerPage";

const LOGIN_REDIRECT = "로그인을 마치고 돌아오는 주소 (Redirect URI)";
const CONNECTION_HELP =
  "로그인 서버 주소나 클라이언트 식별자를 고치면 비밀 값도 새로 넣어야 저장된다.";
const CHANGE_HELP = "저장하면 앞의 값은 사라진다. 그만두면 지금 값을 그대로 쓴다.";

const addressRow = () => screen.getByRole("group", { name: LOGIN_REDIRECT });

describe("읽는 동안과 읽지 못했을 때", () => {
  test("받아 오는 중이면 그렇다고 말한다", () => {
    network.use(http.get(oneLoginServer("corp"), () => delay("infinite")));

    renderPage(<LoginServerPage name="corp" />);

    expect(screen.getByRole("status").textContent).toBe("로그인 서버를 불러오는 중이다.");
  });

  test("없는 이름이면 그렇다고 말하고 목록으로 가는 링크만 둔다", async () => {
    network.use(
      http.get(oneLoginServer("corp"), () =>
        HttpResponse.json(envelope("not_found", "없다"), { status: 404 }),
      ),
    );

    renderPage(<LoginServerPage name="corp" />);

    expect((await screen.findByRole("alert")).textContent).toBe("이 이름의 로그인 서버가 없다.");
    expect(screen.getByRole("link", { name: "로그인 서버 목록" }).getAttribute("href")).toBe(
      "/login-servers",
    );
    expect(screen.queryByRole("button", { name: "다시 불러오기" })).toBeNull();
  });

  test("읽지 못했으면 까닭을 말하고 다시 불러오면 화면이 선다", async () => {
    network.use(
      http.get(oneLoginServer("corp"), () => new HttpResponse("broken", { status: 500 }), {
        once: true,
      }),
    );
    renderPage(<LoginServerPage name="corp" />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "로그인 서버를 불러오지 못했다. 잠시 뒤 다시 불러온다.",
    );
    serveLoginServer("corp", detailOf());

    await userEvent.setup().click(screen.getByRole("button", { name: "다시 불러오기" }));

    expect(await screen.findByRole("textbox", { name: /^이름/ })).toBeTruthy();
  });
});

describe("머리", () => {
  test("목록으로 가는 링크, 이름, 쓰는 사이트, 마지막으로 바꾼 때와 계정이 선다", async () => {
    const detail = detailOf();
    serveLoginServer("corp", detail);
    await openLoginServer();

    expect(screen.getByRole("link", { name: "로그인 서버 목록" }).getAttribute("href")).toBe(
      "/login-servers",
    );
    expect(screen.getByRole("link", { name: "help-center" }).getAttribute("href")).toBe(
      "/sites/help-center",
    );
    expect(screen.getByRole("link", { name: "intranet" }).getAttribute("href")).toBe(
      "/sites/intranet",
    );
    const header = screen.getByRole("banner");
    expect(header.textContent).toContain("쓰는 사이트 help-center, intranet");
    expect(header.textContent).toContain(
      `마지막으로 바꾼 때 ${formatChangedAt("2026-12-22T05:10:00Z")} ops-lead`,
    );
  });

  test("쓰는 사이트가 없으면 없음이라고 적고 바꾼 기록이 없으면 그 줄이 없다", async () => {
    serveLoginServer("corp", detailOf({ sites: [], last_changed_at: null, last_changed_by: null }));
    await openLoginServer();

    const header = screen.getByRole("banner");
    expect(header.textContent).toContain("쓰는 사이트 없음");
    expect(header.textContent).not.toContain("마지막으로 바꾼 때");
  });
});

describe("저장해 둔 값", () => {
  test("등록 양식에 저장해 둔 값을 채워 보이고 저장 띠는 없다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();

    expect(nameField()).toHaveProperty("value", "corp");
    expect(issuerField()).toHaveProperty("value", "https://login.example.com");
    expect(clientIdField()).toHaveProperty("value", "agent-os-portal");
    expect(openSecretField()).toBeNull();
    expect(querySaveBar()).toBeNull();
    await openMore(user);
    expect(screen.getByRole("textbox", { name: "유지하는 시간(분)" })).toHaveProperty(
      "value",
      "480",
    );
    expect(screen.getByRole("textbox", { name: /^로그인 서버에 요청할 정보/ })).toHaveProperty(
      "value",
      "openid profile",
    );
  });

  test("유지 시간이 로그인 서버가 정한 시간이면 길이 칸이 없고 그 선택지가 골라져 있다", async () => {
    serveLoginServer("corp", detailOf({ session: "id_token", session_minutes: null }));
    const user = await openLoginServer();
    await openMore(user);

    expect(screen.getByRole("radio", { name: /^로그인 서버가 정한 시간까지/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(screen.queryByRole("textbox", { name: "유지하는 시간(분)" })).toBeNull();
    expect(querySaveBar()).toBeNull();
  });

  test("등록할 주소가 저장해 둔 이름으로 서고 이름을 고치면 따라 바뀐다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    expect(addressRow().textContent).toContain("/portal/login/corp/callback");

    await user.type(nameField(), "-2");

    expect(addressRow().textContent).toContain("/portal/login/corp-2/callback");
  });

  test("키보드 차례는 돌아가는 링크, 쓰는 사이트, 더 보기, 복사, 이름, 값 셋, 나머지 설정이다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    const expected = [
      screen.getByRole("link", { name: "로그인 서버 목록" }),
      screen.getByRole("link", { name: "help-center" }),
      screen.getByRole("link", { name: "intranet" }),
      screen.getByRole("button", { name: "더 보기" }),
      screen.getByRole("button", { name: `복사: ${LOGIN_REDIRECT}` }),
      nameField(),
      issuerField(),
      clientIdField(),
      changeSecretButton(),
      screen.getByRole("button", { name: "나머지 설정" }),
    ];
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    for (const element of expected) {
      await user.tab();
      expect(document.activeElement).toBe(element);
    }
  });

  test("바뀐 칸이 있으면 나머지 설정 다음에 저장 띠의 되돌리기와 저장이 선다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    screen.getByRole("button", { name: "나머지 설정" }).focus();

    await user.tab();
    expect(document.activeElement).toBe(
      within(saveBarOf()).getByRole("button", { name: "되돌리기" }),
    );
    await user.tab();
    expect(document.activeElement).toBe(within(saveBarOf()).getByRole("button", { name: "저장" }));
  });
});

describe("비밀 값 칸", () => {
  test("저장해 둔 것이 있으면 값 대신 설정됨과 바꾸기를 보인다", async () => {
    serveLoginServer("corp", detailOf());
    await openLoginServer();

    expect(secretBox().textContent).toContain("설정됨");
    expect(secretBox().textContent).not.toContain("••");
    expect(screen.getByText("저장한 값은 다시 보여 주지 않는다.")).toBeTruthy();
    expect(changeSecretButton().textContent).toBe("바꾸기");
    expect(openSecretField()).toBeNull();
  });

  test("바꾸기를 누르면 빈 칸이 열리고 초점이 그 칸에 가며 연 것만으로는 바뀜이 아니다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();

    await user.click(changeSecretButton());

    expect(secretInput()).toHaveProperty("value", "");
    expect(secretInput().getAttribute("type")).toBe("password");
    expect(secretInput().getAttribute("autocomplete")).toBe("new-password");
    expect(document.activeElement).toBe(secretInput());
    expect(screen.getByText(CHANGE_HELP)).toBeTruthy();
    expect(querySaveBar()).toBeNull();
  });

  test("글자를 적으면 바뀜이 붙고 저장 띠의 수에 든다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.click(changeSecretButton());

    await user.type(secretInput(), "new-secret");

    expect(screen.getByLabelText(/^비밀 값 \(Client Secret\) 바뀜$/)).toBeTruthy();
    expect(saveBarOf().textContent).toContain("바뀐 칸 1개");
  });

  test("그만두기를 누르면 넣은 값을 버리고 닫으며 초점이 바꾸기로 간다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.click(changeSecretButton());
    await user.type(secretInput(), "new-secret");

    await user.click(cancelSecretButton());

    expect(openSecretField()).toBeNull();
    expect(document.activeElement).toBe(changeSecretButton());
    expect(querySaveBar()).toBeNull();
    await user.click(changeSecretButton());
    expect(secretInput()).toHaveProperty("value", "");
  });

  test.each([
    { label: "로그인 서버 주소", field: issuerField },
    { label: "클라이언트 식별자", field: clientIdField },
  ])("$label 를 고치면 칸이 스스로 열리고 초점은 옮기지 않는다", async ({ field }) => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();

    await user.type(field(), "x");

    expect(secretInput()).toBeTruthy();
    expect(screen.getByText(CONNECTION_HELP)).toBeTruthy();
    expect(noCancelSecretButton()).toBeNull();
    expect(document.activeElement).toBe(field());
  });

  test("고친 칸을 저장해 둔 값으로 되돌리면 닫힌다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(issuerField(), "x");

    await user.type(issuerField(), "{Backspace}");

    expect(openSecretField()).toBeNull();
    expect(secretBox().textContent).toContain("설정됨");
  });

  test("그사이 비밀 값을 적었으면 되돌려도 닫지 않고 그만두기를 보인다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(issuerField(), "x");
    await user.type(secretInput(), "new-secret");

    await user.type(issuerField(), "{Backspace}");

    expect(secretInput()).toHaveProperty("value", "new-secret");
    expect(screen.getByText(CHANGE_HELP)).toBeTruthy();
    expect(cancelSecretButton()).toBeTruthy();
  });

  test("다시 넣어야 하는 항목은 처음부터 열려 있고 그만두기가 없다", async () => {
    serveLoginServer("corp", detailOf({ secret_state: "must_reenter" }));
    await openLoginServer();

    expect(screen.getByText("다시 넣어야 함")).toBeTruthy();
    expect(secretInput()).toHaveProperty("value", "");
    expect(noCancelSecretButton()).toBeNull();
    expect(
      screen.getByText(
        "저장해 둔 값을 풀지 못한다. 위젯 테스트 페이지의 서명 키가 바뀌면 이렇게 된다. 회사에서 받은 값을 다시 넣는다.",
      ),
    ).toBeTruthy();
    expect(querySaveBar()).toBeNull();
  });

  test("확인하지 못한 항목은 그 말과 까닭을 보이고 바꾸기를 둔다", async () => {
    serveLoginServer("corp", detailOf({ secret_state: "unknown" }));
    await openLoginServer();

    expect(secretBox().textContent).toContain("확인하지 못함");
    expect(
      screen.getByText(
        "위젯 테스트 페이지의 서버가 답하지 않아 쓸 수 있는 값인지 확인하지 못했다. 저장해 둔 값은 그대로 있다.",
      ),
    ).toBeTruthy();
    expect(changeSecretButton()).toBeTruthy();
  });

  test("확인하지 못한 항목의 바꾸기를 누르면 빈 칸이 열리고 초점이 간다", async () => {
    serveLoginServer("corp", detailOf({ secret_state: "unknown" }));
    const user = await openLoginServer();

    await user.click(changeSecretButton());

    expect(secretInput()).toHaveProperty("value", "");
    expect(document.activeElement).toBe(secretInput());
    expect(screen.getByText(CHANGE_HELP)).toBeTruthy();
  });

  test("상태 상자의 글은 화면 읽기 프로그램이 칸의 이름과 함께 읽는다", async () => {
    serveLoginServer("corp", detailOf());
    await openLoginServer();

    expect(within(secretBox()).getByText("설정됨")).toBeTruthy();
    expect(screen.getByRole("group", { name: "비밀 값 (Client Secret)" })).toBeTruthy();
  });
});
