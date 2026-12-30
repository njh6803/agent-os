// 회사의 로그인 서버(OpenID Connect)를 부르는 한 자리(portal-login 명세 "로그인 흐름"과 "로그아웃", ADR 0059).
// `openid-client` 를 감싸 처리기에는 갈 수 있다(`ok`), 응답하지 않는다(`unreachable`), 맞지 않는다(`mismatch`)만 낸다. 로그아웃은
// 로그아웃 주소를 알리지 않는다(`not-announced`)를 하나 더 낸다. 라이브러리가 던진 오류의 글은 밖으로 내지 않는다. 발급자가 낸
// 값이 로그에 실리지 않게 하려는 것이다.
//
// - 설정 문서는 뜰 때 받지 않고 처음 쓸 때 받아, 항목의 이름이 아니라 발급자마다 기억한다. 받은 문서가 맞고, 그것으로 인가
//   주소를 지었거나 ID 토큰을 받았을 때 기억한다. 로그아웃에서는 인가 주소를 지을 수 있는 문서만 기억한다.
// - 돌아온 요청의 ID 토큰은 서명까지 공개 키로 확인한다. 토큰 끝점에서 바로 받은 ID 토큰의 서명을 라이브러리는 기본으로 보지
//   않아 `enableNonRepudiationChecks` 를 켠다.
// - 클라이언트 식별자와 범위는 기억하지 않고 부를 때마다 받는다. 문서에서 설정 객체를 새로 짓는다.
// - https 만 부른다. `openid-client` 의 http 허용은 켜지 않는다.

import * as client from "openid-client";

/** 로그인 서버가 답하기를 기다리는 시간의 기본값. */
export const DEFAULT_OIDC_TIMEOUT_MS = 5000;

export interface LoginTarget {
  readonly issuer: string;
  readonly clientId: string;
  readonly scopes: readonly string[];
}

/** 인가 주소와, 돌아온 요청이 이 브라우저가 시작한 것인지 확인할 때 쓰는 값 셋. */
export interface Authorization {
  readonly url: string;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
}

export type LoginBegin =
  | { readonly kind: "ok"; readonly authorization: Authorization }
  | { readonly kind: "unreachable" }
  | { readonly kind: "mismatch" };

/** 인가 코드를 ID 토큰으로 바꿀 때 쓰는 항목의 값. */
export interface ExchangeTarget {
  readonly issuer: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** 토큰 끝점에 비밀 값을 보내는 방법. */
  readonly clientAuth: "basic" | "post";
}

/** 돌아온 요청의 주소와, "시작"이 로그인 도중 쿠키에 남긴 값 셋. */
export interface Callback {
  /** 로그인 서버가 사람을 돌려보낸 주소(공개 주소, 경로, 질의). 질의를 뗀 것이 `redirect_uri` 가 된다. */
  readonly url: URL;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
}

export type LoginComplete =
  | {
      readonly kind: "ok";
      /** 확인한 ID 토큰의 주장. */
      readonly claims: Readonly<Record<string, unknown>>;
      /** ID 토큰이 끝나는 시각. 에포크 초다. */
      readonly expiresAtSeconds: number;
    }
  | { readonly kind: "unreachable" }
  | { readonly kind: "mismatch" };

export type LogoutAddress =
  | { readonly kind: "ok"; readonly url: string }
  /** 설정 문서가 로그아웃 주소를 알리지 않는다. */
  | { readonly kind: "not-announced" }
  | { readonly kind: "unreachable" }
  | { readonly kind: "mismatch" };

export interface Oidc {
  readonly beginLogin: (target: LoginTarget, redirectUri: string) => Promise<LoginBegin>;
  readonly completeLogin: (target: ExchangeTarget, callback: Callback) => Promise<LoginComplete>;
  /** 로그인 서버의 로그아웃 주소. 클라이언트 식별자와 돌아올 주소를 싣고 ID 토큰은 싣지 않는다. */
  readonly logoutAddress: (
    target: Pick<LoginTarget, "issuer" | "clientId">,
    redirectUri: string,
  ) => Promise<LogoutAddress>;
}

export interface OidcOptions {
  /** 로그인 서버의 답을 기다리는 시간. */
  readonly timeoutMs?: number;
  /** 로그인 서버를 부르는 `fetch`. 시험이 가짜를 끼운다. 주지 않으면 라이브러리의 것(전역 `fetch`)이다. */
  readonly fetch?: client.CustomFetch;
}

/**
 * 실패가 응답하지 않는 것인지 맞지 않는 답인지 원인 사슬에서 가른다. 5xx, 제한 시간, 연결 실패(`fetch` 가 코드 없이 던지는
 * `TypeError`)는 응답하지 않는 것이고, 나머지(4xx, 다른 주소로 넘기라는 답, JSON 이 아닌 답)는 맞지 않는 답이다.
 */
function failureOf(error: unknown): "unreachable" | "mismatch" {
  let cause = error;
  while (cause instanceof Error || cause instanceof Response) {
    if (cause instanceof Response) {
      return cause.status >= 500 ? "unreachable" : "mismatch";
    }
    if (cause instanceof DOMException) {
      return cause.name === "TimeoutError" || cause.name === "AbortError"
        ? "unreachable"
        : "mismatch";
    }
    if (cause instanceof TypeError && !("code" in cause)) {
      return "unreachable";
    }
    cause = cause.cause;
  }
  return "mismatch";
}

export function createOidc(options: OidcOptions = {}): Oidc {
  const { timeoutMs = DEFAULT_OIDC_TIMEOUT_MS, fetch: customFetch } = options;
  /** 발급자의 글자 그대로를 열쇠로 하는 설정 문서. */
  const documents = new Map<string, client.ServerMetadata>();

  async function discover(target: {
    readonly issuer: string;
    readonly clientId: string;
  }): Promise<client.ServerMetadata> {
    const configuration = await client.discovery(
      new URL(target.issuer),
      target.clientId,
      undefined,
      undefined,
      {
        timeout: timeoutMs / 1000,
        ...(customFetch === undefined ? {} : { [client.customFetch]: customFetch }),
      },
    );
    return configuration.serverMetadata();
  }

  async function authorizationFor(
    metadata: client.ServerMetadata,
    target: LoginTarget,
    redirectUri: string,
  ): Promise<Authorization> {
    const configuration = new client.Configuration(metadata, target.clientId);
    const codeVerifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const url = client.buildAuthorizationUrl(configuration, {
      redirect_uri: redirectUri,
      scope: target.scopes.join(" "),
      code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: "S256",
      state,
      nonce,
    });
    return { url: url.href, state, nonce, codeVerifier };
  }

  /** 기억한 설정 문서를 주고 없으면 받는다. 발급자가 항목의 것과 다르면 `undefined` 다. */
  async function matchingMetadata(target: {
    readonly issuer: string;
    readonly clientId: string;
  }): Promise<client.ServerMetadata | undefined> {
    const metadata = documents.get(target.issuer) ?? (await discover(target));
    // 라이브러리는 발급자를 URL 로 정규화해 견주어, 글자가 달라도 같은 URL(루트 주소의 끝 `/`, 호스트의 대소문자, 기본
    // 포트)이면 받아들인다. 글자 하나까지 같은 것만 쓴다.
    return metadata.issuer === target.issuer ? metadata : undefined;
  }

  /** 문서를 받고 인가 주소를 짓는다. 라이브러리가 던지는 실패는 부르는 쪽이 가른다. */
  async function begin(target: LoginTarget, redirectUri: string): Promise<LoginBegin> {
    const metadata = await matchingMetadata(target);
    if (metadata === undefined) {
      return { kind: "mismatch" };
    }
    const authorization = await authorizationFor(metadata, target, redirectUri);
    documents.set(target.issuer, metadata);
    return { kind: "ok", authorization };
  }

  /** 토큰 끝점과 공개 키를 부를 때 쓰는 설정 객체. */
  function exchangeConfiguration(
    metadata: client.ServerMetadata,
    target: ExchangeTarget,
  ): client.Configuration {
    const authentication =
      target.clientAuth === "post"
        ? client.ClientSecretPost(target.clientSecret)
        : client.ClientSecretBasic(target.clientSecret);
    const configuration = new client.Configuration(
      metadata,
      target.clientId,
      undefined,
      authentication,
    );
    configuration.timeout = timeoutMs / 1000;
    if (customFetch !== undefined) {
      configuration[client.customFetch] = customFetch;
    }
    client.enableNonRepudiationChecks(configuration);
    return configuration;
  }

  /** 코드를 ID 토큰으로 바꾸고 확인한다. 라이브러리가 던지는 실패는 부르는 쪽이 가른다. */
  async function complete(target: ExchangeTarget, callback: Callback): Promise<LoginComplete> {
    const metadata = await matchingMetadata(target);
    if (metadata === undefined) {
      return { kind: "mismatch" };
    }
    const tokens = await client.authorizationCodeGrant(
      exchangeConfiguration(metadata, target),
      callback.url,
      {
        expectedState: callback.state,
        expectedNonce: callback.nonce,
        pkceCodeVerifier: callback.codeVerifier,
        idTokenExpected: true,
      },
    );
    const claims = tokens.claims();
    if (claims === undefined) {
      return { kind: "mismatch" };
    }
    documents.set(target.issuer, metadata);
    return { kind: "ok", claims, expiresAtSeconds: claims.exp };
  }

  /** 그 문서로 인가 주소를 지을 수 있는지. 라이브러리는 주소가 없거나 https 가 아니거나 URL 이 아니면 던진다. */
  function canAuthorize(metadata: client.ServerMetadata, clientId: string): boolean {
    try {
      client.buildAuthorizationUrl(new client.Configuration(metadata, clientId), {});
      return true;
    } catch {
      return false;
    }
  }

  /** 로그아웃 주소를 짓는다. 라이브러리가 던지는 실패는 부르는 쪽이 가른다. */
  async function buildLogoutAddress(
    target: Pick<LoginTarget, "issuer" | "clientId">,
    redirectUri: string,
  ): Promise<LogoutAddress> {
    const metadata = await matchingMetadata(target);
    if (metadata === undefined) {
      return { kind: "mismatch" };
    }
    // 라이브러리는 주소가 없으면 예외를 던진다. 맞지 않는 답과 가려 알리려고 먼저 본다.
    const url =
      metadata.end_session_endpoint === undefined
        ? undefined
        : client.buildEndSessionUrl(new client.Configuration(metadata, target.clientId), {
            post_logout_redirect_uri: redirectUri,
          });
    // 기억한 문서는 로그인도 쓴다. 인가 주소를 지을 수 없는 문서를 기억하면 로그인 서버가 고쳐도 로그인이 계속 실패한다.
    if (canAuthorize(metadata, target.clientId)) {
      documents.set(target.issuer, metadata);
    }
    return url === undefined ? { kind: "not-announced" } : { kind: "ok", url: url.href };
  }

  return {
    logoutAddress: async (target, redirectUri) => {
      try {
        return await buildLogoutAddress(target, redirectUri);
      } catch (error: unknown) {
        return { kind: failureOf(error) };
      }
    },
    completeLogin: async (target, callback) => {
      try {
        return await complete(target, callback);
      } catch (error: unknown) {
        return { kind: failureOf(error) };
      }
    },
    beginLogin: async (target, redirectUri) => {
      try {
        return await begin(target, redirectUri);
      } catch (error: unknown) {
        return { kind: failureOf(error) };
      }
    },
  };
}
