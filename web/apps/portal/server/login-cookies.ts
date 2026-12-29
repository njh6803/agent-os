// 회사 로그인의 쿠키 셋을 쓰고 읽고 지우는 한 자리(portal-login 명세 "로그인 상태 쿠키와 로그인 도중 쿠키"). 다른 파일은 쿠키의
// 이름이나 값의 꼴을 적지 않는다. 서버는 아무것도 저장하지 않는다.
//
// | 쿠키       | 이름                          | 경로                  | SameSite | 브라우저가 드는 시간      |
// |-----------|-------------------------------|----------------------|----------|--------------------------|
// | 로그인 상태 | portal_login_<항목>            | /portal/             | Strict   | 끝나는 시각에서 7일 뒤까지 |
// | 로그인 도중 | portal_login_tx_<항목>         | /portal/login/<항목>  | Lax      | 10분                     |
// | 거절 표시   | portal_login_denied_<항목>     | /portal/sites/       | Strict   | 5분                      |
//
// - 항목의 이름에는 밑줄이 들 수 없어 세 이름은 항목의 이름을 무엇으로 적어도 겹치지 않는다. 셋 다 `HttpOnly` 이고 공개 주소가
//   https 일 때만 `Secure` 다. `__Host-`·`__Secure-` 접두는 쓰지 않는다.
// - 로그인 상태와 로그인 도중 쿠키는 값에 서명을 붙인다(암호화하지 않는다). 열쇠는 사이트 토큰을 서명하는 개인 키에서 HKDF 로
//   끌어내고 쓰임마다 다른 이름을 넣는다(`secret-seal.ts` 와 같은 길이고 그 이름과도 다르다). 서명은 쿠키의 이름까지 묶어, 다른
//   쿠키의 값(다른 쓰임이나 다른 항목)은 읽히지 않는다. 견주는 시간은 값에 달리지 않는다.
// - 값의 꼴은 `v1.<본문>.<서명>` 이고 둘 다 base64url 이다. 본문은 JSON 배열이다. 배열이라 칸 이름이 들지 않아 가장 긴 식별자와
//   이름으로도 4KB 안에 든다.
// - 거절 표시는 서명하지 않는다. 담는 것이 까닭의 이름 하나이고 모르는 이름이면 버려, 남이 심어 얻는 것은 거절 문장을 보이게
//   하는 것뿐이다. 토큰 끝점이 답하며 지우지만, 더 긴 경로나 상위 도메인에 심은 쿠키에는 지우는 줄이 닿지 않는다.

import { createHash, createHmac, hkdfSync, type KeyObject, timingSafeEqual } from "node:crypto";
import type { Cookie } from "./cookies.ts";
import { LOGIN_SERVER_ADDRESS_PATHS, PAGE, SITES_PREFIX } from "./paths.ts";

/** 로그인을 거절한 까닭의 이름. "돌아온 요청"이 쓰고 토큰 끝점이 읽어 문장을 고른다. */
export const DENIAL_REASONS = ["subject-missing", "subject-anonymous", "subject-invalid"] as const;
export type DenialReason = (typeof DENIAL_REASONS)[number];

/** 끝난 로그인 상태 쿠키를 브라우저에 더 남기는 시간. "끝남"과 "없음"을 가르기 위해서다. */
const ENDED_STATE_KEPT_SECONDS = 7 * 86_400;
const TRANSACTION_SECONDS = 600;
const DENIAL_SECONDS = 300;

const VERSION = "v1";
const KEY_BYTES = 32;
const STATE_PURPOSE = "agent-os/portal/login-state-cookie/v1";
const TRANSACTION_PURPOSE = "agent-os/portal/login-transaction-cookie/v1";

/** 로그인 상태가 어느 항목의 것인지 가리는 값. 받아 온 로그인 서버 항목(`login-server.ts`)이 이 꼴을 채운다. */
export interface LoginServerIdentity {
  readonly name: string;
  readonly issuer: string;
  readonly clientId: string;
  readonly subjectClaim: string;
}

function hashed(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("base64url");
}

/**
 * 항목의 지문. 셋 가운데 하나를 고치면 앞서 낸 로그인 상태 쿠키가 없는 것이 된다. 로그인 도중 쿠키는 읽은 쪽이 지문을 견준다.
 * 세 글을 그냥 이으면 경계만 다른 항목이 같은 지문을 내므로 JSON 배열로 적는다.
 */
export function serverMarkOf({ issuer, clientId, subjectClaim }: LoginServerIdentity): string {
  return hashed(JSON.stringify([issuer, clientId, subjectClaim]));
}

/** 운영자 계정의 지문. 쿠키는 암호화되지 않아 계정의 이름을 그대로 싣지 않는다. */
export function operatorMarkOf(operatorName: string): string {
  return hashed(operatorName);
}

export interface StateCookieInput {
  readonly server: LoginServerIdentity;
  /** 로그인 도중 쿠키가 든 운영자 계정의 지문을 그대로 옮긴다. */
  readonly operatorMark: string;
  readonly subject: string;
  readonly name: string;
  /** 로그인이 끝나는 시각. 에포크 초다. */
  readonly endsAtSeconds: number;
  readonly nowSeconds: number;
}

export interface StateReadInput {
  /** 사이트가 지금 쓰는 항목. */
  readonly server: LoginServerIdentity;
  /** 지금 들어온 운영자의 계정 이름. */
  readonly operatorName: string;
  readonly nowSeconds: number;
}

export type LoginState =
  /** 쿠키가 없거나, 서명이나 꼴이 틀렸거나, 항목이 바뀌었거나, 다른 운영자 계정이 남긴 것이다. */
  | { readonly kind: "none" }
  /** 위의 어느 것도 아니고 끝나는 시각이 지났다. */
  | { readonly kind: "expired" }
  | {
      readonly kind: "present";
      readonly subject: string;
      readonly name: string;
      readonly endsAtSeconds: number;
    };

export interface TransactionCookieInput {
  readonly server: LoginServerIdentity;
  readonly operatorName: string;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
  readonly nowSeconds: number;
}

/** 로그인 도중 쿠키에서 읽은 값. 항목이 바뀌었는지는 `serverMarkOf` 로 지금 항목과 견준다. */
export interface LoginTransaction {
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
  readonly serverMark: string;
  readonly operatorMark: string;
}

export type Denial =
  | { readonly kind: "none" }
  /** 쿠키는 있는데 아는 까닭이 아니다. 지우기만 한다. */
  | { readonly kind: "unknown" }
  | { readonly kind: "known"; readonly reason: DenialReason };

export interface LoginCookies {
  readonly stateCookie: (input: StateCookieInput) => string;
  readonly readState: (cookies: readonly Cookie[], input: StateReadInput) => LoginState;
  /**
   * 서명이 맞는 로그인 상태 쿠키가 실렸으면 그 안의 항목의 지문을, 아니면 undefined 를 낸다. 끝나는 시각, 운영자 계정, 지금의
   * 항목은 보지 않는다. 로그아웃이 쓴다. 지울 쿠키를 든 브라우저 자신의 일이라 끝난 로그인도 지우고, 항목이 바뀌었는지는 부르는
   * 쪽이 지문을 `serverMarkOf` 와 견줘 가린다.
   */
  readonly signedStateMark: (cookies: readonly Cookie[], serverName: string) => string | undefined;
  readonly clearedStateCookie: (serverName: string) => string;
  readonly transactionCookie: (input: TransactionCookieInput) => string;
  /** 쿠키가 없거나 서명이나 꼴이 틀렸거나 10분이 지났으면 undefined 다. */
  readonly readTransaction: (
    cookies: readonly Cookie[],
    serverName: string,
    nowSeconds: number,
  ) => LoginTransaction | undefined;
  readonly clearedTransactionCookie: (serverName: string) => string;
  readonly denialCookie: (serverName: string, reason: DenialReason) => string;
  readonly readDenial: (cookies: readonly Cookie[], serverName: string) => Denial;
  readonly clearedDenialCookie: (serverName: string) => string;
}

/** 쿠키 하나의 이름과 속성. 지우는 줄도 같은 이름과 경로를 써야 브라우저가 같은 쿠키로 본다. */
interface Shape {
  readonly name: string;
  readonly path: string;
  readonly sameSite: "Strict" | "Lax";
}

function stateShape(serverName: string): Shape {
  return { name: `portal_login_${serverName}`, path: PAGE, sameSite: "Strict" };
}

function transactionShape(serverName: string): Shape {
  return {
    name: `portal_login_tx_${serverName}`,
    path: LOGIN_SERVER_ADDRESS_PATHS.login.replace("{name}", serverName),
    sameSite: "Lax",
  };
}

function denialShape(serverName: string): Shape {
  return { name: `portal_login_denied_${serverName}`, path: SITES_PREFIX, sameSite: "Strict" };
}

/** 같은 이름이 둘 이상 실리면 첫 것만 본다(익명 식별자 쿠키와 같은 규칙). */
function valueOf(cookies: readonly Cookie[], name: string): string | undefined {
  return cookies.find((cookie) => cookie.name === name)?.value;
}

function derivedKey(privateKey: KeyObject, purpose: string): Buffer {
  const material = privateKey.export({ type: "pkcs8", format: "der" });
  return Buffer.from(hkdfSync("sha256", material, new Uint8Array(0), purpose, KEY_BYTES));
}

function signatureOf(key: Buffer, cookieName: string, body: string): string {
  return createHmac("sha256", key).update(`${cookieName}=${body}`, "utf8").digest("base64url");
}

function signed(key: Buffer, cookieName: string, fields: readonly (string | number)[]): string {
  const body = `${VERSION}.${Buffer.from(JSON.stringify(fields), "utf8").toString("base64url")}`;
  return `${body}.${signatureOf(key, cookieName, body)}`;
}

/** 서명이 맞으면 본문의 배열을, 아니면 undefined 를 낸다. */
function verified(
  key: Buffer,
  cookieName: string,
  value: string | undefined,
): readonly unknown[] | undefined {
  const [version, payload, signature, ...rest] = (value ?? "").split(".");
  if (version !== VERSION || payload === undefined || signature === undefined || rest.length > 0) {
    return undefined;
  }
  const given = Buffer.from(signature, "utf8");
  const own = Buffer.from(signatureOf(key, cookieName, `${version}.${payload}`), "utf8");
  if (given.length !== own.length || !timingSafeEqual(given, own)) {
    return undefined;
  }
  // 서명이 맞는 본문은 이 모듈이 지은 것이다.
  const fields: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  return Array.isArray(fields) ? fields : undefined;
}

export function loginCookies(privateKey: KeyObject, publicOrigin: string): LoginCookies {
  const stateKey = derivedKey(privateKey, STATE_PURPOSE);
  const transactionKey = derivedKey(privateKey, TRANSACTION_PURPOSE);
  const secure = publicOrigin.startsWith("https://") ? ["Secure"] : [];

  function line({ name, path, sameSite }: Shape, value: string, maxAgeSeconds: number): string {
    return [
      `${name}=${value}`,
      "HttpOnly",
      `SameSite=${sameSite}`,
      `Path=${path}`,
      `Max-Age=${String(maxAgeSeconds)}`,
      ...secure,
    ].join("; ");
  }

  function cleared(shape: Shape): string {
    return line(shape, "", 0);
  }

  return {
    stateCookie: ({ server, operatorMark, subject, name, endsAtSeconds, nowSeconds }) => {
      const shape = stateShape(server.name);
      const fields = [
        subject,
        name,
        endsAtSeconds,
        server.name,
        serverMarkOf(server),
        operatorMark,
      ];
      return line(
        shape,
        signed(stateKey, shape.name, fields),
        endsAtSeconds + ENDED_STATE_KEPT_SECONDS - nowSeconds,
      );
    },
    readState: (cookies, { server, operatorName, nowSeconds }) => {
      const shape = stateShape(server.name);
      const fields = verified(stateKey, shape.name, valueOf(cookies, shape.name));
      const [subject, name, endsAtSeconds, serverName, serverMark, operatorMark] = fields ?? [];
      if (
        typeof subject !== "string" ||
        typeof name !== "string" ||
        typeof endsAtSeconds !== "number" ||
        serverName !== server.name ||
        serverMark !== serverMarkOf(server) ||
        operatorMark !== operatorMarkOf(operatorName)
      ) {
        return { kind: "none" };
      }
      return nowSeconds >= endsAtSeconds
        ? { kind: "expired" }
        : { kind: "present", subject, name, endsAtSeconds };
    },
    signedStateMark: (cookies, serverName) => {
      const shape = stateShape(serverName);
      const serverMark = verified(stateKey, shape.name, valueOf(cookies, shape.name))?.[4];
      return typeof serverMark === "string" ? serverMark : undefined;
    },
    clearedStateCookie: (serverName) => cleared(stateShape(serverName)),
    transactionCookie: ({ server, operatorName, state, nonce, codeVerifier, nowSeconds }) => {
      const shape = transactionShape(server.name);
      const fields = [
        state,
        nonce,
        codeVerifier,
        nowSeconds,
        serverMarkOf(server),
        operatorMarkOf(operatorName),
      ];
      return line(shape, signed(transactionKey, shape.name, fields), TRANSACTION_SECONDS);
    },
    readTransaction: (cookies, serverName, nowSeconds) => {
      const shape = transactionShape(serverName);
      const fields = verified(transactionKey, shape.name, valueOf(cookies, shape.name));
      const [state, nonce, codeVerifier, createdAtSeconds, serverMark, operatorMark] = fields ?? [];
      if (
        typeof state !== "string" ||
        typeof nonce !== "string" ||
        typeof codeVerifier !== "string" ||
        typeof createdAtSeconds !== "number" ||
        typeof serverMark !== "string" ||
        typeof operatorMark !== "string" ||
        nowSeconds - createdAtSeconds >= TRANSACTION_SECONDS
      ) {
        return undefined;
      }
      return { state, nonce, codeVerifier, serverMark, operatorMark };
    },
    clearedTransactionCookie: (serverName) => cleared(transactionShape(serverName)),
    denialCookie: (serverName, reason) => line(denialShape(serverName), reason, DENIAL_SECONDS),
    readDenial: (cookies, serverName) => {
      const value = valueOf(cookies, denialShape(serverName).name);
      if (value === undefined) {
        return { kind: "none" };
      }
      const reason = DENIAL_REASONS.find((known) => known === value);
      return reason === undefined ? { kind: "unknown" } : { kind: "known", reason };
    },
    clearedDenialCookie: (serverName) => cleared(denialShape(serverName)),
  };
}
