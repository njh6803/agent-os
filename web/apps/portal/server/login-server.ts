// 받아 온 로그인 서버 항목에 비밀 값을 푸는 법을 붙여, 로그인에 쓰는 쪽이 저장 방식(암호화한 글과 그것이 묶인 값)을 모르고도 쓰게
// 한다(portal-login-admin 명세 "위젯 테스트 페이지의 서버가 항목을 받는 길"). 요청마다 사이트를 여는 묶음(`site-gate.ts`)이
// 이 값을 내고, portal-login 이 로그인에 쓴다. 요청을 받을 때마다 풀지 않고 부를 때만 푼다. 푼 값은 답에도 로그에도 싣지 않는다.

import type { SecretSeal } from "./secret-seal.ts";
import type { LoginServerSettings } from "./widget-admin.ts";

export interface LoginServer extends Omit<LoginServerSettings, "clientSecretSealed"> {
  /** 저장해 둔 비밀 값을 푼다. 풀지 못하면 undefined 다. 푼 값을 기억하지 않는다. */
  readonly openClientSecret: () => string | undefined;
}

export function withSecretOpener(
  settings: LoginServerSettings,
  secretSeal: SecretSeal,
): LoginServer {
  const { clientSecretSealed, ...shown } = settings;
  return {
    ...shown,
    openClientSecret: () =>
      secretSeal.open(clientSecretSealed, { issuer: shown.issuer, clientId: shown.clientId }),
  };
}
