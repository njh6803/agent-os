// 인가 코드를 ID 토큰으로 바꾸는 요청에 답하는 가짜 로그인 서버. `login-server-fetch.ts` 의 `answer` 에 끼워, 제품의
// `createOidc` 가 진짜 `openid-client` 로 설정 문서, 토큰 끝점, 공개 키를 차례로 지나게 한다. ID 토큰은 `node:crypto` 로 서명한다.

import { generateKeyPairSync, type KeyObject, sign } from "node:crypto";
import { discoveryDocument, type LoginServerAnswer } from "./login-server-fetch.ts";

const KID = "corp-key-1";

export interface SigningKey {
  readonly privateKey: KeyObject;
  readonly publicKey: KeyObject;
}

export function signingKey(): SigningKey {
  return generateKeyPairSync("rsa", { modulusLength: 2048 });
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function idToken(key: SigningKey, claims: Readonly<Record<string, unknown>>): string {
  const head = encode({ alg: "RS256", typ: "JWT", kid: KID });
  const body = encode(claims);
  const signature = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), key.privateKey);
  return `${head}.${body}.${signature.toString("base64url")}`;
}

export interface CodeExchange {
  readonly issuer: string;
  /** 공개 키 끝점이 알리는 열쇠. ID 토큰을 다른 열쇠로 서명하면 서명이 틀린 토큰이 된다. */
  readonly key: SigningKey;
  /** 토큰 끝점이 부를 때마다 낼 ID 토큰. */
  readonly idToken: () => string;
}

/** 설정 문서, 토큰 끝점, 공개 키를 답한다. 모르는 주소는 404 다. */
export function codeExchange({ issuer, key, idToken: token }: CodeExchange): LoginServerAnswer {
  const { origin } = new URL(issuer);
  return (url) => {
    if (url.endsWith(".well-known/openid-configuration")) {
      return discoveryDocument(issuer);
    }
    if (url === `${origin}/token`) {
      return Response.json({
        access_token: "corp-access-token-value",
        token_type: "Bearer",
        id_token: token(),
      });
    }
    if (url === `${origin}/jwks`) {
      const jwk = key.publicKey.export({ format: "jwk" });
      return Response.json({ keys: [{ ...jwk, kid: KID, use: "sig", alg: "RS256" }] });
    }
    return new Response("not found", { status: 404 });
  };
}
