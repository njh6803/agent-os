// 적은 글에서 앞뒤를 떼고 판정하는 자리는 서버가 떼는 글자를 떼야 한다(portal-login-admin 티켓 09). U+0085 는 서버(파이썬
// `str.strip()`)가 떼고 자바스크립트 `trim()` 은 남긴다. 떼는 글자의 목록은 `site-form/address.test.ts` 가 본다. 확인 창이 뜨는지는
// 화면 시험(`LoginServerPage.confirm.test.tsx`)이 본다.

import { expect, test } from "vitest";
import { registrationAddresses } from "./addresses";
import { NEW_LOGIN_SERVER_FORM, type LoginServer } from "./form";
import { initialLoginServerState, reduce } from "./state";
import { moreSummary } from "./summary";

const SERVER_ONLY_SPACE = "\u0085";

const CORP: LoginServer = {
  name: "corp",
  method: "oidc",
  issuer: "https://login.example.com",
  client_id: "agent-os-portal",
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
};

test("회사에 등록할 주소의 이름은 서버가 저장할 이름이다", () => {
  const addresses = {
    accepted_by_sites: true,
    login: "https://agent.example.com/portal/login/{name}",
    login_callback: "https://agent.example.com/portal/login/{name}/callback",
    logout: "https://agent.example.com/portal/logout/{name}",
    logout_done: "https://agent.example.com/portal/logout/{name}/done",
  };

  const [login] = registrationAddresses(addresses, `corp${SERVER_ONLY_SPACE}`, "local") ?? [];

  expect(login?.url).toBe("https://agent.example.com/portal/login/corp/callback");
});

test("서버가 떼는 글자만 더 적은 이름은 저장 실패 때 이름을 바꾼 것으로 말하지 않는다", () => {
  const opened = initialLoginServerState({ edit: { name: `corp${SERVER_ONLY_SPACE}` } }, CORP);

  const failed = reduce(opened, { type: "not-saved", outcome: { kind: "portal-unavailable" } });

  expect(failed.notice).toBe("portal-unavailable");
});

test("서버가 떼는 글자만 더 적은 사람을 구별하는 값의 이름은 요약에서 기본값이다", () => {
  const summary = moreSummary({
    ...NEW_LOGIN_SERVER_FORM,
    subject_claim: `sub${SERVER_ONLY_SPACE}`,
  });

  expect(summary).toContain("모두 기본값이다.");
});
