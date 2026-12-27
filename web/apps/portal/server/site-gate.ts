// 요청마다 사이트의 값을 위젯 관리 서버에서 받아 와 사이트마다 판정하는 묶음(portal-admin 명세 "위젯 테스트 페이지 설정을
// 데이터베이스로", "사이트마다의 검사와 닫힌 사이트"). 받는 것(`widget-admin.ts`)과 판정(`site-check.ts` 의 순수 함수)을 잇고,
// 사이트마다 열림이 바뀔 때 로그를 남긴다.
//
// - 앞서 받은 값을 기억하지 않는다. 기억하는 것은 사이트마다 마지막으로 로그에 남긴 상태 하나뿐이고, 로그를 상태가 바뀔 때만 남기려는
//   것이다. 받아 오지 못한 요청은 이 상태를 바꾸지 않는다.
// - 까닭이 하나라도 있는 사이트는 목록에서 빠진다. 다른 사이트는 그대로 선다.
// - 로그 줄에는 사이트 이름과 까닭의 이름만 싣는다. 키의 글, 출처, kid 는 싣지 않는다(원칙 V).
// - 같은 답에서 온 로그인 서버 항목을 이름으로 찾게 함께 낸다(`login-server.ts`). 요청 하나는 받아 온 값 하나로 끝까지 처리한다.

import { type LoginServer, withSecretOpener } from "./login-server.ts";
import type { SecretSeal } from "./secret-seal.ts";
import { type JudgeBasis, judgeSite } from "./site-check.ts";
import type { PortalSiteSettings, WidgetAdmin } from "./widget-admin.ts";

/** 열린 사이트 하나. 사이트의 값에 사이트 파일의 그 사이트 `audience`(토큰의 `aud`)가 붙는다. */
export interface OpenSite extends PortalSiteSettings {
  readonly audience: string;
}

export type OpenSites =
  | {
      readonly kind: "ok";
      readonly sites: readonly OpenSite[];
      /** 받아 온 로그인 서버 항목 전부. 이름으로 찾는다. 사이트의 `loginServer` 가 여기의 이름이다. */
      readonly loginServers: ReadonlyMap<string, LoginServer>;
    }
  | { readonly kind: "unavailable" };

export interface SiteGate {
  /** 지금 열 수 있는 사이트. 부를 때마다 위젯 관리 서버에서 새로 받고 판정한다. */
  open(): Promise<OpenSites>;
}

export function createSiteGate(
  widgetAdmin: WidgetAdmin,
  basis: JudgeBasis,
  secretSeal: SecretSeal,
): SiteGate {
  // 사이트 이름마다 마지막으로 로그에 남긴 줄. 받은 목록에서 빠진 사이트는 지워 다시 나타나면 다시 남긴다.
  let logged = new Map<string, string>();
  return {
    async open() {
      const settings = await widgetAdmin.portalSettings();
      if (settings.kind === "unavailable") {
        return settings;
      }
      const open: OpenSite[] = [];
      const lines = new Map<string, string>();
      for (const site of settings.sites) {
        const verdict = judgeSite(site, basis);
        lines.set(
          site.name,
          verdict.kind === "open"
            ? `위젯 테스트 페이지 사이트 ${site.name}: 열린다`
            : `위젯 테스트 페이지 사이트 ${site.name}: 열리지 않는다(${verdict.reasons.join(", ")})`,
        );
        if (verdict.kind === "open") {
          open.push({ ...site, audience: verdict.audience });
        }
      }
      for (const [name, line] of lines) {
        if (logged.get(name) !== line) {
          console.error(line);
        }
      }
      logged = lines;
      const loginServers = new Map(
        settings.loginServers.map((server) => [server.name, withSecretOpener(server, secretSeal)]),
      );
      return { kind: "ok", sites: open, loginServers };
    },
  };
}
