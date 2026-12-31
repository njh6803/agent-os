// 위젯을 품거나 연 사이트의 흉내. 토큰 요청에 사이트가 답한다. jsdom 의 창은 맨 위 창이라 `window.parent` 가 자기 자신이고
// `window.opener` 가 null 이다. 그래서 위젯이 묻는 상대를 시험이 바꾼다(widget-login-state 티켓 11). jsdom 은 `parent` 와
// `opener` 를 다시 정의할 수 있어(`Object.defineProperty`) 위젯 코드에 시험용 이음매를 두지 않는다.
//
// - iframe 방식(기본, setup.ts 가 사례마다 건다): `window.parent` 가 사이트의 창(부모)이다.
// - URL 방식(`useOpenedWindow`): `window.parent` 는 자기 자신이고 `window.opener` 가 사이트의 창(연 창)이거나 null 이다.
//
// 사이트의 창은 jsdom 이 만든 iframe 의 창이라 `window` 와 다른 창이다. 위젯이 그 창에 보낸 토큰 요청(`postMessage`)은 위젯
// 창의 message 사건으로 모이고(기록은 `sent`), 사이트의 답(`post`)도 위젯 창에 출처와 보낸 창을 정해 사건으로 넣는다. 보낸 창이
// 묻는 상대와 같은지를 위젯이 가리는지 보려고, 답의 처음 보낸 창은 지금 묻는 상대이고 `stranger` 는 그 밖의 창이다.
//
// 토큰은 JWT 의 꼴(머리.페이로드.서명)이다. 위젯은 서명을 검증하지 않고 페이로드의 `iss`·`sub` 만 풀어 저장의 묶음과
// 견준다(web-widget 명세 "저장"). 그래서 서명 자리에 이름을 두어 시험이 어느 토큰이 실렸는지 가른다.

export const SITE_ORIGIN = "https://shop.example";

// node 환경의 시험(창이 없는 프로젝트)도 이 파일을 불러올 수 있어(testing 의 다른 도우미가 함께 가져온다) 창이 없으면 비워 둔다.
const HAS_WINDOW = typeof window !== "undefined";
const ORIGINAL_PARENT = HAS_WINDOW ? Object.getOwnPropertyDescriptor(window, "parent") : undefined;
const ORIGINAL_OPENER = HAS_WINDOW ? Object.getOwnPropertyDescriptor(window, "opener") : undefined;

/** 사이트의 창 셋. 부모 창(iframe 방식), 연 창(URL 방식), 물은 상대가 아닌 창이다. */
type SiteWindowName = "parent" | "opener" | "stranger";

/** 위젯이 사이트의 창에 보낸 메시지와 대상 출처. 보낸 차례대로이고 setup.ts 가 사례마다 비운다. */
export const sent: {
  readonly to: SiteWindowName;
  readonly message: unknown;
  readonly targetOrigin: string;
}[] = [];

const frames: HTMLIFrameElement[] = [];
let answering: Window | null = null;
let openerClosed = false;

/** 사이트의 창 하나를 만든다. 위젯이 그 창에 보낸 메시지는 `sent` 에 적히고 위젯 창의 message 사건으로 온다. */
function siteWindow(name: SiteWindowName): Window {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  document.body.append(frame);
  frames.push(frame);
  const made = frame.contentWindow;
  if (made === null) {
    throw new Error("사이트의 창을 만들지 못했다");
  }
  Object.defineProperty(made, "postMessage", {
    configurable: true,
    value: (message: unknown, targetOrigin: string) => {
      sent.push({ to: name, message, targetOrigin });
      window.postMessage(message, targetOrigin);
    },
  });
  return made;
}

function define(name: "parent" | "opener", value: unknown): void {
  Object.defineProperty(window, name, { configurable: true, value });
}

/** 위젯이 iframe 안에 있는 것으로 꾸민다. 부모 창이 사이트이고 답은 그 창에서 온다. setup.ts 가 사례마다 건다. */
export function useFrameParent(): Window {
  const parent = siteWindow("parent");
  define("parent", parent);
  define("opener", null);
  answering = parent;
  return parent;
}

export interface OpenedWindow {
  /** 연 창. 연 창이 없는 꾸밈(`opener: false`)이면 null 이다. */
  readonly opener: Window | null;
  /** 연 창을 닫는다(`closed` 가 참이 된다). 연 창이 없으면 아무 일도 하지 않는다. */
  readonly close: () => void;
}

/**
 * 위젯이 `window.open` 으로 열린 최상위 창인 것으로 꾸민다. `opener: false` 면 주소를 직접 열었거나 연결이 끊긴 것이라
 * `window.opener` 가 null 이다. 앞서 건 iframe 의 부모는 걷는다.
 */
export function useOpenedWindow(options: { readonly opener?: boolean } = {}): OpenedWindow {
  define("parent", window);
  openerClosed = false;
  if (options.opener === false) {
    define("opener", null);
    answering = null;
    return { opener: null, close: () => undefined };
  }
  const opener = siteWindow("opener");
  Object.defineProperty(opener, "closed", { configurable: true, get: () => openerClosed });
  define("opener", opener);
  answering = opener;
  return {
    opener,
    close: () => {
      openerClosed = true;
    },
  };
}

/** 위젯이 묻는 상대도 연 창도 아닌 다른 사이트의 창. 위젯이 그 창의 답을 받지 않는지 볼 때 쓴다. */
export function stranger(): Window {
  return siteWindow("stranger");
}

/** 앞서 건 꾸밈을 걷는다. setup.ts 가 사례마다 부른다. */
export function resetSite(): void {
  for (const frame of frames.splice(0)) {
    frame.remove();
  }
  sent.splice(0);
  openerClosed = false;
  answering = null;
  for (const [name, original] of [
    ["parent", ORIGINAL_PARENT],
    ["opener", ORIGINAL_OPENER],
  ] as const) {
    if (original !== undefined) {
      Object.defineProperty(window, name, original);
    }
  }
}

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
export function timedToken(
  name = "signed",
  lifetime = 120,
  subject = SUBJECT,
  claims: Readonly<Record<string, unknown>> = {},
): string {
  const now = Math.floor(Date.now() / 1_000);
  return siteToken(name, { iss: ISSUER, sub: subject, iat: now, exp: now + lifetime, ...claims });
}

/** `serveTimedTokens` 가 적는 것. `subject` 를 바꾸면 그다음 물음부터 그 주체의 토큰으로 답한다. */
export interface TimedSite {
  /** 받은 물음의 id. 차례대로. */
  readonly ids: string[];
  /** 낸 토큰. 차례대로이고 서명 자리가 `t1`, `t2`, … 다. */
  readonly issued: string[];
  subject: string;
  /** 참이면 토큰에 로그인 확인 표시(`login_verified: true`)를 싣는다. */
  verified: boolean;
  /** 참이면 답에 `signedIn: true` 를 싣는다. */
  signedIn: boolean;
  /** 있으면 토큰에 로그인하기 전의 익명 주체(`anonymous_sub`)로 싣는다. */
  anonymousSub: string | null;
}

/** 토큰 요청마다 새로 발급한 토큰으로 답한다. 물음마다 서명 자리가 달라 어느 토큰이 쓰였는지 가를 수 있다. */
export function serveTimedTokens(lifetime = 120): TimedSite {
  const site: TimedSite = {
    ids: [],
    issued: [],
    subject: SUBJECT,
    verified: false,
    signedIn: false,
    anonymousSub: null,
  };
  onTokenRequest(({ id }) => {
    site.ids.push(id);
    const name = `t${String(site.issued.length + 1)}`;
    const claims = {
      ...(site.verified ? { login_verified: true } : {}),
      ...(site.anonymousSub === null ? {} : { anonymous_sub: site.anonymousSub }),
    };
    const token = timedToken(name, lifetime, site.subject, claims);
    site.issued.push(token);
    post({ type: "agent-os/token", id, token, ...(site.signedIn ? { signedIn: true } : {}) });
  });
  return site;
}

/** 로그인한 뒤의 주체. `logIn` 의 처음 값이다. */
export const MEMBER = "member-1";

/**
 * 로그인하면 주체가 바뀌는 사이트에서, 이 브라우저의 익명 주체(`SUBJECT`)가 `member` 로 로그인한 뒤의 토큰을 내게 한다.
 * 사이트는 로그인 확인 표시와 익명 주체를 함께 적는다(step-up-login 명세 "위젯의 대화 넘겨받기와 열린 스트림 닫기").
 */
export function logIn(site: TimedSite, member = MEMBER): void {
  site.subject = member;
  site.verified = true;
  site.signedIn = true;
  site.anonymousSub = SUBJECT;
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

/** 위젯 창에 메시지 하나를 넣는다. 처음 값은 허용 출처에서 위젯이 묻는 상대(부모 창이나 연 창)가 보낸 것이다. */
export function post(
  data: unknown,
  from: { readonly origin?: string; readonly source?: Window | null } = {},
): void {
  window.dispatchEvent(
    new MessageEvent("message", {
      data,
      origin: from.origin ?? SITE_ORIGIN,
      source: from.source === undefined ? answering : from.source,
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
