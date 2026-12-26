// 로그인 서버 저장 앞의 확인 창(portal-login-admin 티켓 09, 명세 "저장 띠와 확인 창"). 어느 칸을 고치면 어느 창이 뜨고, 창이 무엇을
// 말하고, "취소"하면 무엇이 남는지 본다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 창을 거쳐 저장한 뒤의 일은
// `LoginServerPage.save.test.tsx` 가 본다.

import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import {
  changeSecretButton,
  detailOf,
  openLoginServer,
  saveButton,
  saved,
  secretInput,
  serveLoginServer,
  serveSave,
} from "../../testing/loginServerPage";
import {
  clientIdField,
  issuerField,
  nameField,
  openMore,
  type User,
} from "../../testing/newLoginServerPage";

const LOGIN_ENDING_TITLE = "저장하면 로그인이 풀린다";
const BAR_LOGINS_END = "저장하면 로그인해 있던 사람의 로그인이 풀린다.";
const LOGINS_END_EVERYONE =
  "이 로그인 서버로 로그인해 있던 사람은 모두 로그인이 풀리고 다시 로그인해야 한다.";

const subjectClaimField = () => screen.getByRole("textbox", { name: /^사람을 구별하는 값의 이름/ });
const dialog = () => screen.getByRole("dialog");
const queryDialog = () => screen.queryByRole("dialog");
const items = () => within(dialog()).getAllByRole("listitem");

async function editSubjectClaim(user: User): Promise<void> {
  await openMore(user);
  await user.type(subjectClaimField(), "x");
}

describe("확인 창이 뜨는 저장", () => {
  test.each([
    {
      label: "이름",
      edit: async (user: User) => user.type(nameField(), "-2"),
      title: "이름을 corp에서 corp-2로 바꿀까",
    },
    {
      label: "로그인 서버 주소",
      edit: async (user: User) => user.type(issuerField(), "x"),
      title: LOGIN_ENDING_TITLE,
    },
    {
      label: "클라이언트 식별자",
      edit: async (user: User) => user.type(clientIdField(), "x"),
      title: LOGIN_ENDING_TITLE,
    },
    { label: "사람을 구별하는 값의 이름", edit: editSubjectClaim, title: LOGIN_ENDING_TITLE },
    // 화면이 서버와 다른 글자를 떼면 서버가 바뀌었다고 보는 저장에 창이 뜨지 않는다. U+FEFF 는 서버가 값으로 남긴다.
    {
      label: "사람을 구별하는 값의 이름 끝의 U+FEFF",
      edit: async (user: User) => {
        await openMore(user);
        await user.type(subjectClaimField(), "\uFEFF");
      },
      title: LOGIN_ENDING_TITLE,
    },
    // U+0085 는 서버가 떼어 새 이름은 corp-2 다.
    {
      label: "끝에 U+0085 가 붙은 이름",
      edit: async (user: User) => user.type(nameField(), "-2\u0085"),
      title: "이름을 corp에서 corp-2로 바꿀까",
    },
  ])("$label 를 고친 저장은 창이 먼저 묻고 요청은 아직 나가지 않는다", async ({ edit, title }) => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await edit(user);

    await user.click(saveButton());

    expect(screen.getByRole("dialog", { name: title })).toBeTruthy();
    expect(bodies).toEqual([]);
  });

  test.each([
    {
      label: "비밀 값을 보내는 방법",
      edit: async (user: User) => {
        await openMore(user);
        await user.click(screen.getByRole("radio", { name: /^요청의 본문에 싣는다/ }));
      },
    },
    {
      label: "요청할 정보",
      edit: async (user: User) => {
        await openMore(user);
        await user.type(
          screen.getByRole("textbox", { name: /^로그인 서버에 요청할 정보/ }),
          " email",
        );
      },
    },
    {
      label: "유지 시간의 기준",
      edit: async (user: User) => {
        await openMore(user);
        await user.click(screen.getByRole("radio", { name: /^로그인 서버가 정한 시간까지/ }));
      },
    },
    {
      label: "유지 시간",
      edit: async (user: User) => {
        await openMore(user);
        await user.type(screen.getByRole("textbox", { name: "유지하는 시간(분)" }), "0");
      },
    },
    {
      label: "로그아웃 방식",
      edit: async (user: User) => {
        await openMore(user);
        await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));
      },
    },
    {
      label: "비밀 값",
      edit: async (user: User) => {
        await user.click(changeSecretButton());
        await user.type(secretInput(), "new-secret");
      },
    },
    // 서버는 앞뒤 공백을 떼고 견주어 이름은 그대로다.
    { label: "이름 끝의 빈칸", edit: async (user: User) => user.type(nameField(), " ") },
  ])("$label 만 고친 저장은 묻지 않고 바로 나간다", async ({ edit }) => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await edit(user);
    // 묻지 않는 저장이면 저장 띠도 로그인이 풀린다고 말하지 않는다.
    expect(screen.queryByText(BAR_LOGINS_END)).toBeNull();

    await user.click(saveButton());

    expect(queryDialog()).toBeNull();
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });

  // 서버가 거절하는 이름이라 아무것도 바뀌지 않는다. 물을 것이 없고 거절을 칸 아래에 보인다.
  test.each([
    { label: "비운 이름", edit: async (user: User) => user.clear(nameField()) },
    { label: "꼴이 틀린 이름", edit: async (user: User) => user.type(nameField(), " 2") },
  ])("$label 으로 고친 저장은 묻지 않고 보낸다", async ({ edit }) => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await edit(user);

    await user.click(saveButton());

    expect(queryDialog()).toBeNull();
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });
});

describe("저장하면 로그인이 풀린다 창", () => {
  test.each([
    {
      label: "한 칸",
      edit: async (user: User) => user.type(issuerField(), "x"),
      reason: "로그인 서버 주소를 고쳤다.",
    },
    {
      label: "두 칸",
      edit: async (user: User) => {
        await user.type(issuerField(), "x");
        await user.type(clientIdField(), "x");
      },
      reason: "로그인 서버 주소와 클라이언트 식별자를 고쳤다.",
    },
    {
      label: "세 칸",
      edit: async (user: User) => {
        await user.type(issuerField(), "x");
        await user.type(clientIdField(), "x");
        await editSubjectClaim(user);
      },
      reason: "로그인 서버 주소, 클라이언트 식별자, 사람을 구별하는 값의 이름을 고쳤다.",
    },
  ])(
    "$label 을 고치면 그 이름을 모두 들고 다시 로그인해야 한다고 말한다",
    async ({ edit, reason }) => {
      serveLoginServer("corp", detailOf());
      const user = await openLoginServer();
      await edit(user);

      await user.click(saveButton());

      expect(dialog().textContent).toContain(`${reason} ${LOGINS_END_EVERYONE}`);
    },
  );

  test("쓰는 사이트가 없어도 묻는다", async () => {
    serveLoginServer("corp", detailOf({ sites: [] }));
    const user = await openLoginServer();
    await user.type(issuerField(), "x");

    await user.click(saveButton());

    expect(screen.getByRole("dialog", { name: LOGIN_ENDING_TITLE })).toBeTruthy();
  });

  test("저장을 누르면 요청이 나가고 창이 닫힌다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved(detailOf({ save_number: "8" })));
    const user = await openLoginServer();
    await user.type(issuerField(), "x");
    await user.click(saveButton());

    await user.click(within(dialog()).getByRole("button", { name: "저장" }));

    expect(queryDialog()).toBeNull();
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });

  test.each([
    { how: "취소를 누르면", close: async (user: User) => user.click(cancelButton()) },
    { how: "Esc 를 누르면", close: async (user: User) => user.keyboard("{Escape}") },
  ])("$how 요청이 나가지 않고 고친 값이 남는다", async ({ close }) => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await user.type(issuerField(), "x");
    await user.click(saveButton());

    await close(user);

    expect(queryDialog()).toBeNull();
    expect(bodies).toEqual([]);
    expect(issuerField()).toHaveProperty("value", "https://login.example.comx");
    expect(document.activeElement).toBe(saveButton());
  });
});

const cancelButton = () => within(dialog()).getByRole("button", { name: "취소" });

describe("이름 바꾸기 창", () => {
  test("로그인이 풀림, 새 주소 등록, 사이트 주소 고침의 셋을 말한다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    const [logins, register, sites] = items();
    expect(items()).toHaveLength(3);
    expect(logins?.textContent).toBe("이 로그인 서버로 로그인해 있던 사람은 모두 로그인이 풀린다.");
    expect(register?.textContent).toContain(
      "회사의 로그인 서버에 새 주소를 등록할 때까지 아무도 로그인하지 못한다.",
    );
    expect(register?.textContent).toContain(
      "https://agent.example.com/portal/login/corp-2/callback",
    );
    expect(register?.textContent).not.toContain("/done");
    expect(within(dialog()).getByRole("button", { name: "복사: 새로 등록할 주소" })).toBeTruthy();
    expect(sites?.textContent).toBe(
      "사이트 help-center, intranet의 로그인 주소와 로그아웃 주소도 새 이름으로 함께 고친다. 직접 적어 둔 주소는 그대로 둔다.",
    );
  });

  test("로그인 서버에서도 함께 로그아웃하면 새 주소 둘과 복사 단추 둘을 보인다", async () => {
    serveLoginServer("corp", detailOf({ logout: "login_server" }));
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    const register = items()[1];
    expect(register?.textContent).toContain(
      "회사의 로그인 서버에 새 주소 둘을 등록할 때까지 아무도 로그인하지 못하고, 로그아웃한 뒤 돌아오지 못할 수 있다.",
    );
    expect(register?.textContent).toContain(
      "https://agent.example.com/portal/login/corp-2/callback",
    );
    expect(register?.textContent).toContain("https://agent.example.com/portal/logout/corp-2/done");
    expect(within(dialog()).getAllByRole("button", { name: /^복사: / })).toHaveLength(2);
  });

  test("저장할 로그아웃 방식을 보고 주소의 수를 정한다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await openMore(user);
    await user.click(screen.getByRole("radio", { name: /^로그인 서버에서도 함께/ }));

    await user.click(saveButton());

    expect(within(dialog()).getAllByRole("button", { name: /^복사: / })).toHaveLength(2);
  });

  test("주소의 틀을 얻지 못했으면 주소와 복사 단추 없이 말한다", async () => {
    serveLoginServer("corp", detailOf({ logout: "login_server" }, null));
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    expect(items()[1]?.textContent).toBe(
      "회사의 로그인 서버에 새 주소를 등록할 때까지 아무도 로그인하지 못한다.",
    );
    expect(within(dialog()).queryByRole("button", { name: /^복사: / })).toBeNull();
  });

  test("쓰는 사이트가 없으면 사이트 줄이 없다", async () => {
    serveLoginServer("corp", detailOf({ sites: [] }));
    const user = await openLoginServer();
    await user.type(nameField(), "-2");

    await user.click(saveButton());

    expect(items()).toHaveLength(2);
    expect(dialog().textContent).not.toContain("사이트");
  });

  test("이름과 함께 로그인이 풀리는 칸을 고치면 창 하나가 첫 줄에서 모아 말한다", async () => {
    serveLoginServer("corp", detailOf());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await user.type(issuerField(), "x");

    await user.click(saveButton());

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(items()[0]?.textContent).toBe(
      "이름과 로그인 서버 주소를 고쳤다. 이 로그인 서버로 로그인해 있던 사람은 모두 로그인이 풀린다.",
    );
  });

  test.each([
    { how: "취소를 누르면", close: async (user: User) => user.click(cancelButton()) },
    { how: "Esc 를 누르면", close: async (user: User) => user.keyboard("{Escape}") },
  ])("$how 요청이 나가지 않고 적은 새 이름이 남는다", async ({ close }) => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await user.click(saveButton());

    await close(user);

    expect(queryDialog()).toBeNull();
    expect(bodies).toEqual([]);
    expect(nameField()).toHaveProperty("value", "corp-2");
  });

  test("이름 바꾸고 저장을 누르면 새 이름을 보낸다", async () => {
    serveLoginServer("corp", detailOf());
    const bodies = serveSave("corp", () => saved());
    const user = await openLoginServer();
    await user.type(nameField(), "-2");
    await user.click(saveButton());

    await user.click(within(dialog()).getByRole("button", { name: "이름 바꾸고 저장" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ name: "corp-2" });
  });
});
