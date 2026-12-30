// 위젯 테스트 페이지 e2e 의 가짜 로그인 서버(portal-login 티켓 04, 명세 Testing Decisions (가)). `node:https` 와
// `node:crypto` 로 직접 짠 최소 구현이고 제품 코드가 아니다. 바탕은 프로브
// `.scratch/portal-login/probes/oidc_client/apps/portal/testing/fake-idp.ts` 다.
//
// - 끝점은 설정 문서, 인가 끝점, 토큰 끝점, 공개 키, 로그아웃 끝점이다. 로그아웃 끝점은 그 브라우저의 로그인 세션을 지우고
//   돌아올 주소로 보낸다(portal-login 티켓 08). 확인 화면은 없다.
// - 로그인하는 계정의 주장, ID 토큰의 수명, 창 사이의 연결을 끊는 머리는 시험이 브라우저 문맥에 이 서버의 쿠키로 정한다
//   (`ACCOUNT_COOKIE`, `ID_TOKEN_LIFETIME_COOKIE`, `COOP_COOKIE`). 문맥마다 따로라 시험끼리 섞이지 않는다. 계정 쿠키가 없으면
//   `DEFAULT_ACCOUNT` 이고 수명 쿠키가 없으면 `DEFAULT_ID_TOKEN_SECONDS` 다.
// - 사람이 누르는 로그인 화면은 단추 하나다. 누르면 이 서버의 로그인 세션 쿠키를 두고 돌려보낸다. 세션이 있으면 인가 끝점이
//   화면 없이 곧바로 돌려보낸다(실제 로그인 서버가 그렇게 한다).
// - `/open-login` 은 다른 사이트의 페이지 노릇이다. 단추를 누르면 위젯 테스트 페이지의 로그인 주소를 새 창으로 연다.
// - `/test/calls` 는 설정 문서와 인가 끝점이 불린 횟수를 알리고 `/test/exchanges` 는 토큰 끝점이 주고받은 값을 알린다. 시험은
//   준비와 다른 프로세스에서 돌아 이 길로 묻는다.
// - https 의 인증서는 `createCertificates` 가 `openssl` 로 만든 사설 인증 기관이 서명한다. `openssl` 이 없으면 던진다.

import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, type KeyObject, randomBytes, sign } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer, type Server } from "node:https";
import { join } from "node:path";

/** 발급자의 호스트. 위젯 테스트 페이지의 서버(Node)가 풀 수 있는 이름이어야 한다(`*.localhost` 는 풀지 못한다). */
export const IDP_HOST = "localhost";

export interface Certificates {
  /** 사설 인증 기관의 인증서 파일. 위젯 테스트 페이지의 서버에 `NODE_EXTRA_CA_CERTS` 로 알린다. */
  readonly caFile: string;
  readonly key: string;
  readonly cert: string;
}

function openssl(dir: string, args: readonly string[]): void {
  const found = spawnSync("openssl", args, { cwd: dir, encoding: "utf-8" });
  if (found.status !== 0) {
    const reason = found.error?.message ?? found.stderr.trim();
    throw new Error(
      `가짜 로그인 서버의 인증서를 만들지 못했다(openssl ${args[0] ?? ""}):\n${reason}`,
    );
  }
}

/** 사설 인증 기관과 그것이 서명한 서버 인증서를 `dir` 에 만든다. */
export function createCertificates(dir: string): Certificates {
  mkdirSync(dir, { recursive: true });
  const newKey = ["-newkey", "rsa:2048", "-nodes"];
  openssl(dir, [
    "req",
    "-x509",
    ...newKey,
    "-keyout",
    "ca.key",
    "-out",
    "ca.pem",
    "-days",
    "2",
    "-subj",
    "/CN=agent-os-e2e-ca",
  ]);
  openssl(dir, [
    "req",
    ...newKey,
    "-keyout",
    "server.key",
    "-out",
    "server.csr",
    "-subj",
    `/CN=${IDP_HOST}`,
  ]);
  writeFileSync(join(dir, "server.ext"), `subjectAltName=DNS:${IDP_HOST}\n`);
  openssl(dir, [
    "x509",
    "-req",
    "-in",
    "server.csr",
    "-CA",
    "ca.pem",
    "-CAkey",
    "ca.key",
    "-CAcreateserial",
    "-days",
    "2",
    "-extfile",
    "server.ext",
    "-out",
    "server.pem",
  ]);
  return {
    caFile: join(dir, "ca.pem"),
    key: readFileSync(join(dir, "server.key"), "utf-8"),
    cert: readFileSync(join(dir, "server.pem"), "utf-8"),
  };
}

export interface FakeIdpOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  /** 위젯 테스트 페이지의 공개 출처. 이 아래의 돌아올 주소만 받는다. */
  readonly portalOrigin: string;
  /** `/open-login` 의 단추가 새 창으로 여는 주소. */
  readonly openUrl: string;
  readonly certificates: Certificates;
}

export interface FakeIdp {
  readonly issuer: string;
  readonly server: Server;
}

export interface IdpCalls {
  readonly discovery: number;
  readonly authorize: number;
}

/** 토큰 끝점이 한 번의 교환에서 받고 낸 값. 위젯 테스트 페이지의 출력에 없어야 하는 것들이다. */
export interface IdpExchange {
  readonly code: string;
  readonly codeVerifier: string;
  readonly nonce: string;
  readonly idToken: string;
}

/** 로그인하는 계정의 주장. ID 토큰에 그대로 든다. `iss`, `aud`, `iat`, `exp`, `nonce` 는 이 서버가 덮는다. */
export type Account = Readonly<Record<string, string>> & { readonly sub: string };

/** 계정 쿠키가 없는 브라우저의 계정. 식별자 주장(`employee_id`)과 이름 주장이 있다. */
export const DEFAULT_ACCOUNT: Account = {
  sub: "e2e-user",
  employee_id: "E-0001",
  name: "김하나",
};

/** 계정의 주장을 담는 쿠키(base64url JSON). */
export const ACCOUNT_COOKIE = "e2e_idp_account";
/** ID 토큰의 수명(초). 인가를 받는 브라우저에 든 값이 그 로그인의 ID 토큰의 `exp` 를 정한다. */
export const ID_TOKEN_LIFETIME_COOKIE = "e2e_idp_id_token_seconds";
const DEFAULT_ID_TOKEN_SECONDS = 300;
/** 있으면 이 서버의 응답에 `Cross-Origin-Opener-Policy: same-origin` 을 단다. */
export const COOP_COOKIE = "e2e_idp_coop";

/** 계정 쿠키의 값. */
export function accountCookieValue(account: Account): string {
  return encode(account);
}

interface Grant {
  readonly codeChallenge: string;
  readonly nonce: string;
  readonly redirectUri: string;
  readonly account: Account;
  readonly idTokenSeconds: number;
}

const KID = "e2e-key-1";
/** 한 번 로그인한 브라우저를 기억하는 쿠키. 있으면 로그인 화면 없이 곧바로 돌려보낸다. */
export const SESSION_COOKIE = "e2e_idp_session";

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function idToken(issuer: string, audience: string, grant: Grant, key: KeyObject): string {
  const now = Math.floor(Date.now() / 1000);
  const head = encode({ alg: "RS256", typ: "JWT", kid: KID });
  const body = encode({
    ...grant.account,
    iss: issuer,
    aud: audience,
    iat: now,
    exp: now + grant.idTokenSeconds,
    nonce: grant.nonce,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), key);
  return `${head}.${body}.${signature.toString("base64url")}`;
}

function readBody(incoming: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    incoming.on("error", reject);
    incoming.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
  });
}

function json(outgoing: ServerResponse, status: number, body: object): void {
  outgoing.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  outgoing.end(JSON.stringify(body));
}

function html(outgoing: ServerResponse, title: string, body: string): void {
  outgoing.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  outgoing.end(
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`,
  );
}

function redirect(outgoing: ServerResponse, location: string, cookie?: string): void {
  outgoing.writeHead(303, {
    Location: location,
    ...(cookie === undefined ? {} : { "Set-Cookie": cookie }),
  });
  outgoing.end();
}

function plain(outgoing: ServerResponse, status: number, text: string): void {
  outgoing.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  outgoing.end(text);
}

function cookieValues(incoming: IncomingMessage, wanted: string): string[] {
  return (incoming.headers.cookie ?? "").split(";").flatMap((part) => {
    const [name, value] = part.trim().split("=");
    return name === wanted && value !== undefined ? [value] : [];
  });
}

function hasSession(incoming: IncomingMessage, sessions: ReadonlySet<string>): boolean {
  return cookieValues(incoming, SESSION_COOKIE).some((value) => sessions.has(value));
}

/** 그 브라우저가 로그인하려는 계정. 쿠키가 객체가 아니거나 글자가 아닌 주장이 있거나 `sub` 가 없으면 던진다. */
function accountOf(incoming: IncomingMessage): Account {
  const [value] = cookieValues(incoming, ACCOUNT_COOKIE);
  if (value === undefined) {
    return DEFAULT_ACCOUNT;
  }
  const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("계정 쿠키가 객체가 아니다");
  }
  const claims: Record<string, string> = {};
  for (const [name, claim] of Object.entries(parsed)) {
    if (typeof claim !== "string") {
      throw new Error("계정 쿠키의 주장이 글자가 아니다");
    }
    claims[name] = claim;
  }
  const { sub } = claims;
  if (sub === undefined) {
    throw new Error("계정 쿠키에 sub 가 없다");
  }
  return { ...claims, sub };
}

/** 그 브라우저가 정한 ID 토큰의 수명. 쿠키가 양의 정수가 아니면 던진다. */
function idTokenSecondsOf(incoming: IncomingMessage): number {
  const [value] = cookieValues(incoming, ID_TOKEN_LIFETIME_COOKIE);
  if (value === undefined) {
    return DEFAULT_ID_TOKEN_SECONDS;
  }
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new Error("ID 토큰 수명 쿠키가 양의 정수가 아니다");
  }
  return seconds;
}

/** 루프백의 빈 포트에 https 로 선다. 발급자는 `https://localhost:<포트>` 다. */
export async function startFakeIdp(options: FakeIdpOptions): Promise<FakeIdp> {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const grants = new Map<string, Grant>();
  const sessions = new Set<string>();
  const calls = { discovery: 0, authorize: 0 };
  const exchanges: IdpExchange[] = [];
  let issuer = "";

  /** 인가 요청이 갖춰졌으면 코드를 지어 돌아갈 주소를 낸다. */
  function authorizationCode(
    incoming: IncomingMessage,
    query: URLSearchParams,
  ): string | undefined {
    const state = query.get("state");
    const nonce = query.get("nonce");
    const codeChallenge = query.get("code_challenge");
    const redirectUri = query.get("redirect_uri") ?? "";
    const complete =
      query.get("client_id") === options.clientId &&
      redirectUri.startsWith(`${options.portalOrigin}/portal/login/`) &&
      query.get("response_type") === "code" &&
      (query.get("scope") ?? "").split(" ").includes("openid") &&
      query.get("code_challenge_method") === "S256";
    if (!complete || state === null || nonce === null || codeChallenge === null) {
      return undefined;
    }
    const code = randomBytes(16).toString("base64url");
    grants.set(code, {
      codeChallenge,
      nonce,
      redirectUri,
      account: accountOf(incoming),
      idTokenSeconds: idTokenSecondsOf(incoming),
    });
    const back = new URL(redirectUri);
    back.searchParams.set("code", code);
    back.searchParams.set("state", state);
    back.searchParams.set("iss", issuer);
    return back.href;
  }

  function authorize(incoming: IncomingMessage, url: URL, outgoing: ServerResponse): void {
    calls.authorize += 1;
    const back = authorizationCode(incoming, url.searchParams);
    if (back === undefined) {
      plain(outgoing, 400, "인가 요청이 모자라다");
      return;
    }
    if (hasSession(incoming, sessions)) {
      redirect(outgoing, back);
      return;
    }
    html(
      outgoing,
      "가짜 로그인 서버",
      `<h1>가짜 로그인 서버의 로그인 화면</h1><form method="post" action="/login${url.search.replaceAll("&", "&amp;")}"><button type="submit">로그인</button></form>`,
    );
  }

  /** 클라이언트 식별자와 위젯 테스트 페이지의 돌아올 주소가 맞으면 세션을 지우고 그리로 보낸다. */
  function logout(incoming: IncomingMessage, url: URL, outgoing: ServerResponse): void {
    const back = url.searchParams.get("post_logout_redirect_uri") ?? "";
    if (
      url.searchParams.get("client_id") !== options.clientId ||
      !back.startsWith(`${options.portalOrigin}/portal/logout/`)
    ) {
      plain(outgoing, 400, "로그아웃 요청이 모자라다");
      return;
    }
    for (const session of cookieValues(incoming, SESSION_COOKIE)) {
      sessions.delete(session);
    }
    redirect(outgoing, back, `${SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly`);
  }

  function login(incoming: IncomingMessage, url: URL, outgoing: ServerResponse): void {
    const back = authorizationCode(incoming, url.searchParams);
    if (back === undefined) {
      plain(outgoing, 400, "로그인 요청이 모자라다");
      return;
    }
    const session = randomBytes(16).toString("base64url");
    sessions.add(session);
    redirect(
      outgoing,
      back,
      `${SESSION_COOKIE}=${session}; Path=/; Secure; HttpOnly; SameSite=Lax`,
    );
  }

  async function token(incoming: IncomingMessage, outgoing: ServerResponse): Promise<void> {
    const form = new URLSearchParams(await readBody(incoming));
    const header = incoming.headers.authorization;
    const basic = header?.startsWith("Basic ")
      ? Buffer.from(header.slice("Basic ".length), "base64").toString("utf8").split(":")
      : undefined;
    const id = basic === undefined ? form.get("client_id") : decodeURIComponent(basic[0] ?? "");
    const secret =
      basic === undefined ? form.get("client_secret") : decodeURIComponent(basic[1] ?? "");
    if (id !== options.clientId || secret !== options.clientSecret) {
      json(outgoing, 401, { error: "invalid_client" });
      return;
    }
    const code = form.get("code") ?? "";
    const grant = grants.get(code);
    grants.delete(code);
    const verifier = form.get("code_verifier") ?? "";
    if (
      grant === undefined ||
      form.get("grant_type") !== "authorization_code" ||
      form.get("redirect_uri") !== grant.redirectUri ||
      createHash("sha256").update(verifier).digest("base64url") !== grant.codeChallenge
    ) {
      json(outgoing, 400, { error: "invalid_grant" });
      return;
    }
    const signed = idToken(issuer, options.clientId, grant, keys.privateKey);
    exchanges.push({ code, codeVerifier: verifier, nonce: grant.nonce, idToken: signed });
    json(outgoing, 200, {
      access_token: randomBytes(16).toString("base64url"),
      token_type: "Bearer",
      expires_in: 60,
      id_token: signed,
    });
  }

  async function route(incoming: IncomingMessage, outgoing: ServerResponse): Promise<void> {
    const url = new URL(incoming.url ?? "/", issuer);
    const get = incoming.method === "GET";
    const post = incoming.method === "POST";
    if (cookieValues(incoming, COOP_COOKIE).length > 0) {
      outgoing.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    }
    if (get && url.pathname === "/.well-known/openid-configuration") {
      calls.discovery += 1;
      json(outgoing, 200, {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/jwks`,
        end_session_endpoint: `${issuer}/logout`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
        authorization_response_iss_parameter_supported: true,
      });
      return;
    }
    if (get && url.pathname === "/jwks") {
      const jwk = keys.publicKey.export({ format: "jwk" });
      json(outgoing, 200, { keys: [{ ...jwk, kid: KID, use: "sig", alg: "RS256" }] });
      return;
    }
    if (get && url.pathname === "/authorize") {
      authorize(incoming, url, outgoing);
      return;
    }
    if (post && url.pathname === "/login") {
      login(incoming, url, outgoing);
      return;
    }
    if (get && url.pathname === "/logout") {
      logout(incoming, url, outgoing);
      return;
    }
    if (post && url.pathname === "/token") {
      await token(incoming, outgoing);
      return;
    }
    if (get && url.pathname === "/open-login") {
      html(
        outgoing,
        "다른 사이트의 페이지",
        `<button type="button">위젯 테스트 페이지의 로그인 열기</button><script>document.querySelector("button").addEventListener("click", () => window.open(${JSON.stringify(options.openUrl)}));</script>`,
      );
      return;
    }
    if (get && url.pathname === "/test/calls") {
      json(outgoing, 200, calls);
      return;
    }
    if (get && url.pathname === "/test/exchanges") {
      json(outgoing, 200, exchanges);
      return;
    }
    plain(outgoing, 404, "없는 경로");
  }

  const server = createServer(
    { key: options.certificates.key, cert: options.certificates.cert },
    (incoming, outgoing) => {
      route(incoming, outgoing).catch((error: unknown) => {
        plain(outgoing, 500, error instanceof Error ? error.message : "알 수 없는 오류");
      });
    },
  );
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("가짜 로그인 서버의 포트를 알 수 없다");
  }
  issuer = `https://${IDP_HOST}:${String(address.port)}`;
  return { issuer, server };
}
