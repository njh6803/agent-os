// 서버의 거절 줄을 칸 아래의 글로 옮기는 규칙(portal-login-admin 티켓 07). 글의 원천은 명세 "문구"와 사이트 화면의 글이다.

import type { components } from "@agent-os/widget-admin-client";
import { describe, expect, test } from "vitest";
import { loginServerErrorsOf, type LoginServerField } from "./violations";

type Reason = components["schemas"]["Reason"];

const violation = (field: string, reason: Reason) => ({
  field: `body.${field}`,
  message: "rejected",
  reason,
  site: null,
});

const textOf = (field: LoginServerField, reason: Reason): string | undefined =>
  loginServerErrorsOf([violation(field, reason)])?.get(field);

describe("칸마다의 거절 글", () => {
  test.each<[LoginServerField, Reason, string]>([
    ["name", "required", "비워 둘 수 없다."],
    [
      "name",
      "bad_format",
      "영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자로 적는다.",
    ],
    ["name", "name_taken", "이 이름의 로그인 서버가 이미 있다."],
    ["issuer", "required", "비워 둘 수 없다."],
    ["issuer", "too_long", "2,000자까지 적을 수 있다."],
    [
      "issuer",
      "not_url",
      "https://로 시작하는 주소를 넣는다. 주소에 사용자 이름과 비밀번호, ?와 # 뒤의 글을 넣지 않는다.",
    ],
    [
      "issuer",
      "url_userinfo",
      "https://로 시작하는 주소를 넣는다. 주소에 사용자 이름과 비밀번호, ?와 # 뒤의 글을 넣지 않는다.",
    ],
    ["client_id", "required", "비워 둘 수 없다."],
    ["client_id", "too_long", "200자까지 적을 수 있다."],
    [
      "client_id",
      "bad_format",
      "영문, 숫자, 기호로 된 한 줄만 받는다. 복사할 때 다른 글자가 섞이지 않았는지 본다.",
    ],
    ["client_secret", "required", "비밀 값을 넣는다."],
    ["client_secret", "too_long", "2,000자까지 적을 수 있다."],
    [
      "client_secret",
      "bad_format",
      "영문, 숫자, 기호로 된 한 줄만 받는다. 복사할 때 다른 글자가 섞이지 않았는지 본다.",
    ],
    ["session_minutes", "required", "1에서 43200 사이의 수를 넣는다."],
    ["session_minutes", "out_of_range", "1에서 43200 사이의 수를 넣는다."],
    ["subject_claim", "required", "비워 둘 수 없다."],
    ["subject_claim", "bad_format", "한 줄로 적는다."],
    ["subject_claim", "too_long", "100자까지 적을 수 있다."],
    ["scopes", "required", "openid가 들어 있어야 한다."],
    ["scopes", "bad_format", "빈칸으로 가른 영문 글자만 받는다."],
    ["scopes", "too_long", "1,000자까지 적을 수 있다."],
  ])("%s 칸의 %s", (field, reason, text) => {
    expect(textOf(field, reason)).toBe(text);
  });

  test("옮길 수 없는 까닭이나 모르는 칸이 하나라도 있으면 아무것도 옮기지 않는다", () => {
    expect(loginServerErrorsOf([violation("issuer", "malformed")])).toBeNull();
    expect(loginServerErrorsOf([violation("logout", "bad_format")])).toBeNull();
    expect(
      loginServerErrorsOf([
        violation("name", "name_taken"),
        violation("client_id", "issuer_taken"),
      ]),
    ).toBeNull();
    expect(
      loginServerErrorsOf([{ ...violation("name", "required"), field: "query.name" }]),
    ).toBeNull();
    expect(loginServerErrorsOf([])).toBeNull();
  });
});
