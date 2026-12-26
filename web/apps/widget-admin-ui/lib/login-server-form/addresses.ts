// 회사에 등록할 주소를 주소의 틀과 적는 이름으로 짓는 규칙(portal-login-admin 티켓 07, 명세 "등록할 주소"). 틀은 위젯 테스트 페이지의
// 서버가 이름 자리를 `{name}` 으로 적어 답한다.

import type { components } from "@agent-os/widget-admin-client";
import { trimLikeServer } from "../site-form/address";

type Addresses = components["schemas"]["LoginServerAddresses"];
type Logout = components["schemas"]["LoginServerLogout"];

/** 항목 이름의 꼴(명세 "항목의 칸", 사이트 이름과 같다). 꼴이 틀린 이름으로는 주소를 보이지 않는다. */
const NAME = /^[a-z][a-z0-9-]{1,62}$/;

/** 항목 이름으로 받는 글인가. 앞뒤 공백은 서버가 떼므로 떼고 본다. */
export function isLoginServerName(typed: string): boolean {
  return NAME.test(trimLikeServer(typed));
}

export interface RegistrationAddress {
  readonly label: string;
  /** 주소 전체. 복사하는 글이다. */
  readonly url: string;
  /** 이름 앞뒤의 글. 이름을 또렷하게 그리려고 나눠 둔다. */
  readonly before: string;
  readonly name: string;
  readonly after: string;
}

function addressOf(label: string, template: string, name: string): RegistrationAddress {
  const [before = "", after = ""] = template.split("{name}");
  return { label, url: `${before}${name}${after}`, before, name, after };
}

/** 회사의 로그인 서버에 등록할 주소들. 이름이 비었거나 꼴이 틀리면 null 이다. 이름의 앞뒤 공백은 서버가 떼므로 떼고 본다. */
export function registrationAddresses(
  addresses: Addresses,
  typedName: string,
  logout: Logout,
): readonly RegistrationAddress[] | null {
  if (!isLoginServerName(typedName)) {
    return null;
  }
  const name = trimLikeServer(typedName);
  const login = addressOf(
    "로그인을 마치고 돌아오는 주소 (Redirect URI)",
    addresses.login_callback,
    name,
  );
  return logout === "login_server"
    ? [
        login,
        addressOf(
          "로그아웃하고 돌아오는 주소 (Post-logout Redirect URI)",
          addresses.logout_done,
          name,
        ),
      ]
    : [login];
}
