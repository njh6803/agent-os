// 로그인 서버 화면들과 사이트 하나의 화면의 주소. 주소에 넣는 이름의 글자는 주소의 한 조각으로 부호화한다.

/** 로그인 서버의 목록 화면. */
export const LOGIN_SERVERS_PATH = "/login-servers";
/** 로그인 서버의 등록 화면. `new` 가 항목의 이름이 될 수 있어 목록 주소 아래에 두지 않는다. */
export const NEW_LOGIN_SERVER_PATH = "/new-login-server";

/** 사이트 하나의 화면. */
export function sitePath(name: string): string {
  return `/sites/${encodeURIComponent(name)}`;
}

/** 로그인 서버 항목 하나의 화면. */
export function loginServerPath(name: string): string {
  return `${LOGIN_SERVERS_PATH}/${encodeURIComponent(name)}`;
}
