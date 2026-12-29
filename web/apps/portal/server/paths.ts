// 위젯 테스트 페이지가 내는 경로의 모양을 한 곳에 모은다(pilot-portal 명세 "경로와 끝점"). 처리기가 길을 가르는 데, 쿠키가 경로를
// 사이트마다 가르는 데, 페이지 HTML 이 정적 파일을 가리키는 데 같은 글자를 쓴다. 페이지 스크립트(`browser/portal.ts`)는
// 번들 없이 브라우저가 읽는 고전 스크립트라 이 모듈을 import 하지 못하고 사이트 끝점과 들어온 사람, 갱신 끝점의 모양을 제 안에
// 적는다. 둘이 어긋나면 위젯 테스트 페이지 e2e(`e2e/acknowledge.e2e.ts`, `e2e/door.e2e.ts`)가 빨개진다(끝점을 실제로 부르는
// 사례다. 토큰 끝점이 어긋나면 질문에 답이 서지 않는다). 그 경로를 바꿀 때는 `browser/portal.ts` 도 같이 고친다.

export const ROOT = "/";
export const PAGE = "/portal/";
export const HEALTH = "/portal/health";
export const SITES_PREFIX = "/portal/sites/";
/** 들어온 사람. 들어왔으면 계정 이름과 열린 사이트의 목록을 답한다. */
export const ME = "/portal/me";
/** 갱신. 받은 로그인 쿠키를 Agent OS 의 갱신에 전하고 그 `Set-Cookie` 를 줄마다 되돌린다. */
export const REFRESH = "/portal/refresh";
export const FONTS_PREFIX = "/portal/fonts/";
/**
 * 위젯 관리 서버가 사이트가 열리는지 묻는 안쪽 길. `/portal/` 밖에 둔다. 프록시가 위젯 테스트 페이지의 서버로 넘기는 것은 `/` 와
 * `/portal/` 아래뿐이라 밖에서 닿지 않는다. 브라우저의 페이지 스크립트가 부르는 길이 아니어서 `browser/portal.ts` 에는 없다.
 */
export const SITE_OPENNESS = "/internal/site-openness";
/** 로그인 서버의 비밀 값을 암호화하는 안쪽 길. 푼 값을 돌려주는 길은 없다. */
export const LOGIN_SERVER_SECRET = "/internal/login-server-secret";
/** 로그인 서버 항목의 비밀 값이 풀리는지와 등록할 주소의 틀을 묻는 안쪽 길. */
export const LOGIN_SERVER_STATES = "/internal/login-server-states";

/**
 * 로그인 서버 항목마다의 등록할 주소 넷의 경로(portal-login-admin 명세 "등록할 주소"). `{name}` 은 항목의 이름이 들 자리다. 처리기는
 * 같은 틀에서 길을 가른다(`loginServerNameIn`). 화면이 채우는 주소와 끝점을 따로 적지 않기 위해서다. 로그인 서버가 사람을
 * 돌려보내는 `loginCallback` 에는 아직 끝점이 없다.
 */
export const LOGIN_SERVER_ADDRESS_PATHS = {
  login: "/portal/login/{name}",
  logout: "/portal/logout/{name}",
  loginCallback: "/portal/login/{name}/callback",
  logoutDone: "/portal/logout/{name}/done",
} as const;

/**
 * 로그인의 "시작". 들르는 페이지(`login`)의 스크립트만 부른다. 그 스크립트는 제 경로 뒤에 `/start` 를 붙이므로 `login` 을
 * 바꾸면 여기도 같이 바꾼다. 등록할 주소가 아니라 위 표에 두지 않는다.
 */
export const LOGIN_START_PATH = "/portal/login/{name}/start";

/** 항목 이름의 꼴. 위젯 쪽 데이터베이스의 `login_servers_name_check` 와 같다. */
const LOGIN_SERVER_NAME = /^[a-z][a-z0-9-]{1,62}$/u;

/**
 * 그 틀의 `{name}` 자리에 든 항목의 이름. 경로가 틀에 맞지 않거나 그 자리의 글이 이름의 꼴이 아니면 undefined 다. 이름은 쿠키의
 * 이름과 경로에 그대로 들어가므로, 꼴을 먼저 보지 않으면 주소에 적힌 아무 글이나 `Set-Cookie` 머리에 실린다.
 */
export function loginServerNameIn(template: string, path: string): string | undefined {
  const [prefix = "", suffix = ""] = template.split("{name}");
  if (!path.startsWith(prefix) || !path.endsWith(suffix)) {
    return undefined;
  }
  const name = path.slice(prefix.length, path.length - suffix.length);
  return LOGIN_SERVER_NAME.test(name) ? name : undefined;
}

/** 메모리의 글로 내는 정적 파일. 페이지가 링크로 든다. */
export const PAGE_SCRIPT = "/portal/portal.js";
export const PAGE_CSS = "/portal/portal.css";
export const THEME_CSS = "/portal/theme.css";
export const FONTS_CSS = "/portal/fonts.css";
/** 새 창의 페이지 가운데 뜨자마자 창을 닫으려는 것이 싣는 스크립트. */
export const CLOSE_WINDOW_SCRIPT = "/portal/close-window.js";
/** 들르는 페이지가 싣는 스크립트. "시작"을 부르고 답대로 로그인 서버로 가거나 까닭을 보인다. */
export const LOGIN_START_SCRIPT = "/portal/login-start.js";

/** 위젯 번들. 운영의 프록시가 같은 출처에서 낸다(위젯 앱의 `/widget/` 아래). */
export const WIDGET_BUNDLE = "/widget/element.js";

/** `/portal/sites/<이름>/<끝점>`. 이름은 첫 묶음, 끝점은 둘째 묶음이다. */
export const SITE_ENDPOINT = /^\/portal\/sites\/([^/]+)\/(acknowledgement|token)$/u;

/** 그 사이트의 쿠키가 걸리는 경로. 사이트마다 달라 같은 쿠키 이름으로도 사이트마다 다른 쿠키가 선다. */
export function siteCookiePath(siteName: string): string {
  return `${SITES_PREFIX}${siteName}`;
}

/** 글꼴 파일의 주소. `fontsCss` 의 `url()` 과 처리기의 길이 같은 모양을 쓴다. */
export function fontPath(file: string): string {
  return `${FONTS_PREFIX}${file}`;
}
