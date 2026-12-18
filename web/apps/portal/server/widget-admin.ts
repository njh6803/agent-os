// 위젯 관리 서버의 안쪽 길(`GET /internal/portal-settings`)을 부르는 얇은 겉(portal-admin 명세 "위젯 테스트 페이지 설정을 데이터베이스로").
// 부르는 클라이언트는 `@agent-os/widget-admin-client` 의 생성 클라이언트이고 전역 `fetch` 를 직접 부르지 않는다.
//
// - 사이트의 값이 필요한 요청마다 부르고 요청 사이에 기억하지 않는다. 받아 오지 못했을 때 앞서 받은 값을 대신 쓰지 않는다.
// - 쿠키, 토큰, 브라우저의 머리를 싣지 않는다. 안쪽 길은 로그인을 보지 않는다.
// - 제한 시간은 만들 때 받는다(기본 2초). 넘기거나 닿지 못하거나 오류를 받거나 꼴에 맞지 않는 답을 받으면 "받아 오지 못했다"이고,
//   까닭의 종류만 한 줄 남긴다. 쿠키와 계정 이름은 이 파일에 들어오지 않는다(원칙 V).

import { createInternalClient } from "@agent-os/widget-admin-client/internal";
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
}

export type PortalSettings =
  | { readonly kind: "ok"; readonly sites: readonly PortalSiteSettings[] }
  | { readonly kind: "unavailable" };

export interface WidgetAdmin {
  /** 담은 사이트의 값을 위젯 관리 서버에서 받아 온다. 부를 때마다 새로 받는다. */
  portalSettings(): Promise<PortalSettings>;
}

/** 받아 오지 못한 까닭의 종류. 로그에 이 낱말만 싣는다. */
type Failure = "연결 실패" | "제한 시간" | "오류 답" | "꼴이 아님";

function logUnavailable(failure: Failure): PortalSettings {
  console.error(`위젯 테스트 페이지 설정을 받아 오지 못했다(${failure})`);
  return { kind: "unavailable" };
}

function isAssurance(value: unknown): value is Assurance {
  return ASSURANCES.some((assurance) => assurance === value);
}

/** 답의 사이트 하나가 계약의 꼴이면 그 값을, 아니면 undefined 를 낸다. */
function siteOf(raw: {
  readonly name: unknown;
  readonly issuer: unknown;
  readonly assurance: unknown;
  readonly report_url: unknown;
  readonly widget_name: unknown;
}): PortalSiteSettings | undefined {
  const { name, issuer, assurance, report_url: reportUrl, widget_name: widgetName } = raw;
  if (
    typeof name !== "string" ||
    typeof issuer !== "string" ||
    !isAssurance(assurance) ||
    typeof widgetName !== "string" ||
    !(reportUrl === null || typeof reportUrl === "string")
  ) {
    return undefined;
  }
  return { name, issuer, assurance, reportUrl: reportUrl ?? undefined, widgetName };
}

/** 사이트들이 모두 계약의 꼴이면 그 값들을, 하나라도 아니면 undefined 를 낸다. */
function sitesOf(
  raws: readonly Parameters<typeof siteOf>[0][],
): readonly PortalSiteSettings[] | undefined {
  const sites: PortalSiteSettings[] = [];
  for (const raw of raws) {
    const site = siteOf(raw);
    if (site === undefined) {
      return undefined;
    }
    sites.push(site);
  }
  return sites;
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
        const sites = Array.isArray(data?.sites) ? sitesOf(data.sites) : undefined;
        return sites === undefined ? logUnavailable("꼴이 아님") : { kind: "ok", sites };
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
