// HTTP 요청 처리기. 요청 값(메서드, 경로, 질의, 헤더, 쿠키)과 처리 값(`PortalContext`)을 받아 응답 값(상태, 헤더, 본문)을 내는
// 순수 함수 하나다. 소켓에 거는 일은 `serve.ts` 가 하고, 여기는 `node:http` 를 모른다. 그래서 시험이 요청을 값으로 만들어
// 부르고 시계와 UUID 만들기를 고정한다(pilot-portal 명세 "HTTP 요청 처리기와 서버"). 서버 코드와 시험은 전역 `fetch` 를 직접
// 부르지 않는다(로그인 서버를 부르는 라이브러리는 기본값으로 전역 `fetch` 를 쓴다. `oidc.ts`).
//
// 경로는 `GET /` 의 302, 페이지 `GET /portal/`, 메모리의 정적 파일, 글꼴 `GET /portal/fonts/<이름>`, `GET /portal/health`,
// 사이트마다의 `POST /portal/sites/<이름>/acknowledgement`(쿠키를 남긴다)와 `POST /portal/sites/<이름>/token`(신원 확인 방식과
// 로그인 상태와 고지 확인에 따라 토큰이나 상태를 JSON 으로 답한다), 로그인 서버 항목마다의 `POST /portal/logout/<항목>`(창 없이
// 로그아웃), `GET /portal/logout/<항목>`(새 창의 로그아웃)과 `GET /portal/logout/<항목>/done`(로그아웃한 페이지),
// `GET /portal/login/<항목>`(로그인의 들르는 페이지), `POST /portal/login/<항목>/start`(로그인의 "시작"), 로그인 서버가 사람을
// 돌려보내는 `GET /portal/login/<항목>/callback`("돌아온 요청", `login-callback.ts`)이다. 경로의 글자는 `paths.ts` 가 한 곳에서
// 정한다. 쿠키 값과 토큰은 응답에만 싣고 어디에도 기록하지 않는다(ADR 0050 결정 "기록"). `/portal/` 밖에 위젯 관리
// 서버가 부르는 안쪽 길 셋이 더 있다. 사이트가 열리는지 묻는 `POST /internal/site-openness`, 로그인 서버의 비밀 값을 암호화하는
// `POST /internal/login-server-secret`, 항목의 상태와 등록할 주소를 묻는 `POST /internal/login-server-states` 다.
//
// 위젯 테스트 페이지와 정적 파일은 `Cache-Control: no-cache` 와 내용 해시의 `ETag` 를 달고 조건부 요청에 304 로 답한다. 새 창의
// 페이지는 `no-store` 다. 글꼴 파일은 본문 대신 `file` 에 경로를 돌려주고 `serve.ts` 가 흘려보낸다.

import { anonymousCookie, anonymousIdOf } from "./anonymous-cookie.ts";
import type { StaticText } from "./assets.ts";
import type { PortalContext } from "./context.ts";
import type { Cookie } from "./cookies.ts";
import { loginCallback } from "./login-callback.ts";
import { type DenialReason, type LoginState, serverMarkOf } from "./login-cookies.ts";
import type { LoginServer } from "./login-server.ts";
import { loginStartPageHtml, type StartFailure, type WindowPage, windowPageHtml } from "./page.ts";
import {
  CLOSE_WINDOW_SCRIPT,
  FONTS_CSS,
  FONTS_PREFIX,
  HEALTH,
  LOGIN_SERVER_ADDRESS_PATHS,
  LOGIN_SERVER_SECRET,
  LOGIN_SERVER_STATES,
  LOGIN_START_PATH,
  LOGIN_START_SCRIPT,
  loginServerNameIn,
  ME,
  PAGE,
  PAGE_CSS,
  PAGE_SCRIPT,
  REFRESH,
  ROOT,
  SITE_ENDPOINT,
  SITE_OPENNESS,
  SITES_PREFIX,
  THEME_CSS,
} from "./paths.ts";
import {
  answerSecret,
  answerStates,
  parseSecretRequest,
  parseStatesRequest,
} from "./login-server-internal.ts";
import type { OpenSite } from "./site-gate.ts";
import { answerOpenness, parseAskedSites } from "./site-openness.ts";
import { anonymousSubject, signSiteToken, type TokenInput } from "./token.ts";

export interface PortalRequest {
  readonly method: string;
  /** 질의를 뗀 경로. 퍼센트 인코딩은 풀지 않는다. */
  readonly path: string;
  /** 물음표를 포함한 질의. 질의가 없으면 빈 글이다. 퍼센트 인코딩은 풀지 않는다. */
  readonly query: string;
  /** 소문자 이름의 요청 헤더. 같은 이름이 여럿이면 `node:http` 가 이은 한 글이다(`cookie` 는 `; ` 로 잇는다). */
  readonly headers: Readonly<Record<string, string>>;
  readonly cookies: readonly Cookie[];
  /** 요청 본문의 글. 본문을 읽는 끝점(토큰 끝점과 위젯 관리 서버가 부르는 안쪽 길들)만 쓰고, 없으면 빈 글이다. */
  readonly body?: string;
}

export interface PortalResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  /** 주면 본문 대신 이 파일을 흘려보낸다. 이때 `body` 는 비어 있다. */
  readonly file?: string;
  /** 줄마다 하나씩 쓸 `Set-Cookie`. 한 머리로 합치지 않는다(Agent OS 가 낸 갱신 쿠키가 이 길로 간다). */
  readonly setCookies?: readonly string[];
}

/** 모든 응답에 단다. 브라우저가 내용을 추측해 다른 형식으로 읽지 못하게 한다. */
const SECURITY_HEADERS = { "X-Content-Type-Options": "nosniff" } as const;
const TEXT = "text/plain; charset=utf-8";
const JSON_TYPE = "application/json";
const NO_CACHE = "no-cache";

/** 토큰 끝점이 읽는 본문의 상한(바이트). 가장 긴 까닭의 본문이 수십 바이트라 넉넉하다. */
const MAX_REASON_BODY_BYTES = 256;

/**
 * 토큰 요청의 까닭이 "로그인 없이 계속"인지(portal-login 명세 "토큰 끝점의 답"의 "까닭을 받는 법"). 본문은 `{"reason":"…"}` 이고
 * 모르는 칸은 무시한다. 상한을 넘었거나 꼴이 틀렸거나 다른 까닭이면 까닭 없는 요청이다. 페이지 스크립트(`browser/portal.ts`)가
 * 이 꼴을 짓는데 서버 모듈을 import 하지 못해 타입이 둘을 묶지 못한다. e2e(`login.e2e.ts`)가 둘을 함께 본다.
 */
function continuesAnonymously(body: string): boolean {
  if (Buffer.byteLength(body, "utf8") > MAX_REASON_BODY_BYTES) {
    return false;
  }
  try {
    const parsed: unknown = JSON.parse(body);
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      "reason" in parsed &&
      parsed.reason === "continue-anonymous"
    );
  } catch {
    return false;
  }
}

/** 거절 표시의 까닭마다 위젯이 보일 문장(portal-login 명세 "문구"). */
const DENIAL_MESSAGES: Readonly<Record<DenialReason, string>> = {
  "subject-missing": "로그인 서버가 이 계정의 식별자를 알려 주지 않아 로그인할 수 없습니다.",
  "subject-anonymous": "이 계정의 식별자는 쓸 수 없는 글자로 시작해 로그인할 수 없습니다.",
  "subject-invalid":
    "이 계정의 식별자가 너무 길거나 쓸 수 없는 글자가 들어 있어 로그인할 수 없습니다.",
};

/** 페이지 응답의 CSP. 같은 출처의 파일만 싣고 다른 문서가 이 페이지를 틀에 넣지 못한다. */
const PAGE_CSP =
  "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'";

function respond(
  status: number,
  contentType: string,
  body: string,
  extra: Readonly<Record<string, string>> = {},
): PortalResponse {
  return {
    status,
    headers: { ...SECURITY_HEADERS, "Content-Type": contentType, ...extra },
    body,
  };
}

function noContent(): PortalResponse {
  return { status: 204, headers: { ...SECURITY_HEADERS }, body: "" };
}

function notFound(): PortalResponse {
  return respond(404, TEXT, "찾을 수 없습니다.");
}

function methodNotAllowed(allow: string): PortalResponse {
  return respond(405, TEXT, "허용하지 않는 메서드입니다.", { Allow: allow });
}

/** 처리기가 던졌을 때 `serve.ts` 가 내는 응답. 까닭은 싣지 않는다. */
export const SERVER_ERROR: PortalResponse = respond(500, TEXT, "서버 오류입니다.", {
  "Cache-Control": "no-store",
});

export async function handle(
  request: PortalRequest,
  context: PortalContext,
): Promise<PortalResponse> {
  const { path } = request;
  if (path === ME) {
    return noStore(await me(request, context));
  }
  if (path === REFRESH) {
    return noStore(await refresh(request, context));
  }
  if (path === SITE_OPENNESS) {
    return noStore(siteOpenness(request, context));
  }
  if (path === LOGIN_SERVER_SECRET) {
    return noStore(loginServerSecret(request, context));
  }
  if (path === LOGIN_SERVER_STATES) {
    return noStore(loginServerStates(request, context));
  }
  if (path === ROOT) {
    return request.method === "GET" ? redirectToPage(request) : methodNotAllowed("GET");
  }
  if (path === HEALTH) {
    return request.method === "GET"
      ? respond(200, JSON_TYPE, JSON.stringify({ status: "ok" }), {
          "Cache-Control": "no-store",
        })
      : methodNotAllowed("GET");
  }
  if (path.startsWith(SITES_PREFIX)) {
    return noStore(await siteEndpoint(request, context));
  }
  const loggingOut = loginServerNameIn(LOGIN_SERVER_ADDRESS_PATHS.logout, path);
  if (loggingOut !== undefined) {
    return noStore(await logoutEndpoint(request, context, loggingOut));
  }
  if (loginServerNameIn(LOGIN_SERVER_ADDRESS_PATHS.logoutDone, path) !== undefined) {
    return noStore(logoutDonePage(request));
  }
  if (loginServerNameIn(LOGIN_SERVER_ADDRESS_PATHS.login, path) !== undefined) {
    return noStore(loginStartPage(request));
  }
  const starting = loginServerNameIn(LOGIN_START_PATH, path);
  if (starting !== undefined) {
    return noStore(await loginStart(request, context, starting));
  }
  const returning = loginServerNameIn(LOGIN_SERVER_ADDRESS_PATHS.loginCallback, path);
  if (returning !== undefined) {
    return noStore(await callbackEndpoint(request, context, returning));
  }
  if (path.startsWith(FONTS_PREFIX)) {
    return fontFile(request, context, path.slice(FONTS_PREFIX.length));
  }
  const { assets } = context;
  switch (path) {
    case PAGE:
      return staticFile(request, assets.page, { "Content-Security-Policy": PAGE_CSP });
    case PAGE_SCRIPT:
      return staticFile(request, assets.pageScript);
    case CLOSE_WINDOW_SCRIPT:
      return staticFile(request, assets.closeScript);
    case LOGIN_START_SCRIPT:
      return staticFile(request, assets.loginStartScript);
    case PAGE_CSS:
      return staticFile(request, assets.pageCss);
    case THEME_CSS:
      return staticFile(request, assets.themeCss);
    case FONTS_CSS:
      return staticFile(request, assets.fontsCss);
    default:
      return notFound();
  }
}

/** 새 창의 페이지. CSP 는 페이지의 것과 같다. 캐시는 부르는 쪽이 `noStore` 로 막는다. */
function windowPage(status: number, page: WindowPage): PortalResponse {
  return respond(status, "text/html; charset=utf-8", windowPageHtml(page), {
    "Content-Security-Policy": PAGE_CSP,
  });
}

/**
 * 로그아웃(portal-login 명세 "로그아웃"). POST 는 위젯이 창 없이 부르고 GET 은 새 창으로 열린다. 둘 다 운영자 로그인을 보지
 * 않는다. 지울 쿠키를 든 브라우저 자신의 일이고, 짧은 토큰이 끝난 운영자도 로그아웃할 수 있어야 한다.
 */
async function logoutEndpoint(
  request: PortalRequest,
  context: PortalContext,
  serverName: string,
): Promise<PortalResponse> {
  if (request.method === "POST") {
    return silentLogout(request, context, serverName);
  }
  if (request.method === "GET") {
    return windowLogout(request, context, serverName);
  }
  return methodNotAllowed("GET, POST");
}

/**
 * 창 없이 부르기. 쿠키를 지우고 본문 없이 답한다. 항목이 있는지와 쿠키가 있었는지에 따라 답을 달리하지 않고, 항목을 받아 오지도
 * 로그인 서버를 부르지도 않는다.
 */
function silentLogout(
  request: PortalRequest,
  context: PortalContext,
  serverName: string,
): PortalResponse {
  if (!sameOriginAsAgentOs(request)) {
    return forbiddenOrigin();
  }
  return { ...noContent(), setCookies: [context.loginCookies.clearedStateCookie(serverName)] };
}

/**
 * 다른 사이트의 페이지가 일으킨 이동인지. 머리가 없거나 `same-origin`(위젯이 연 창)이거나 `none`(주소창에 적은 이동)이면 아니다.
 */
function movedByOtherSite(request: PortalRequest): boolean {
  const site = request.headers["sec-fetch-site"];
  return site === "cross-site" || site === "same-site";
}

/**
 * 새 창으로 열기. 서명이 맞는 로그인 상태 쿠키를 들고 온 요청에서만 지운다. 들고 오지 않았으면 아무것도 바꾸지 않는다.
 * "로그아웃했다"로 답하지 않는 것은, 위젯 테스트 페이지에서만 로그아웃했다고 알린 창을 새로고침하면 쿠키가 이미 지워져 이
 * 갈래로 오기 때문이다.
 */
async function windowLogout(
  request: PortalRequest,
  context: PortalContext,
  serverName: string,
): Promise<PortalResponse> {
  if (movedByOtherSite(request)) {
    return windowPage(403, "cross-site");
  }
  const serverMark = context.loginCookies.signedStateMark(request.cookies, serverName);
  if (serverMark === undefined) {
    return windowPage(200, "no-login");
  }
  const next = await afterLogout(context, serverName, serverMark);
  const shown = next.kind === "redirect" ? redirect(next.to) : windowPage(200, next.page);
  return { ...shown, setCookies: [context.loginCookies.clearedStateCookie(serverName)] };
}

/** 쿠키를 지운 뒤 창이 갈 곳. 로그아웃한 페이지이거나 로그인 서버의 로그아웃 주소다. */
type AfterLogout =
  | { readonly kind: "page"; readonly page: WindowPage }
  | { readonly kind: "redirect"; readonly to: string };

const show = (page: WindowPage): AfterLogout => ({ kind: "page", page });

/**
 * 명세 "로그아웃"의 표를 차례로 보고 처음 걸리는 줄에서 멈춘다. 지문이 다르면 지금의 항목이 가리키는 로그인 서버가 그 사람이
 * 로그인한 곳이 아닐 수 있어 방식보다 먼저 본다. 로그에는 항목의 이름과 까닭의 갈래만 적는다.
 */
async function afterLogout(
  context: PortalContext,
  serverName: string,
  serverMark: string,
): Promise<AfterLogout> {
  const open = await context.sites.open();
  if (open.kind === "unavailable") {
    return show("settings-unavailable");
  }
  const server = open.loginServers.get(serverName);
  if (server === undefined || serverMarkOf(server) !== serverMark) {
    return show("settings-changed");
  }
  if (server.logout === "local") {
    return show("logged-out");
  }
  const done =
    context.publicOrigin + LOGIN_SERVER_ADDRESS_PATHS.logoutDone.replace("{name}", serverName);
  const address = await context.oidc.logoutAddress(server, done);
  switch (address.kind) {
    case "ok":
      return { kind: "redirect", to: address.url };
    case "unreachable":
      console.error(`로그인 서버 ${serverName}: 설정 문서를 받지 못했다`);
      return show("logout-address-unknown");
    case "mismatch":
      console.error(`로그인 서버 ${serverName}: 받은 설정 문서가 맞지 않는다`);
      return show("logout-address-unknown");
    case "not-announced":
      console.error(`로그인 서버 ${serverName}: 로그아웃 주소를 알리지 않는다`);
      return show("logout-address-not-announced");
  }
}

/** 로그아웃한 페이지의 주소. 로그인 서버가 로그아웃을 마치고 돌려보내는 곳이기도 해 누구에게나 답한다. */
function logoutDonePage(request: PortalRequest): PortalResponse {
  return request.method === "GET" ? windowPage(200, "logged-out") : methodNotAllowed("GET");
}

/**
 * 로그인의 들르는 페이지(portal-login 명세 "로그인 흐름"). 위젯이 새 창으로 여는 주소라 누구에게나 내고 아무 곳도 부르지 않는다.
 * 다른 사이트의 페이지가 일으킨 이동은 여기서 거절한다. 페이지가 뜬 뒤의 "시작"은 그 창을 누가 열었는지 보지 못하므로, 다른
 * 사이트가 새 창을 열어 로그인을 시작시키는 것을 막는 자리는 이 검사 하나다.
 */
function loginStartPage(request: PortalRequest): PortalResponse {
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }
  if (movedByOtherSite(request)) {
    return windowPage(403, "cross-site");
  }
  return respond(200, "text/html; charset=utf-8", loginStartPageHtml(), {
    "Content-Security-Policy": PAGE_CSP,
  });
}

/** "시작"이 로그인 서버로 보내지 못하는 까닭의 답. `status` 로 들르는 페이지의 스크립트가 보일 글을 고른다. */
function startFailure(status: number, failure: StartFailure): PortalResponse {
  return respond(status, JSON_TYPE, JSON.stringify({ status: failure }));
}

/**
 * 로그인의 "시작". 들르는 페이지의 스크립트가 부른다. 요청 출처를 보고, 운영자로 들어왔는지를 묻고, 그다음에야 항목을 받는다.
 * 비밀 값이 풀리지 않는 항목으로는 로그인을 마칠 수 없어 로그인 서버를 부르기 전에 멈춘다. 갈 수 있으면 인가 주소를 답하고,
 * 돌아온 요청이 이 브라우저가 시작한 것인지 확인할 값을 로그인 도중 쿠키로 남긴다. 로그에는 항목의 이름만 적는다.
 */
async function loginStart(
  request: PortalRequest,
  context: PortalContext,
  serverName: string,
): Promise<PortalResponse> {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  if (!sameOriginAsAgentOs(request)) {
    return forbiddenOrigin();
  }
  const who = await context.agentOs.who(request.cookies);
  if (who.kind === "out") {
    return signedOut();
  }
  if (who.kind === "unverified") {
    return unverified();
  }
  const open = await context.sites.open();
  if (open.kind === "unavailable") {
    return settingsUnavailable();
  }
  const server = open.loginServers.get(serverName);
  if (server === undefined) {
    return startFailure(404, "login-server-not-found");
  }
  if (server.openClientSecret() === undefined) {
    console.error(`로그인 서버 ${serverName}: 비밀 값을 풀지 못했다`);
    return startFailure(409, "client-secret-unreadable");
  }
  const redirectUri =
    context.publicOrigin + LOGIN_SERVER_ADDRESS_PATHS.loginCallback.replace("{name}", serverName);
  const begun = await context.oidc.beginLogin(server, redirectUri);
  if (begun.kind === "unreachable") {
    console.error(`로그인 서버 ${serverName}: 설정 문서를 받지 못했다`);
    return startFailure(502, "login-server-unreachable");
  }
  if (begun.kind === "mismatch") {
    console.error(`로그인 서버 ${serverName}: 받은 설정 문서가 맞지 않는다`);
    return startFailure(502, "login-server-mismatch");
  }
  const { url, state, nonce, codeVerifier } = begun.authorization;
  const cookie = context.loginCookies.transactionCookie({
    server,
    operatorName: who.name,
    state,
    nonce,
    codeVerifier,
    nowSeconds: Math.floor(context.now() / 1000),
  });
  return { ...jsonAnswer({ location: url }), setCookies: [cookie] };
}

/**
 * "돌아온 요청". 로그인 서버에서 넘어온 이동이라 다른 사이트가 일으킨 이동을 거절하지 않는다. 주소에 인가 코드가 실려 있어
 * 이 페이지에서 나가는 요청에 주소를 싣지 않게 한다.
 */
async function callbackEndpoint(
  request: PortalRequest,
  context: PortalContext,
  serverName: string,
): Promise<PortalResponse> {
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }
  const { page, setCookies } = await loginCallback(request, context, serverName);
  const shown = windowPage(200, page);
  return {
    ...shown,
    headers: { ...shown.headers, "Referrer-Policy": "no-referrer" },
    setCookies,
  };
}

function redirect(location: string): PortalResponse {
  return {
    status: 302,
    headers: { ...SECURITY_HEADERS, Location: location, "Cache-Control": "no-store" },
    body: "",
  };
}

/** `/` 는 질의를 지킨 채 페이지로 넘긴다. `/portal`(끝 슬래시 없음)은 넘기지 않고 404 다. */
function redirectToPage(request: PortalRequest): PortalResponse {
  return redirect(`${PAGE}${request.query}`);
}

/** `If-None-Match` 가 이 `ETag` 를 들었는지. 약한 표시(`W/`)는 벗기고 `*` 는 늘 맞는다. */
function matches(request: PortalRequest, etag: string): boolean {
  const header = request.headers["if-none-match"];
  if (header === undefined) {
    return false;
  }
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//u, ""))
    .some((tag) => tag === "*" || tag === etag);
}

function notModified(etag: string): PortalResponse {
  return {
    status: 304,
    headers: { ...SECURITY_HEADERS, ETag: etag, "Cache-Control": NO_CACHE },
    body: "",
  };
}

function staticFile(
  request: PortalRequest,
  file: StaticText,
  extra: Readonly<Record<string, string>> = {},
): PortalResponse {
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }
  if (matches(request, file.etag)) {
    return notModified(file.etag);
  }
  return respond(200, file.contentType, file.body, {
    "Cache-Control": NO_CACHE,
    ETag: file.etag,
    ...extra,
  });
}

/** 목록(시작 때 짓는 표)에 있는 이름만 낸다. 경로를 거슬러 오르는 이름도 표에 없어 404 다. */
function fontFile(request: PortalRequest, context: PortalContext, name: string): PortalResponse {
  const font = context.assets.fonts.get(name);
  if (font === undefined) {
    return notFound();
  }
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }
  if (matches(request, font.etag)) {
    return notModified(font.etag);
  }
  return {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "font/woff2",
      "Content-Length": String(font.size),
      "Cache-Control": NO_CACHE,
      ETag: font.etag,
    },
    body: "",
    file: font.path,
  };
}

function noStore(response: PortalResponse): PortalResponse {
  return { ...response, headers: { ...response.headers, "Cache-Control": "no-store" } };
}

const SIGNED_OUT_BODY = JSON.stringify({ status: "signed-out" });
const UNVERIFIED_BODY = JSON.stringify({ status: "unverified" });
/** 사이트의 값을 위젯 관리 서버에서 받아 오지 못했다는 답의 표지. 들어오지 않았다는 답이나 없는 사이트의 답과 다르다. */
const SETTINGS_UNAVAILABLE = "settings-unavailable";
const SETTINGS_UNAVAILABLE_BODY = JSON.stringify({ status: SETTINGS_UNAVAILABLE });

function signedOut(): PortalResponse {
  return respond(401, JSON_TYPE, SIGNED_OUT_BODY);
}

function unverified(): PortalResponse {
  return respond(503, JSON_TYPE, UNVERIFIED_BODY);
}

/** 사이트의 끝점이 사이트의 값을 받아 오지 못했을 때. 갱신으로 풀리는 일이 아니라 401 도 503 도 아니다. */
function settingsUnavailable(): PortalResponse {
  return respond(502, JSON_TYPE, SETTINGS_UNAVAILABLE_BODY);
}

function forbiddenOrigin(): PortalResponse {
  return respond(403, TEXT, "허용하지 않는 출처입니다.");
}

/**
 * `Sec-Fetch-Site` 가 있으면 `same-origin` 만 지나간다. 요청을 낸 브라우저가 이 머리를 스스로 단다. 이 머리가 없으면 오래된
 * 브라우저이거나 브라우저가 아닌 호출이다.
 */
function fetchSiteAllows(request: PortalRequest): boolean {
  const site = request.headers["sec-fetch-site"];
  return site === undefined || site === "same-origin";
}

/**
 * Agent OS 와 같은 규칙(ADR 0062). `Sec-Fetch-Site` 가 있으면 `same-origin` 만 지나가고, 없으면 `Origin` 도 없어야 한다. 쿠키로
 * 일을 시키는 끝점(예: 들어온 사람, 갱신, 토큰, 창 없는 로그아웃)이 다른 사이트에서 일으킨 요청에 답하지 않게 한다.
 */
function sameOriginAsAgentOs(request: PortalRequest): boolean {
  return request.headers["sec-fetch-site"] === undefined
    ? request.headers["origin"] === undefined
    : request.headers["sec-fetch-site"] === "same-origin";
}

/**
 * 들어온 사람. 계정 이름과 그 운영자에게 열린 사이트의 목록이다. 사이트의 값은 로그인을 확인한 뒤에야 위젯 관리 서버에서 받아
 * 온다. 받아 오지 못하면 계정 이름과 그 사실(`status`)을 낸다. 로그인은 확인됐으므로 401 이 아니라 200 이고 페이지는 문으로
 * 돌아가지 않는다. 발급자와 audience 는 싣지 않는다.
 */
async function me(request: PortalRequest, context: PortalContext): Promise<PortalResponse> {
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }
  if (!sameOriginAsAgentOs(request)) {
    return forbiddenOrigin();
  }
  const who = await context.agentOs.who(request.cookies);
  if (who.kind === "out") {
    return signedOut();
  }
  if (who.kind === "unverified") {
    return unverified();
  }
  const open = await context.sites.open();
  if (open.kind === "unavailable") {
    return respond(
      200,
      JSON_TYPE,
      JSON.stringify({ name: who.name, status: SETTINGS_UNAVAILABLE }),
    );
  }
  return respond(
    200,
    JSON_TYPE,
    JSON.stringify({
      name: who.name,
      sites: open.sites.map((site) => ({
        name: site.name,
        widgetName: site.widgetName,
        assurance: site.assurance,
        reportUrl: site.reportUrl ?? null,
      })),
    }),
  );
}

/**
 * 위젯 관리 서버가 부르는 안쪽 길의 공통 규칙. 브라우저가 부르는 길이 아니고 로그인도 보지 않는다. 브라우저가 붙이는
 * `Sec-Fetch-Site` 나 `Origin` 이 하나라도 있으면 값이 무엇이든 거절한다(위젯 관리 서버의 안쪽 길과 같은 규칙이다. Node 의 fetch 는
 * 이 둘을 붙이지 않는다). 거절을 메서드와 본문 해석보다 먼저 가려, 브라우저로 닿은 요청의 본문은 해석하지 않는다(본문을 글로
 * 읽어 넘기는 것은 `serve.ts` 이고 상한을 넘은 본문은 거기서 413 으로 끊긴다). `answer` 가 undefined 면 본문의 꼴이 틀린 것이다.
 * 거절의 답에는 받은 값을 싣지 않는다.
 */
function internalPost(
  request: PortalRequest,
  answer: (body: string) => object | undefined,
): PortalResponse {
  if (request.headers["sec-fetch-site"] !== undefined || request.headers["origin"] !== undefined) {
    return forbiddenOrigin();
  }
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  const answered = answer(request.body ?? "");
  if (answered === undefined) {
    return respond(400, TEXT, "요청의 꼴이 맞지 않습니다.");
  }
  return respond(200, JSON_TYPE, JSON.stringify(answered));
}

/**
 * 사이트가 열리는지 묻는 길(portal-admin 티켓 16). 받은 값을 시작 때 읽은 사이트 파일과 개인 키에 대 보고 사이트마다 열림이나
 * 닫힘(까닭)을 답한다. 사이트의 값을 기억하지 않는다.
 */
function siteOpenness(request: PortalRequest, context: PortalContext): PortalResponse {
  return internalPost(request, (body) => {
    const asked = parseAskedSites(body);
    return asked === undefined ? undefined : answerOpenness(asked, context.judge);
  });
}

/** 로그인 서버의 비밀 값 하나를 암호화한다. 받은 값을 기억하지 않는다. */
function loginServerSecret(request: PortalRequest, context: PortalContext): PortalResponse {
  return internalPost(request, (body) => {
    const asked = parseSecretRequest(body);
    return asked === undefined ? undefined : answerSecret(asked, context.secretSeal);
  });
}

/** 항목마다의 암호화한 글이 풀리는지와 등록할 주소의 틀을 답한다. 푼 값은 돌려주지 않는다. */
function loginServerStates(request: PortalRequest, context: PortalContext): PortalResponse {
  return internalPost(request, (body) => {
    const asked = parseStatesRequest(body);
    return asked === undefined
      ? undefined
      : answerStates(asked, context.secretSeal, context.publicOrigin);
  });
}

/**
 * 갱신. 받은 로그인 쿠키를 Agent OS 의 갱신에 전하고 그 `Set-Cookie` 를 줄마다 그대로 되돌린다. 서버는 스스로 갱신하지 않는다.
 * 화면이 부를 때만 일어난다.
 */
async function refresh(request: PortalRequest, context: PortalContext): Promise<PortalResponse> {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  if (!sameOriginAsAgentOs(request)) {
    return forbiddenOrigin();
  }
  const result = await context.agentOs.refresh(request.cookies);
  if (result.kind === "unverified") {
    return unverified();
  }
  const lines = result.setCookies.length === 0 ? {} : { setCookies: result.setCookies };
  if (result.kind === "rejected") {
    return { ...signedOut(), ...lines };
  }
  return { ...noContent(), ...lines };
}

/**
 * 사이트 끝점은 들어온(운영자로 로그인한) 브라우저에만 답한다. 차례는 이렇다. 요청 출처를 보고(모든 POST 에. 사이트가 있는지와
 * 상관없이 같은 검사를 해야 출처가 어긋난 요청에 사이트가 있는지 드러나지 않는다. 다른 사이트에서 일으킨 요청이 Agent OS 를
 * 부르게 하지도 않는다), 로그인을 묻고, 그다음에야 사이트가 있는지, 메서드가 맞는지를 가린다.
 * 들어오지 않은 브라우저에는 사이트가 있는지도 알리지 않는다.
 */
async function siteEndpoint(
  request: PortalRequest,
  context: PortalContext,
): Promise<PortalResponse> {
  const match = SITE_ENDPOINT.exec(request.path);
  const name = match?.[1];
  const endpoint = match?.[2];
  if (endpoint === undefined) {
    return notFound();
  }
  if (request.method === "POST") {
    const allowed =
      endpoint === "acknowledgement"
        ? fetchSiteAllows(request) && request.headers["origin"] === context.publicOrigin
        : sameOriginAsAgentOs(request);
    if (!allowed) {
      return forbiddenOrigin();
    }
  }
  const who = await context.agentOs.who(request.cookies);
  if (who.kind === "out") {
    return signedOut();
  }
  if (who.kind === "unverified") {
    return unverified();
  }
  // 사이트의 값은 들어온 것이 확인된 요청에서만 받아 온다. 받아 오지 못하면 토큰도 고지 확인의 기록도 내지 않는다.
  const open = await context.sites.open();
  if (open.kind === "unavailable") {
    return settingsUnavailable();
  }
  const site = open.sites.find((candidate) => candidate.name === name);
  if (site === undefined) {
    return notFound();
  }
  return endpoint === "acknowledgement"
    ? acknowledgement(request, context, site)
    : token(request, context, site, { loginServers: open.loginServers, operatorName: who.name });
}

/** 로그인 상태를 읽을 때 `siteEndpoint` 가 넘겨주는 둘. 받아 온 항목의 목록과 지금 들어온 운영자의 계정 이름이다. */
interface LoginLookup {
  readonly loginServers: ReadonlyMap<string, LoginServer>;
  readonly operatorName: string;
}

function cookieFor(id: string, site: OpenSite, context: PortalContext): string {
  return anonymousCookie({ id, siteName: site.name, publicOrigin: context.publicOrigin });
}

/**
 * 고지 확인을 쿠키로 남긴다. 읽는 길은 없다. 확인했는지는 토큰 끝점이 쿠키로 답한다. 세 방식 모두 같은 익명 식별자 쿠키라 익명으로
 * 확인한 브라우저는 로그인한 뒤 다시 확인하지 않는다. 로그인 모드 사이트에서는 그 값이 주체가 되지 않는다.
 */
function acknowledgement(
  request: PortalRequest,
  context: PortalContext,
  site: OpenSite,
): PortalResponse {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  // 출처는 `siteEndpoint` 가 이미 봤다(`Sec-Fetch-Site` 와 `Origin` 을 글자 그대로 공개 출처와 견줌).
  const id = anonymousIdOf(request.cookies) ?? context.newAnonymousId();
  return { ...noContent(), setCookies: [cookieFor(id, site, context)] };
}

function jsonAnswer(body: object): PortalResponse {
  return respond(200, JSON_TYPE, JSON.stringify(body));
}

/** 토큰을 서명한다. `notAfterSeconds` 를 주면 만료 시각이 그 시각을 넘지 않는다. */
function siteToken(
  context: PortalContext,
  site: OpenSite,
  claims: Pick<TokenInput, "subject" | "nowSeconds" | "notAfterSeconds" | "verifiedLogin">,
): string {
  return signSiteToken({
    privateKey: context.privateKey,
    kid: context.kid,
    issuer: site.issuer,
    audience: site.audience,
    ...claims,
  });
}

/**
 * 익명 주체의 답. 확인하지 않았으면 notice-required, 했으면 토큰이고 익명 식별자 쿠키의 만료를 다시 적는다. 토큰에는 운영자의
 * 계정 이름을 싣지 않는다. 만료 시각은 자르지 않는다.
 */
function anonymousAnswer(
  request: PortalRequest,
  context: PortalContext,
  site: OpenSite,
  nowSeconds: number,
): PortalResponse {
  const id = anonymousIdOf(request.cookies);
  if (id === undefined) {
    return jsonAnswer({ status: "notice-required" });
  }
  const signed = siteToken(context, site, { subject: anonymousSubject(id), nowSeconds });
  return { ...jsonAnswer({ token: signed }), setCookies: [cookieFor(id, site, context)] };
}

/**
 * 로그인한 사람의 답. 확인하지 않았으면 notice-required 이고, 했으면 로그인이 끝나는 시각을 넘지 않는 토큰이다. 토큰을 낼 때마다
 * 익명 식별자 쿠키의 만료를 다시 적는다(ADR 0050 결정 "익명 식별자 쿠키"). 그 쿠키가 고지 확인의 기록이라, 적지 않으면 매일 써도
 * 30일 뒤에 고지를 다시 묻는다. 로그인 상태 쿠키는 다시 내지 않는다. 끝나는 시각이 늘어나지 않아야 하기 때문이다. 토큰에는 이름을
 * 싣지 않고 답의 `name` 칸에 싣는다. 토큰에는 로그인 확인 표시를 적고, 둘 다 사이트만 이 브라우저의 익명 주체를 함께 적는다
 * (step-up-login 명세 "위젯 테스트 페이지의 토큰"). 로그인만 받는 방식은 익명 주체의 토큰을 내지 않으므로 적지 않는다.
 */
function signedInAnswer(
  request: PortalRequest,
  context: PortalContext,
  site: OpenSite,
  state: Extract<LoginState, { kind: "present" }>,
  nowSeconds: number,
): PortalResponse {
  const who = { signedIn: true, name: state.name };
  const id = anonymousIdOf(request.cookies);
  if (id === undefined) {
    return jsonAnswer({ status: "notice-required", ...who });
  }
  const signed = siteToken(context, site, {
    subject: state.subject,
    nowSeconds,
    notAfterSeconds: state.endsAtSeconds,
    verifiedLogin: site.assurance === "both" ? { anonymousSubject: anonymousSubject(id) } : {},
  });
  return { ...jsonAnswer({ token: signed, ...who }), setCookies: [cookieFor(id, site, context)] };
}

/** 둘 다 사이트의 `expired` 와 `denied` 는 익명으로도 쓸 수 있다는 표시를 함께 싣는다. */
function anonymousFlag(site: OpenSite): { readonly anonymous?: true } {
  return site.assurance === "both" ? { anonymous: true } : {};
}

/** 답 앞에 쿠키 줄을 더한다. */
function withCookie(response: PortalResponse, line: string): PortalResponse {
  return { ...response, setCookies: [line, ...(response.setCookies ?? [])] };
}

/**
 * 로그인 상태에 따른 답. 둘 다 사이트만 익명 주체로 물러설 수 있고, 로그인이 끝난 둘 다 사이트는 사람이 "로그인 없이 계속"을
 * 누른 요청에서만 로그인 상태 쿠키를 지우고 로그인하지 않은 사람의 답을 낸다. 로그인 상태가 있음이면 다른 탭에서 다시 로그인한
 * 것이라 그 까닭을 보지 않는다.
 */
function loginAnswer(
  request: PortalRequest,
  context: PortalContext,
  site: OpenSite,
  server: LoginServer,
  state: LoginState,
  nowSeconds: number,
): PortalResponse {
  switch (state.kind) {
    case "present":
      return signedInAnswer(request, context, site, state, nowSeconds);
    case "expired":
      return site.assurance === "both" && continuesAnonymously(request.body ?? "")
        ? withCookie(
            anonymousAnswer(request, context, site, nowSeconds),
            context.loginCookies.clearedStateCookie(server.name),
          )
        : jsonAnswer({ status: "expired", ...anonymousFlag(site) });
    case "none":
      return site.assurance === "both"
        ? anonymousAnswer(request, context, site, nowSeconds)
        : jsonAnswer({ status: "signed-out" });
  }
}

/** 로그인을 받는 사이트의 항목. 열린 로그인 사이트는 항목이 있다(`judgeSite`). 없으면 판정과 어긋난 것이라 500 이다. */
function loginServerOf(
  site: OpenSite,
  loginServers: ReadonlyMap<string, LoginServer>,
): LoginServer {
  const server = site.loginServer === undefined ? undefined : loginServers.get(site.loginServer);
  if (server === undefined) {
    throw new Error("열린 로그인 사이트에 로그인 서버 항목이 없다");
  }
  return server;
}

/**
 * 토큰 끝점의 답(portal-login 명세 "토큰 끝점의 답"). 표의 답과 거절은 모두 200 이다. 401 과 503 은 운영자 로그인의 답이라
 * `siteEndpoint` 가 앞에서 냈고 요청 출처도 거기서 봤다. 거절 표시는 표보다 먼저 보고 답한 뒤 지워 한 번만 답한다. 모르는 까닭이
 * 적힌 표시는 지우기만 한다.
 */
function token(
  request: PortalRequest,
  context: PortalContext,
  site: OpenSite,
  { loginServers, operatorName }: LoginLookup,
): PortalResponse {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  const nowSeconds = Math.floor(context.now() / 1000);
  if (site.assurance === "anonymous") {
    return anonymousAnswer(request, context, site, nowSeconds);
  }
  const server = loginServerOf(site, loginServers);
  const denial = context.loginCookies.readDenial(request.cookies, server.name);
  const cleared = context.loginCookies.clearedDenialCookie(server.name);
  if (denial.kind === "known") {
    const message = DENIAL_MESSAGES[denial.reason];
    return {
      ...jsonAnswer({ status: "denied", message, ...anonymousFlag(site) }),
      setCookies: [cleared],
    };
  }
  const state = context.loginCookies.readState(request.cookies, {
    server,
    operatorName,
    nowSeconds,
  });
  const answer = loginAnswer(request, context, site, server, state, nowSeconds);
  return denial.kind === "unknown" ? withCookie(answer, cleared) : answer;
}
