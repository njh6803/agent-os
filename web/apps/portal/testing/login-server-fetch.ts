// 로그인 서버의 설정 문서를 답하는 가짜 `fetch`. 제품의 `createOidc` 에 끼워, 네트워크와 인증서 없이 진짜 `openid-client` 를
// 지난다. 연결 실패와 시간 초과는 실제 `fetch` 가 던지는 모양(코드 없는 `TypeError`, 신호의 `TimeoutError`)으로 낸다.

import type { CustomFetch } from "openid-client";

/** 받은 요청의 머리와 본문. 토큰 끝점에 보낸 값(비밀 값을 보내는 방법, 코드)을 시험이 본다. */
export interface SentRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  /** 폼 본문의 글. 없으면 빈 글이다. */
  readonly body: string;
}

export type LoginServerAnswer = (
  url: string,
  signal: AbortSignal | undefined,
  sent: SentRequest,
) => Response | Promise<Response>;

export interface LoginServerFetch {
  readonly fetch: CustomFetch;
  /** 받은 요청의 주소. 부른 차례대로다. */
  readonly requests: string[];
  /** 받은 요청의 `redirect` 선택지. `manual` 이 아니면 넘기라는 답을 따라간다. */
  readonly redirects: string[];
  /** 받은 요청의 머리와 본문. `requests` 와 같은 차례다. */
  readonly sent: SentRequest[];
  /** 다음 요청부터 쓸 답. 되돌리려면 `reset` 을 부른다. */
  answer: LoginServerAnswer;
  reset(): void;
}

const WELL_KNOWN = ".well-known/openid-configuration";

/** 발급자 하나의 설정 문서. 끝점의 주소는 발급자의 출처에 둔다. */
export function discoveryDocument(
  issuer: string,
  overrides: Readonly<Record<string, unknown>> = {},
): Response {
  const { origin } = new URL(issuer);
  return Response.json({
    issuer,
    authorization_endpoint: `${origin}/authorize`,
    token_endpoint: `${origin}/token`,
    jwks_uri: `${origin}/jwks`,
    response_types_supported: ["code"],
    ...overrides,
  });
}

/** 연결하지 못했을 때 `fetch` 가 던지는 모양. */
export function connectionRefused(): Promise<Response> {
  return Promise.reject(new TypeError("fetch failed"));
}

/** 답하지 않는 서버. 제한 시간의 신호가 끊으면 그 까닭으로 거절한다. */
export function neverAnswers(_url: string, signal: AbortSignal | undefined): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
    });
  });
}

/** 부른 주소에서 발급자를 읽어(끝에 `/` 가 있는 꼴) 그 문서를 답한다. */
function documentFor(url: string): Response {
  return discoveryDocument(url.slice(0, url.length - WELL_KNOWN.length));
}

export function loginServerFetch(): LoginServerFetch {
  const requests: string[] = [];
  const redirects: string[] = [];
  const sent: SentRequest[] = [];
  const state: LoginServerFetch = {
    requests,
    redirects,
    sent,
    answer: documentFor,
    fetch: async (url, options) => {
      const request: SentRequest = {
        url,
        method: options.method,
        headers: options.headers,
        body: options.body instanceof URLSearchParams ? options.body.toString() : "",
      };
      requests.push(url);
      redirects.push(options.redirect);
      sent.push(request);
      return state.answer(url, options.signal, request);
    },
    reset: () => {
      requests.splice(0);
      redirects.splice(0);
      sent.splice(0);
      state.answer = documentFor;
    },
  };
  return state;
}
