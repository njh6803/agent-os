// 위젯 관리 서버의 안쪽 길(`GET /internal/portal-settings`)을 부르는 얇은 겉(portal-admin 명세 "위젯 테스트 페이지 설정을 데이터베이스로").
// 부르는 클라이언트는 `@agent-os/widget-admin-client` 의 생성 클라이언트이고 전역 `fetch` 를 직접 부르지 않는다.
//
// - 사이트의 값이 필요한 요청마다 부르고 요청 사이에 기억하지 않는다. 받아 오지 못했을 때 앞서 받은 값을 대신 쓰지 않는다.
// - 쿠키, 토큰, 브라우저의 머리를 싣지 않는다. 안쪽 길은 로그인을 보지 않는다.
// - 제한 시간은 만들 때 받는다(기본 2초). 넘기거나 닿지 못하거나 오류를 받거나 꼴에 맞지 않는 답을 받으면 "받아 오지 못했다"이고,
//   까닭의 종류만 한 줄 남긴다. 쿠키와 계정 이름은 이 파일에 들어오지 않는다(원칙 V).
// - 답은 담은 사이트와 로그인 서버 항목의 목록이다(portal-login-admin 명세 "위젯 테스트 페이지의 서버가 항목을 받는 길"). 사이트가
//   가리키는 이름이 목록에 없으면 고르지 않은 것으로 다룬다. 항목의 비밀 값은 암호화한 글 그대로 들고 여기서 풀지 않는다
//   (푸는 길은 `login-server.ts`).

import { type components, createInternalClient } from "@agent-os/widget-admin-client/internal";
import { ASSURANCES, type Assurance } from "./config.ts";

export const DEFAULT_TIMEOUT_MS = 2000;

/** 위젯 테스트 페이지에 담은 사이트 하나의 값. 판정(`site-check.ts`)과 답을 짓는 부분이 받는다. */
export interface PortalSiteSettings {
  readonly name: string;
  readonly issuer: string;
  readonly assurance: Assurance;
  /** 보고서 링크. 없으면 undefined 이고 "들어온 사람"의 답에서는 null 이다. */
  readonly reportUrl: string | undefined;
  /** 위젯의 이름. 비어 있으면 빈 글이다. */
  readonly widgetName: string;
  /** 고른 로그인 서버 항목의 이름. 고르지 않았거나 받아 온 목록에 그 이름이 없으면 undefined 다. */
  readonly loginServer: string | undefined;
}

type SiteWire = components["schemas"]["PortalSite"];
type LoginServerWire = components["schemas"]["PortalLoginServer"];
type SettingsWire = components["schemas"]["PortalSettings"];

/** 계약의 칸 이름만 가진, 값을 아직 확인하지 않은 답 조각. 계약이 칸의 이름을 바꾸거나 빼면 읽는 쪽이 컴파일되지 않는다. */
export type Unchecked<Wire> = Readonly<Partial<Record<keyof Wire, unknown>>>;

/** 로그인 서버 항목 하나. 칸의 뜻은 portal-login-admin 명세 "항목의 칸"이 원천이고 `clientSecretSealed` 는 암호화한 글이다. */
export interface LoginServerSettings {
  readonly name: string;
  readonly method: LoginServerWire["method"];
  readonly issuer: string;
  readonly clientId: string;
  readonly clientSecretSealed: string;
  readonly clientAuth: LoginServerWire["client_auth"];
  readonly subjectClaim: string;
  readonly scopes: readonly string[];
  readonly session: LoginServerWire["session"];
  /** 로그인을 유지하는 분. `session` 이 `id_token` 이면 undefined 다. */
  readonly sessionMinutes: number | undefined;
  readonly logout: LoginServerWire["logout"];
}

export type PortalSettings =
  | {
      readonly kind: "ok";
      readonly sites: readonly PortalSiteSettings[];
      readonly loginServers: readonly LoginServerSettings[];
    }
  | { readonly kind: "unavailable" };

export interface WidgetAdmin {
  /** 담은 사이트와 로그인 서버 항목의 값을 위젯 관리 서버에서 받아 온다. 부를 때마다 새로 받는다. */
  portalSettings(): Promise<PortalSettings>;
}

/** 받아 오지 못한 까닭의 종류. 로그에 이 낱말만 싣는다. */
type Failure = "연결 실패" | "제한 시간" | "오류 답" | "꼴이 아님";

function logUnavailable(failure: Failure): PortalSettings {
  console.error(`위젯 테스트 페이지 설정을 받아 오지 못했다(${failure})`);
  return { kind: "unavailable" };
}

export function isAssurance(value: unknown): value is Assurance {
  return ASSURANCES.some((assurance) => assurance === value);
}

/** 답의 사이트 하나가 계약의 꼴이면 그 값을, 아니면 undefined 를 낸다. */
function siteOf(raw: Unchecked<SiteWire>): PortalSiteSettings | undefined {
  const {
    name,
    issuer,
    assurance,
    report_url: reportUrl,
    widget_name: widgetName,
    login_server: loginServer,
  } = raw;
  if (
    typeof name !== "string" ||
    typeof issuer !== "string" ||
    !isAssurance(assurance) ||
    typeof widgetName !== "string" ||
    !(reportUrl === null || typeof reportUrl === "string") ||
    !(loginServer === null || typeof loginServer === "string")
  ) {
    return undefined;
  }
  return {
    name,
    issuer,
    assurance,
    reportUrl: reportUrl ?? undefined,
    widgetName,
    loginServer: loginServer ?? undefined,
  };
}

// 계약이 고르는 값을 더하거나 빼면 아래 표의 타입이 어긋나 컴파일이 멈춘다.
const METHODS: Readonly<Record<LoginServerWire["method"], true>> = { oidc: true };
const CLIENT_AUTHS: Readonly<Record<LoginServerWire["client_auth"], true>> = {
  basic: true,
  post: true,
};
const SESSIONS: Readonly<Record<LoginServerWire["session"], true>> = {
  fixed: true,
  id_token: true,
};
const LOGOUTS: Readonly<Record<LoginServerWire["logout"], true>> = {
  local: true,
  login_server: true,
};

function isWordOf<Word extends string>(
  words: Readonly<Record<Word, true>>,
  value: unknown,
): value is Word {
  return typeof value === "string" && Object.hasOwn(words, value);
}

function isStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** 답의 로그인 서버 항목 하나가 계약의 꼴이면 그 값을, 아니면 undefined 를 낸다. */
function loginServerOf(raw: Unchecked<LoginServerWire>): LoginServerSettings | undefined {
  const {
    name,
    method,
    issuer,
    client_id: clientId,
    client_secret_sealed: clientSecretSealed,
    client_auth: clientAuth,
    subject_claim: subjectClaim,
    scopes,
    session,
    session_minutes: sessionMinutes,
    logout,
  } = raw;
  if (
    typeof name !== "string" ||
    !isWordOf(METHODS, method) ||
    typeof issuer !== "string" ||
    typeof clientId !== "string" ||
    typeof clientSecretSealed !== "string" ||
    !isWordOf(CLIENT_AUTHS, clientAuth) ||
    typeof subjectClaim !== "string" ||
    !isStringList(scopes) ||
    !isWordOf(SESSIONS, session) ||
    !(sessionMinutes === null || Number.isInteger(sessionMinutes)) ||
    !isWordOf(LOGOUTS, logout)
  ) {
    return undefined;
  }
  return {
    name,
    method,
    issuer,
    clientId,
    clientSecretSealed,
    clientAuth,
    subjectClaim,
    scopes,
    session,
    sessionMinutes: typeof sessionMinutes === "number" ? sessionMinutes : undefined,
    logout,
  };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 목록의 원소가 모두 계약의 꼴이면 그 값들을, 목록이 아니거나 하나라도 아니면 undefined 를 낸다. */
function listOf<Value>(
  raws: unknown,
  read: (raw: Readonly<Record<string, unknown>>) => Value | undefined,
): readonly Value[] | undefined {
  if (!Array.isArray(raws)) {
    return undefined;
  }
  const values: Value[] = [];
  for (const raw of raws) {
    const value = isRecord(raw) ? read(raw) : undefined;
    if (value === undefined) {
      return undefined;
    }
    values.push(value);
  }
  return values;
}

/** 답의 몸이 계약의 꼴이면 그 값을, 아니면 undefined 를 낸다. 목록에 없는 항목의 이름을 가리키는 사이트는 고르지 않은 것이 된다. */
function settingsOf(body: unknown): PortalSettings | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const { sites: rawSites, login_servers: rawLoginServers }: Unchecked<SettingsWire> = body;
  const sites = listOf(rawSites, siteOf);
  const loginServers = listOf(rawLoginServers, loginServerOf);
  if (sites === undefined || loginServers === undefined) {
    return undefined;
  }
  const names = new Set(loginServers.map((server) => server.name));
  return {
    kind: "ok",
    sites: sites.map((site) =>
      site.loginServer === undefined || names.has(site.loginServer)
        ? site
        : { ...site, loginServer: undefined },
    ),
    loginServers,
  };
}

export function createWidgetAdmin(
  baseUrl: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): WidgetAdmin {
  const client = createInternalClient(new URL(baseUrl));
  return {
    async portalSettings() {
      try {
        const { data, response } = await client.GET("/internal/portal-settings", {
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          return logUnavailable("오류 답");
        }
        return settingsOf(data) ?? logUnavailable("꼴이 아님");
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "TimeoutError") {
          return logUnavailable("제한 시간");
        }
        // 몸이 JSON 이 아니면 생성 클라이언트가 읽다가 던진다. 닿았으나 꼴이 아닌 답이다.
        if (error instanceof SyntaxError) {
          return logUnavailable("꼴이 아님");
        }
        return logUnavailable("연결 실패");
      }
    },
  };
}
