// HTTP 요청 처리기. 요청 값(메서드, 경로, 질의, 헤더, 쿠키)과 처리 값(`PortalContext`)을 받아 응답 값(상태, 헤더, 본문)을 내는
// 순수 함수 하나다. 소켓에 거는 일은 `serve.ts` 가 하고, 여기는 `node:http` 를 모른다. 그래서 시험이 요청을 값으로 만들어
// 부르고 시계와 UUID 만들기를 고정한다(pilot-portal 명세 "HTTP 요청 처리기와 서버"). 서버 코드와 시험은 전역 `fetch` 를 쓰지
// 않는다.
//
// 경로는 `GET /` 의 302, 페이지 `GET /portal/`, 메모리의 정적 파일 넷, 글꼴 `GET /portal/fonts/<이름>`, `GET /portal/health`,
// 사이트마다의 `POST /portal/sites/<이름>/acknowledgement`(쿠키를 남긴다)와 `POST /portal/sites/<이름>/token`(쿠키가 없으면
// notice-required, 있으면 토큰을 JSON 으로 답한다)이다. 경로의 글자는 `paths.ts` 가
// 한 곳에서 정한다. 쿠키 값과 토큰은 응답에만 싣고 어디에도 기록하지 않는다(ADR 0050 결정 "기록"). `/portal/` 밖에 위젯 관리
// 서버가 부르는 안쪽 길 셋이 더 있다. 사이트가 열리는지 묻는 `POST /internal/site-openness`, 로그인 서버의 비밀 값을 암호화하는
// `POST /internal/login-server-secret`, 항목의 상태와 등록할 주소를 묻는 `POST /internal/login-server-states` 다.
//
// 페이지와 정적 파일은 `Cache-Control: no-cache` 와 내용 해시의 `ETag` 를 달고 조건부 요청에 304 로 답한다. 글꼴 파일은
// 본문 대신 `file` 에 경로를 돌려주고 `serve.ts` 가 흘려보낸다.

import { anonymousCookie, anonymousIdOf } from "./anonymous-cookie.ts";
import type { StaticText } from "./assets.ts";
import type { PortalContext } from "./context.ts";
import type { Cookie } from "./cookies.ts";
import {
  FONTS_CSS,
  FONTS_PREFIX,
  HEALTH,
  LOGIN_SERVER_SECRET,
  LOGIN_SERVER_STATES,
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
import { anonymousSubject, signSiteToken } from "./token.ts";

export interface PortalRequest {
  readonly method: string;
  /** 질의를 뗀 경로. 퍼센트 인코딩은 풀지 않는다. */
  readonly path: string;
  /** 물음표를 포함한 질의. 질의가 없으면 빈 글이다. 퍼센트 인코딩은 풀지 않는다. */
  readonly query: string;
  /** 소문자 이름의 요청 헤더. 같은 이름이 여럿이면 `node:http` 가 이은 한 글이다(`cookie` 는 `; ` 로 잇는다). */
  readonly headers: Readonly<Record<string, string>>;
  readonly cookies: readonly Cookie[];
  /** 요청 본문의 글. 본문을 읽는 끝점(위젯 관리 서버가 부르는 안쪽 길들)만 쓰고, 없으면 빈 글이다. */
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

function noContent(extra: Readonly<Record<string, string>>): PortalResponse {
  return { status: 204, headers: { ...SECURITY_HEADERS, ...extra }, body: "" };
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
  if (path.startsWith(FONTS_PREFIX)) {
    return fontFile(request, context, path.slice(FONTS_PREFIX.length));
  }
  const { assets } = context;
  switch (path) {
    case PAGE:
      return staticFile(request, assets.page, { "Content-Security-Policy": PAGE_CSP });
    case PAGE_SCRIPT:
      return staticFile(request, assets.pageScript);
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

/** `/` 는 질의를 지킨 채 페이지로 넘긴다. `/portal`(끝 슬래시 없음)은 넘기지 않고 404 다. */
function redirectToPage(request: PortalRequest): PortalResponse {
  return {
    status: 302,
    headers: {
      ...SECURITY_HEADERS,
      Location: `${PAGE}${request.query}`,
      "Cache-Control": "no-store",
    },
    body: "",
  };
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
 * 일을 시키는 끝점(들어온 사람, 갱신, 토큰)이 다른 사이트에서 일으킨 요청에 답하지 않게 한다.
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
 * 사이트가 열리는지 묻는 길(portal-admin 티켓 16). 받은 발급자로 시작 때 읽은 사이트 파일과 개인 키에 대 보고 사이트마다 열림이나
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
  return { ...noContent({}), ...lines };
}

/**
 * 사이트 끝점은 들어온(운영자로 로그인한) 브라우저에만 답한다. 차례는 이렇다. 요청 출처를 보고(모든 POST 에. 사이트가 있는지와
 * 상관없이 같은 검사를 해야 출처가 어긋난 요청에 사이트가 있는지 드러나지 않는다. 다른 사이트에서 일으킨 요청이 Agent OS 를
 * 부르게 하지도 않는다), 로그인을 묻고, 그다음에야 사이트가 있는지, 로그인 사이트인지, 메서드가 맞는지를 가린다.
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
  // 로그인 사이트는 메서드와 쿠키와 상관없이 막는다. 로그인은 아직 없다.
  if (site.assurance === "login") {
    return respond(403, TEXT, "이 사이트는 로그인이 필요합니다. 로그인은 아직 제공하지 않습니다.");
  }
  return endpoint === "acknowledgement"
    ? acknowledgement(request, context, site)
    : token(request, context, site);
}

function cookieFor(id: string, site: OpenSite, context: PortalContext): string {
  return anonymousCookie({ id, siteName: site.name, publicOrigin: context.publicOrigin });
}

/** 고지 확인을 쿠키로 남긴다. 읽는 길은 없다. 확인했는지는 토큰 끝점이 쿠키로 답한다. */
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
  return noContent({ "Set-Cookie": cookieFor(id, site, context) });
}

/**
 * 쿠키가 없으면 200 으로 `{"status":"notice-required"}`, 있으면 200 으로 `{"token":"…"}` 를 JSON 으로 낸다. 위젯이 두 답을
 * 그대로 받아 고지 확인 덮개를 그리거나 토큰을 쓴다. 토큰에는 운영자의 계정 이름을 싣지 않는다. 운영자로 들어왔는지는
 * `siteEndpoint` 가 이미 가렸고, 요청 출처도 거기서 봤다.
 */
function token(request: PortalRequest, context: PortalContext, site: OpenSite): PortalResponse {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }
  const id = anonymousIdOf(request.cookies);
  if (id === undefined) {
    return respond(200, JSON_TYPE, JSON.stringify({ status: "notice-required" }));
  }
  const signed = signSiteToken({
    privateKey: context.privateKey,
    kid: context.kid,
    issuer: site.issuer,
    audience: site.audience,
    subject: anonymousSubject(id),
    nowSeconds: Math.floor(context.now() / 1000),
  });
  return respond(200, JSON_TYPE, JSON.stringify({ token: signed }), {
    "Set-Cookie": cookieFor(id, site, context),
  });
}
