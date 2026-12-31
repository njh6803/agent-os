// 사이트 토큰(pilot-portal 명세 "토큰", ADR 0023). RS256 JWT 이고 클레임은 서버가 요구하는 다섯(`iss`, `sub`, `aud`, `iat`,
// `exp`)이다. 로그인으로 확인한 사람의 토큰에는 선택 주장 `login_verified` 를 더하고, 부르는 쪽이 익명 주체를 주면
// `anonymous_sub` 도 더한다(step-up-login 명세 "위젯 테스트 페이지의 토큰", ADR 0060). `nbf` 는 넣지 않는다. 키 하나로 모든
// 사이트에 서명한다. 선례는 위젯 e2e 의 `token.ts` 이고, 서버는 앱 사이 import 를 하지 않아 같은 일을 여기서 따로 한다.

import { createHash, type KeyObject, sign } from "node:crypto";

/** 서버의 상한 600초 안에서 정한 수명. 페이지가 받아 가면 위젯이 이 수명이 끝나기 전까지 다시 쓴다. */
export const TOKEN_LIFETIME_SECONDS = 120;

export interface TokenInput {
  readonly privateKey: KeyObject;
  readonly kid: string;
  readonly issuer: string;
  readonly audience: string;
  readonly subject: string;
  /** 발급 시각. 에포크 초다. */
  readonly nowSeconds: number;
  /** 주면 만료 시각이 이 시각을 넘지 않는다. 로그인한 사람의 토큰이 로그인이 끝나는 시각에서 멈추게 하는 칸이다. */
  readonly notAfterSeconds?: number;
  /**
   * 주면 로그인으로 확인한 사람의 토큰이라 `login_verified: true` 를 싣는다. `anonymousSubject` 를 주면 로그인하기 전의
   * 익명 주체를 `anonymous_sub` 에 적는다. Agent OS 는 그 주체의 대화를 로그인한 사람이 넘겨받게 한다.
   */
  readonly verifiedLogin?: { readonly anonymousSubject?: string };
}

/** 익명 주체의 접두. 로그인 식별자가 이 글자로 시작하면 거절한다(`identity.ts`). */
export const ANONYMOUS_PREFIX = "anon-";

/**
 * 익명 주체의 이름. 쿠키 값 글자 36자의 SHA-256 을 소문자 16진으로 쓴 앞 32자에 `ANONYMOUS_PREFIX` 를 붙인다. 소금은 없다. 같은
 * 쿠키가 같은 주체로 이어져야 해서다. 쿠키 값 원문이 트레이스에 남지 않게 하는 길이다(ADR 0050).
 */
export function anonymousSubject(cookieValue: string): string {
  return `${ANONYMOUS_PREFIX}${createHash("sha256").update(cookieValue, "utf8").digest("hex").slice(0, 32)}`;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function signSiteToken(input: TokenInput): string {
  const head = encode({ alg: "RS256", typ: "JWT", kid: input.kid });
  const body = encode({
    iss: input.issuer,
    sub: input.subject,
    aud: input.audience,
    iat: input.nowSeconds,
    exp: Math.min(
      input.nowSeconds + TOKEN_LIFETIME_SECONDS,
      input.notAfterSeconds ?? Number.POSITIVE_INFINITY,
    ),
    // 값이 `undefined` 인 칸은 `JSON.stringify` 가 빼서, 확인한 사람이 아니면 본문에 둘 다 없다.
    login_verified: input.verifiedLogin === undefined ? undefined : true,
    anonymous_sub: input.verifiedLogin?.anonymousSubject,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), input.privateKey);
  return `${head}.${body}.${signature.toString("base64url")}`;
}
