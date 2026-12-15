// Agent OS 의 로그인 확인 두 경로("지금 누구인지"와 "갱신")를 부르는 얇은 겉(portal-admin 명세 "로그인 확인"). 부르는 클라이언트는
// `@agent-os/api-client` 의 생성 클라이언트이고 전역 `fetch` 를 직접 부르지 않는다.
//
// - 전하는 것은 로그인 쿠키 둘을 담은 `Cookie` 머리뿐이다. `Origin`, `Sec-Fetch-Site`, `Referer`, 다른 쿠키, `X-Forwarded-For` 는
//   싣지 않는다. 같은 이름이 여럿이면 첫 것만 싣는다.
// - 쿠키를 기억하지 않는다. 클라이언트는 쿠키 통이 없고, 응답의 `Set-Cookie` 는 줄마다 꺼내 호출한 쪽에 돌려줄 뿐이다.
// - 서버가 스스로 갱신하지 않는다. 갱신은 호출하는 쪽(화면이 부른 끝점)이 일으킨다.
// - 제한 시간은 만들 때 받는다(기본 2초). 넘기거나 닿지 못하거나 서버 오류를 받으면 "확인하지 못했다"이고, 까닭의 종류만 한 줄
//   남긴다. 쿠키 값과 계정 이름은 어디에도 남기지 않는다(원칙 V).

import { createLoginClient } from "@agent-os/api-client/login";
import type { Cookie } from "./cookies.ts";

/** Agent OS 가 로그인 쿠키로 심는 쿠키 둘. 짧은 JWT 와 갱신용 번호다. */
export const LOGIN_COOKIE_NAMES: readonly string[] = ["__Host-aos_at", "__Host-aos_rt"];

export const DEFAULT_TIMEOUT_MS = 2000;

export type Who =
  | { readonly kind: "in"; readonly name: string }
  | { readonly kind: "out" }
  | { readonly kind: "unverified" };

export type Refreshed =
  | { readonly kind: "accepted"; readonly setCookies: readonly string[] }
  | { readonly kind: "rejected"; readonly setCookies: readonly string[] }
  | { readonly kind: "unverified" };

export interface AgentOs {
  who(cookies: readonly Cookie[]): Promise<Who>;
  refresh(cookies: readonly Cookie[]): Promise<Refreshed>;
}

/** 로그인 쿠키 둘만 골라 `Cookie` 머리 글로 만든다. 하나도 없으면 undefined 다. */
function loginCookieHeader(cookies: readonly Cookie[]): string | undefined {
  const pieces = LOGIN_COOKIE_NAMES.flatMap((name) => {
    const found = cookies.find((cookie) => cookie.name === name);
    return found === undefined ? [] : [`${found.name}=${found.value}`];
  });
  return pieces.length === 0 ? undefined : pieces.join("; ");
}

function logUnverified(reason: string): void {
  console.error(`로그인을 확인하지 못했다(${reason})`);
}

function failureName(error: unknown): string {
  return error instanceof Error ? error.name : "알 수 없는 오류";
}

export function createAgentOs(baseUrl: string, timeoutMs: number = DEFAULT_TIMEOUT_MS): AgentOs {
  const client = createLoginClient(baseUrl);
  return {
    async who(cookies) {
      const cookie = loginCookieHeader(cookies);
      if (cookie === undefined) {
        return { kind: "out" };
      }
      try {
        const { data, response } = await client.GET("/auth/me", {
          headers: { Cookie: cookie },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.status === 401) {
          return { kind: "out" };
        }
        if (response.ok && typeof data?.name === "string") {
          return { kind: "in", name: data.name };
        }
        logUnverified(`HTTP ${String(response.status)}`);
        return { kind: "unverified" };
      } catch (error: unknown) {
        logUnverified(failureName(error));
        return { kind: "unverified" };
      }
    },
    async refresh(cookies) {
      const cookie = loginCookieHeader(cookies);
      if (cookie === undefined) {
        return { kind: "rejected", setCookies: [] };
      }
      try {
        const { response } = await client.POST("/auth/refresh", {
          headers: { Cookie: cookie },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.ok) {
          return { kind: "accepted", setCookies: response.headers.getSetCookie() };
        }
        if (response.status === 401) {
          return { kind: "rejected", setCookies: response.headers.getSetCookie() };
        }
        logUnverified(`HTTP ${String(response.status)}`);
        return { kind: "unverified" };
      } catch (error: unknown) {
        logUnverified(failureName(error));
        return { kind: "unverified" };
      }
    },
  };
}
