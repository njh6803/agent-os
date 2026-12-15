// 위젯 관리 화면이 컨테이너가 뜰 때 받는 시작 값 가운데 화면이 링크로 쓰는 둘(portal-admin 티켓 03). 이미지에 굳히지 않고
// 환경에서 읽는다. 둘 다 없어도 뜬다(없으면 `links.ts` 가 지금 화면과 같은 이름으로 짓는다). 위젯 관리 서버의 주소는 화면이
// 아니라 중계가 쓰고 없으면 뜨지 않아 `tools/loopback.ts` 가 읽는다.
//
// 읽는 자리는 둘이다. 시작 래퍼(`tools/start.ts`)가 next 를 부르기 전에 읽어 틀린 값이면 뜨지 않고, 서버가 그리는 레이아웃
// (`app/layout.tsx`, `components/pages/WidgetAdminScreen.tsx` 로 넘긴다)이 요청마다 읽어 브라우저로 넘긴다.

export const ADMIN_ADDRESS_ENV = "WIDGET_ADMIN_UI_ADMIN_URL";
export const PORTAL_ADDRESS_ENV = "WIDGET_ADMIN_UI_PORTAL_URL";

/** 화면이 링크로 쓰는 주소 둘. 없으면 null 이다. */
export interface StartValues {
  readonly adminAddress: string | null;
  readonly portalAddress: string | null;
}

/**
 * 한 값의 구성 오류. http(s) 주소 하나이고 계정·질의·조각이 없으면 null. 진단은 받은 값을 싣지 않는다. 계정의 비밀번호가 터미널과
 * CI 로그에 남는다(원칙 V).
 */
function addressProblem(name: string, value: string): string | null {
  const url = URL.parse(value);
  if (
    url === null ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return `${name} 는 http 나 https 주소 하나다(예: https://admin.example.com:8443). 계정, 질의, 조각은 받지 않는다.`;
  }
  return null;
}

/** 환경에서 둘을 읽는다. 빈 값은 없는 것이다. 틀린 값이 하나라도 있으면 그 진단을 돌려준다. */
export function startValuesFrom(
  env: Readonly<Record<string, string | undefined>>,
): { readonly values: StartValues } | { readonly problem: string } {
  const read = (
    name: string,
  ): { readonly address: string | null } | { readonly problem: string } => {
    const value = env[name];
    if (value === undefined || value === "") {
      return { address: null };
    }
    const problem = addressProblem(name, value);
    return problem === null ? { address: new URL(value).href } : { problem };
  };
  const admin = read(ADMIN_ADDRESS_ENV);
  if ("problem" in admin) {
    return admin;
  }
  const portal = read(PORTAL_ADDRESS_ENV);
  if ("problem" in portal) {
    return portal;
  }
  return { values: { adminAddress: admin.address, portalAddress: portal.address } };
}
