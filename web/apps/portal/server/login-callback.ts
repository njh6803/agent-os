// "돌아온 요청"(portal-login 명세 "로그인 흐름"): 로그인 서버가 사람을 돌려보낸 요청 하나를 받아 새 창에 보일 페이지와 낼 쿠키를
// 정한다. 갈래의 차례는 명세의 표 그대로이고 처음 걸리는 줄에서 멈춘다.
//
// - `state` 가 로그인 도중 쿠키와 다른 요청만 그 쿠키를 지우지 않는다. 남이 만든 주소 하나로 하던 로그인이 끊기지 않고, 뒤에 온
//   맞는 요청이 끝난다. 그 밖의 갈래는 지운다.
// - 로그인 서버를 부르는 것은 도중 값이 맞고 항목이 그대로일 때뿐이다. 운영자 로그인은 보지 않는다. 사람이 로그인 서버의
//   화면에서 눌러 돌아오는 요청에는 `SameSite=Strict` 인 운영자 로그인 쿠키가 실리지 않는다(명세 "로그인 흐름"). 운영자 계정의
//   지문은 로그인 도중 쿠키의 것을 옮긴다.
// - 로그에는 항목의 이름과 까닭의 갈래만 적는다(ADR 0050 "기록"). ID 토큰, 인가 코드, 비밀 값, 식별자, 이름은 적지 않는다.

import type { PortalContext } from "./context.ts";
import type { Cookie } from "./cookies.ts";
import { identify } from "./identity.ts";
import { type LoginTransaction, serverMarkOf } from "./login-cookies.ts";
import type { LoginServer } from "./login-server.ts";
import type { LoginComplete } from "./oidc.ts";
import type { WindowPage } from "./page.ts";

export interface CallbackRequest {
  readonly path: string;
  readonly query: string;
  readonly cookies: readonly Cookie[];
}

export interface CallbackAnswer {
  readonly page: WindowPage;
  readonly setCookies: readonly string[];
}

interface Outcome {
  readonly page: WindowPage;
  /** 로그인 도중 쿠키를 지우는 줄 말고 더 낼 쿠키. */
  readonly setCookies?: readonly string[];
}

export async function loginCallback(
  request: CallbackRequest,
  context: PortalContext,
  serverName: string,
): Promise<CallbackAnswer> {
  const transaction = context.loginCookies.readTransaction(
    request.cookies,
    serverName,
    Math.floor(context.now() / 1000),
  );
  const url = new URL(context.publicOrigin + request.path + request.query);
  if (transaction !== undefined && url.searchParams.get("state") !== transaction.state) {
    return { page: "login-incomplete", setCookies: [] };
  }
  const { page, setCookies = [] } = await finish(url, transaction, context, serverName);
  return {
    page,
    setCookies: [context.loginCookies.clearedTransactionCookie(serverName), ...setCookies],
  };
}

async function finish(
  url: URL,
  transaction: LoginTransaction | undefined,
  context: PortalContext,
  serverName: string,
): Promise<Outcome> {
  const refused = url.searchParams.has("error");
  if (transaction === undefined || (!refused && !url.searchParams.has("code"))) {
    return { page: "login-incomplete" };
  }
  if (refused) {
    return { page: "login-refused" };
  }
  const open = await context.sites.open();
  if (open.kind === "unavailable") {
    return { page: "login-settings-unavailable" };
  }
  const server = open.loginServers.get(serverName);
  if (server === undefined || serverMarkOf(server) !== transaction.serverMark) {
    return { page: "login-settings-changed" };
  }
  const clientSecret = server.openClientSecret();
  if (clientSecret === undefined) {
    console.error(`로그인 서버 ${serverName}: 비밀 값을 풀지 못했다`);
    return { page: "login-secret-unreadable" };
  }
  const completed = await context.oidc.completeLogin(
    {
      issuer: server.issuer,
      clientId: server.clientId,
      clientSecret,
      clientAuth: server.clientAuth,
    },
    {
      url,
      state: transaction.state,
      nonce: transaction.nonce,
      codeVerifier: transaction.codeVerifier,
    },
  );
  if (completed.kind === "unreachable") {
    console.error(`로그인 서버 ${serverName}: 로그인을 확인하는 중에 답하지 않았다`);
    return { page: "login-unreachable" };
  }
  if (completed.kind === "mismatch") {
    console.error(`로그인 서버 ${serverName}: 로그인의 답을 확인하지 못했다`);
    return { page: "login-unverified" };
  }
  return signIn(context, server, transaction, completed);
}

/** 확인한 ID 토큰에서 식별자를 얻어 로그인 상태를 만든다. 얻지 못하면 까닭을 위젯에 알리는 거절 표시를 남긴다. */
function signIn(
  context: PortalContext,
  server: LoginServer,
  transaction: LoginTransaction,
  completed: Extract<LoginComplete, { readonly kind: "ok" }>,
): Outcome {
  const identified = identify(completed.claims, server.subjectClaim);
  if (identified.kind === "denied") {
    console.error(`로그인 서버 ${server.name}: 식별자를 얻지 못했다(${identified.reason})`);
    return {
      page: "login-denied",
      setCookies: [context.loginCookies.denialCookie(server.name, identified.reason)],
    };
  }
  // 로그인 서버를 부르는 데 시간이 걸렸을 수 있어 시각을 다시 읽는다.
  const nowSeconds = Math.floor(context.now() / 1000);
  const endsAtSeconds =
    server.session === "fixed" && server.sessionMinutes !== undefined
      ? nowSeconds + server.sessionMinutes * 60
      : Math.floor(completed.expiresAtSeconds);
  return {
    page: "signed-in",
    setCookies: [
      context.loginCookies.stateCookie({
        server,
        operatorMark: transaction.operatorMark,
        subject: identified.subject,
        name: identified.name,
        endsAtSeconds,
        nowSeconds,
      }),
      context.loginCookies.clearedDenialCookie(server.name),
    ],
  };
}
