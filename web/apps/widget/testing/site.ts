// 위젯을 품은 사이트의 흉내. iframe 의 부모 창이 토큰 요청에 답한다. jsdom 의 창은 맨 위 창이라 `window.parent` 가
// 자기 자신이다. 그래서 위젯이 부모에 보낸 토큰 요청은 같은 창의 message 사건으로 오고, 사이트의 답도 같은 창에
// 출처와 보낸 창을 정해 사건으로 넣는다.
//
// 토큰은 JWT 의 꼴(머리.페이로드.서명)이다. 위젯은 서명을 검증하지 않고 페이로드의 `iss`·`sub` 만 풀어 저장의 묶음과
// 견준다(web-widget 명세 "저장"). 그래서 서명 자리에 이름을 두어 시험이 어느 토큰이 실렸는지 가른다.

export const SITE_ORIGIN = "https://shop.example";

/** 시험의 기본 발급자와 주체. */
export const ISSUER = "https://shop.example";
export const SUBJECT = "user-1";

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 페이로드가 `claims` 인 JWT 꼴의 토큰. 서명 자리는 `name` 이다. */
export function siteToken(
  name = "signed",
  claims: Readonly<Record<string, unknown>> = { iss: ISSUER, sub: SUBJECT },
): string {
  return `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify(claims))}.${name}`;
}

/**
 * 지금 발급한 토큰. `iat` 와 `exp` 를 싣어 위젯이 끝을 잴 수 있다(widget-login-state 명세 "끝을 재는 법"). 시간은 가짜 시계의
 * `Date.now()` 를 따르고 수명은 초 단위다. 서명 자리는 `name` 이다.
 */
export function timedToken(name = "signed", lifetime = 120, subject = SUBJECT): string {
  const now = Math.floor(Date.now() / 1_000);
  return siteToken(name, { iss: ISSUER, sub: subject, iat: now, exp: now + lifetime });
}

/** `serveTimedTokens` 가 적는 것. `subject` 를 바꾸면 그다음 물음부터 그 주체의 토큰으로 답한다. */
export interface TimedSite {
  /** 받은 물음의 id. 차례대로. */
  readonly ids: string[];
  /** 낸 토큰. 차례대로이고 서명 자리가 `t1`, `t2`, … 다. */
  readonly issued: string[];
  subject: string;
}

/** 토큰 요청마다 새로 발급한 토큰으로 답한다. 물음마다 서명 자리가 달라 어느 토큰이 쓰였는지 가를 수 있다. */
export function serveTimedTokens(lifetime = 120): TimedSite {
  const site: TimedSite = { ids: [], issued: [], subject: SUBJECT };
  onTokenRequest(({ id }) => {
    site.ids.push(id);
    const token = timedToken(`t${String(site.issued.length + 1)}`, lifetime, site.subject);
    site.issued.push(token);
    post({ type: "agent-os/token", id, token });
  });
  return site;
}

export interface TokenRequest {
  readonly id: string;
  /** 위젯이 보낸 메시지 전체. 까닭 칸(`reason`)이 실렸는지 글자 그대로 본다. */
  readonly message: object;
}

const listeners: ((event: MessageEvent<unknown>) => void)[] = [];

/** 위젯의 토큰 요청마다 부른다. setup.ts 가 시험마다 걷는다. */
export function onTokenRequest(handle: (request: TokenRequest) => void): void {
  const listener = (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "type" in data &&
      data.type === "agent-os/token-request" &&
      "id" in data &&
      typeof data.id === "string"
    ) {
      handle({ id: data.id, message: data });
    }
  };
  listeners.push(listener);
  window.addEventListener("message", listener);
}

/** 위젯 창에 메시지 하나를 넣는다. 처음 값은 허용 출처의 부모 창이 보낸 것이다. */
export function post(
  data: unknown,
  from: { readonly origin?: string; readonly source?: Window | null } = {},
): void {
  window.dispatchEvent(
    new MessageEvent("message", {
      data,
      origin: from.origin ?? SITE_ORIGIN,
      source: from.source === undefined ? window : from.source,
    }),
  );
}

/** 토큰 요청마다 이 토큰으로 답한다. 받은 요청의 id 를 차례로 적어 돌려준다. */
export function serveTokens(token = siteToken()): string[] {
  const ids: string[] = [];
  onTokenRequest(({ id }) => {
    ids.push(id);
    post({ type: "agent-os/token", id, token });
  });
  return ids;
}

/**
 * 앞서 건 답을 걷고, 이제부터 토큰 요청마다 이 토큰으로 답한다. null 이면 토큰을 주지 않는다는 답이다. 받은 요청의 id 를
 * 차례로 적어 돌려준다.
 */
export function answerTokens(token: string | null): string[] {
  removeTokenListeners();
  const ids: string[] = [];
  onTokenRequest(({ id }) => {
    ids.push(id);
    post({ type: "agent-os/token", id, token });
  });
  return ids;
}

export function removeTokenListeners(): void {
  for (const listener of listeners.splice(0)) {
    window.removeEventListener("message", listener);
  }
}
