// 요청 처리기가 쓰는 값. 시작 검사를 지난 결과(`load.ts`)에서 요청마다 필요한 것만 뽑아 두고, 시계와 식별자 만들기와 바깥 서버를
// 부르는 길은 인자로 받아 시험이 고정한다(pilot-portal 명세 "HTTP 요청 처리기와 서버"). 사이트의 값은 여기 두지 않는다. 요청마다
// 위젯 관리 서버에서 받아 오는 것이라 `sites` 가 그 일을 하는 묶음이다(`site-gate.ts`).

import type { KeyObject } from "node:crypto";
import type { AgentOs } from "./agent-os.ts";
import type { Assets } from "./assets.ts";
import type { LoadedPortal } from "./load.ts";
import { type LoginCookies, loginCookies } from "./login-cookies.ts";
import type { Oidc } from "./oidc.ts";
import { type SecretSeal, secretSeal } from "./secret-seal.ts";
import { type JudgedSite, judgeSite, type SiteVerdict } from "./site-check.ts";
import { createSiteGate, type SiteGate } from "./site-gate.ts";
import type { WidgetAdmin } from "./widget-admin.ts";

/**
 * 요청 처리가 바깥에서 받는 다섯. 서버는 실제 시계와 `randomUUID` 와 두 서버의 클라이언트와 로그인 서버를 부르는 길을, 시험은
 * 고정한 값과 대역을 준다.
 */
export interface PortalSources {
  /** 운영자의 로그인을 묻는 길. 지금 누구인지와 갱신 둘뿐이다. */
  readonly agentOs: AgentOs;
  /** 사이트의 값을 받아 오는 길. 위젯 테스트 페이지에 담은 사이트와 로그인 서버 항목의 목록을 한 번에 받는다. */
  readonly widgetAdmin: WidgetAdmin;
  /** 회사의 로그인 서버를 부르는 길. 설정 문서를 기억하므로 서버에 하나다. */
  readonly oidc: Oidc;
  /** 지금. 에포크 밀리초다(`Date.now` 와 같다). */
  readonly now: () => number;
  /** 새 익명 식별자. 소문자 UUID v4 여야 한다. */
  readonly newAnonymousId: () => string;
}

export interface PortalContext {
  readonly publicOrigin: string;
  readonly kid: string;
  /** 시작 때 읽어 둔 개인 키. 모든 사이트의 토큰에 서명한다. */
  readonly privateKey: KeyObject;
  /** 요청마다 위젯 관리 서버에서 사이트를 받아 판정해 열 수 있는 사이트를 낸다. */
  readonly sites: SiteGate;
  /**
   * 사이트 하나가 열리는지 시작 때 읽은 사이트 파일과 개인 키에 대 본다. `sites` 가 쓰는 판정과 같은 함수다. 위젯 관리 서버가
   * 요청에 실어 보낸 값으로 부르는 안쪽 길이 쓴다.
   */
  readonly judge: (site: JudgedSite) => SiteVerdict;
  /** 로그인 서버의 비밀 값을 암호화하고 푼다. 열쇠는 시작 때 개인 키에서 한 번 끌어낸다. */
  readonly secretSeal: SecretSeal;
  /** 회사 로그인의 쿠키를 쓰고 읽는다. 서명 열쇠는 시작 때 개인 키에서 한 번 끌어낸다. */
  readonly loginCookies: LoginCookies;
  /** 시작 때 지어 둔 페이지와 정적 파일과 글꼴 표. 요청 처리 중에는 파일을 읽지 않는다. */
  readonly assets: Assets;
  readonly agentOs: AgentOs;
  readonly oidc: Oidc;
  readonly now: () => number;
  readonly newAnonymousId: () => string;
}

/**
 * 시작 검사를 지난 결과와 바깥에서 받는 것으로 요청 처리가 쓰는 값을 짓는다. 사이트의 판정은 시작 때 읽은 사이트 파일과 개인 키를
 * 쓰고, 어긋난 사이트는 서버가 뜨는 것을 막지 않는다. 그 사이트만 요청마다 닫힌다.
 */
export function portalContext(
  loaded: LoadedPortal,
  assets: Assets,
  sources: PortalSources,
): PortalContext {
  const { config, privateKey, siteFile } = loaded;
  const basis = { siteFile, publicOrigin: config.publicOrigin, kid: config.kid, privateKey };
  const seal = secretSeal(privateKey);
  return {
    publicOrigin: config.publicOrigin,
    kid: config.kid,
    privateKey,
    sites: createSiteGate(sources.widgetAdmin, basis, seal),
    judge: (site) => judgeSite(site, basis),
    secretSeal: seal,
    loginCookies: loginCookies(privateKey, config.publicOrigin),
    assets,
    agentOs: sources.agentOs,
    oidc: sources.oidc,
    now: sources.now,
    newAnonymousId: sources.newAnonymousId,
  };
}
