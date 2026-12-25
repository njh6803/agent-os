/**
 * 사이트 하나를 뜰 때 읽은 사이트 파일과 개인 키에 대 보는 순수 함수(portal-admin 명세 "사이트마다의 검사와 닫힌 사이트"). 파일을
 * 읽지 않고 소켓도 쓰지 않는다. 사이트의 값은 요청마다 위젯 관리 서버에서 받아 오므로(`widget-admin.ts`) 판정도 요청마다 한다. 같은
 * 함수를 위젯 관리 서버에 열림을 알리는 안쪽 길(티켓 16)이 쓴다. 두 자리가 같은 사이트를 다르게 판정하지 않게 하기 위해서다.
 *
 * 까닭은 넷이다. 이 이름은 로그에 남고, 열림을 알리는 안쪽 길(티켓 16)이 위젯 관리 서버의 계약(`ClosedReason`)에서 가져온 같은 글자다.
 * - `issuer_not_in_site_file`: 그 발급자를 가진 사이트가 사이트 파일에 없다. 사이트 파일의 그 사이트가 있어야 볼 수 있는 둘
 *   (`origin_not_allowed`, `key_mismatch`)은 이때 내지 않는다.
 * - `origin_not_allowed`: 위젯 테스트 페이지의 공개 출처가 그 사이트의 허용 출처에 없다.
 * - `key_mismatch`: 설정의 kid 가 그 사이트의 공개 키에 없거나, 그 공개 키가 개인 키에서 난 공개 키와 다르거나 읽히지 않는다
 *   (SPKI DER 바이트로 견준다).
 * - `login_server_missing`: 신원 확인 방식이 로그인이나 둘 다인데 로그인 서버를 고르지 않았다(portal-login-admin 티켓 12).
 *   사이트의 값만 보므로 다른 까닭이 있어도 함께 내고 맨 뒤에 둔다.
 *
 * 에이전트가 사이트 파일의 열 에이전트에 드는지는 보지 않는다. 사이트가 여는 에이전트는 위젯 설정이 정해 이 설정에 없고, `serve` 가
 * 질문을 받을 때 사이트 파일에 없는 에이전트를 거절한다. 사이트 파일을 읽는 일과 개인 키를 읽는 일(`readPrivateKey`)은 뜰 때 한 번
 * 하고, 읽지 못하면 뜨지 않는다(`load.ts`).
 */

import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import type { Site, SiteFile } from "@agent-os/site-file";
import type { components } from "@agent-os/widget-admin-client/internal";
import type { PortalSiteSettings } from "./widget-admin.ts";

export type PrivateKeyRead = { readonly key: KeyObject } | { readonly problem: string };

/**
 * 까닭의 이름은 위젯 관리 서버의 계약(`ClosedReason`)이 정한 글자다. 이름을 계약에서 가져와, 계약에서 바뀌면 이 파일의 타입
 * 검사가 빨개진다. 아래 목록에 계약에 없는 이름이 있으면 여기서, 계약에만 있는 이름이 빠졌으면 `site-check.test.ts` 의 타입
 * 시험에서 컴파일되지 않는다.
 */
export type Reason = components["schemas"]["ClosedReason"];
export const REASONS = [
  "issuer_not_in_site_file",
  "origin_not_allowed",
  "key_mismatch",
  "login_server_missing",
] as const satisfies readonly Reason[];

/** 판정이 사이트의 값과 함께 받는 것. 뜰 때 읽은 사이트 파일과 설정의 공개 출처, kid 와 개인 키다. */
export interface JudgeBasis {
  readonly siteFile: SiteFile;
  readonly publicOrigin: string;
  readonly kid: string;
  readonly privateKey: KeyObject;
}

export type SiteVerdict =
  | {
      readonly kind: "open";
      /** 사이트 파일의 그 사이트 `audience`. 토큰의 `aud` 가 된다. */
      readonly audience: string;
    }
  | { readonly kind: "closed"; readonly reasons: readonly Reason[] };

/** 개인 키 PEM 의 글에서 RSA 개인 키를 읽는다. PKCS#8 과 PKCS#1 둘 다 받는다. 까닭에 글은 싣지 않는다. */
export function readPrivateKey(text: string): PrivateKeyRead {
  let key: KeyObject;
  try {
    key = createPrivateKey(text);
  } catch {
    return { problem: "portal.private_key: 개인 키로 읽지 못한다" };
  }
  if (key.asymmetricKeyType !== "rsa") {
    return { problem: "portal.private_key: RSA 개인 키가 아니다" };
  }
  return { key };
}

/** 판정이 보는 사이트의 값. */
export type JudgedSite = Pick<PortalSiteSettings, "issuer" | "assurance" | "loginServer">;

/** 사이트 하나가 열리는지, 닫히면 그 까닭들을 낸다. 같은 입력이면 같은 답이다. */
export function judgeSite(site: JudgedSite, basis: JudgeBasis): SiteVerdict {
  const missing: Reason[] =
    site.assurance !== "anonymous" && site.loginServer === undefined
      ? ["login_server_missing"]
      : [];
  const entry = basis.siteFile.sites.find(({ issuer }) => issuer === site.issuer);
  if (entry === undefined) {
    return { kind: "closed", reasons: ["issuer_not_in_site_file", ...missing] };
  }
  const reasons: Reason[] = [
    ...(entry.allowedOrigins.includes(basis.publicOrigin) ? [] : ["origin_not_allowed" as const]),
    ...(keyMatches(basis.kid, entry, basis.privateKey) ? [] : ["key_mismatch" as const]),
    ...missing,
  ];
  return reasons.length === 0
    ? { kind: "open", audience: entry.audience }
    : { kind: "closed", reasons };
}

function keyMatches(kid: string, site: Site, privateKey: KeyObject): boolean {
  const chosen = site.publicKeys.find((key) => key.kid === kid);
  if (chosen === undefined) {
    return false;
  }
  const published = spkiOf(chosen.pem);
  const own = spkiOf(privateKey);
  return published !== undefined && own !== undefined && published.equals(own);
}

/**
 * 공개 키의 SPKI DER 바이트. 공개 키 PEM 이나 개인 키 객체(그 키에서 난 공개 키)를 받는다. 읽히지 않으면 undefined.
 * `createPublicKey` 는 공개 키 객체를 받지 않고, 글로 받은 개인 키 PEM 에서도 공개 키를 뽑아 준다. 사이트 파일의 `pem` 에
 * 개인 키가 들어도 통과하지 않게 글은 `BEGIN PUBLIC KEY` 표지가 있는 것만 받는다(서버 쪽도 SPKI 공개 키 PEM 만 받는다).
 */
function spkiOf(source: string | KeyObject): Buffer | undefined {
  if (typeof source === "string" && !source.includes("-----BEGIN PUBLIC KEY-----")) {
    return undefined;
  }
  try {
    return createPublicKey(source).export({ type: "spki", format: "der" });
  } catch {
    return undefined;
  }
}
