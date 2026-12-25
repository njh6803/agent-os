// 사이트 화면과 사이트 등록 화면의 시험이 나눠 쓰는 로그인 서버 목록의 대역(portal-login-admin 티켓 10). 두 화면은 열 때 목록을 한 번
// 받는다. 두 화면의 도우미(`sitePage.tsx`, `newSitePage.tsx`)가 시험마다 빈 목록을 먼저 걸고, 다른 목록이 필요한 시험은 그 뒤에
// `serveLoginServers` 를 다시 불러 덮는다(뒤에 건 처리기가 앞선다).

import { http, HttpResponse } from "msw";
import { network, operatorPath } from "./network";
import { ADDRESSES, loginServerFixture } from "./newLoginServerPage";

export const LOGIN_SERVER_LIST = () => operatorPath("/login-servers");

/** 목록 요청에 이 이름들의 항목을 답한다. 서버는 이름의 차례로 답한다. */
export function serveLoginServers(names: readonly string[]): void {
  network.use(
    http.get(LOGIN_SERVER_LIST(), () =>
      HttpResponse.json({
        login_servers: names.map((name) => loginServerFixture(name)),
        addresses: ADDRESSES,
      }),
    ),
  );
}
