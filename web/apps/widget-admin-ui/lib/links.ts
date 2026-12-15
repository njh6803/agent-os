// 화면이 링크로 만들 주소 둘(portal-admin 티켓 03). 시작 값으로 받은 주소가 있으면 그대로 쓰고, 없으면 지금 화면과 같은 이름
// (호스트)으로 짓는다. 로그인 쿠키가 그 이름에만 실리기 때문이다(명세 "포트와 compose"). 관리 화면은 그 이름의 관리 화면용 기본
// 포트(8443)이고, 위젯 테스트 페이지는 그 이름의 방문자용 주소(기본 포트) 아래 `/portal/` 이다.

/** 지금 화면의 출처에서 읽는 두 값(`location.protocol`, `location.hostname`). */
export interface Place {
  readonly protocol: string;
  readonly hostname: string;
}

/** 관리 화면용 기본 포트(ADR 0062 결정 "포트와 TLS"). */
export const ADMIN_DEFAULT_PORT = "8443";
/** 위젯 테스트 페이지가 방문자용 주소 아래 서는 경로. */
export const PORTAL_PATH = "/portal/";

function sameName(place: Place): URL {
  return new URL(`${place.protocol}//${place.hostname}`);
}

/** 관리 화면의 주소. */
export function adminLink(configured: string | null, place: Place): string {
  if (configured !== null) {
    return configured;
  }
  const url = sameName(place);
  url.port = ADMIN_DEFAULT_PORT;
  return url.href;
}

/** 위젯 테스트 페이지의 주소. */
export function portalLink(configured: string | null, place: Place): string {
  if (configured !== null) {
    return configured;
  }
  const url = sameName(place);
  url.pathname = PORTAL_PATH;
  return url.href;
}
