// 위젯 테스트 페이지의 HTML 을 짓는다(pilot-portal 명세 "페이지", widget-login-state 12, portal-admin 13, portal-login 02·04).
// 세 가지다.
//
// - `pageHtml`: 질의와 쿠키를 보지 않고 늘 같은 글이다. 사이트의 목록도 사이트의 값도 싣지 않는다. 페이지 스크립트가 "들어온 사람"을
//   물어 그 답으로 들어오는 문이나 사이트 화면을 그린다. 입력은 관리 화면의 주소 하나이고(문의 링크가 새 탭으로 연다), 출력은
//   결정적이다.
// - `windowPageHtml`: 위젯이 새 창으로 여는 주소의 페이지다. 서버가 어느 갈래인지만 정해 싣고, 항목의 이름이나 로그인 서버의 주소,
//   식별자, 사람의 이름은 싣지 않는다. 들어오는 문과 같은 짜임이다.
// - `loginStartPageHtml`: 그 새 창의 로그인 쪽 첫 페이지(들르는 페이지)다. 까닭의 갈래를 모두 숨긴 채 내고 스크립트가 고른다.
//
// `pageHtml` 의 페이지는 다른 사이트에 심은 위젯처럼 행동한다. 고지 확인 덮개, 짧은 고지, 다크 모드 스위치, 로그인 단추 줄은
// 위젯이 그리므로 여기 없다. 위젯 요소도 서버가 내리지 않고 페이지 스크립트가 사이트 이름만 속성으로 달아 만든다. 에이전트, 제목, 소개,
// 테마, 모드, 고지 글은 위젯 설정(위젯 관리 서버)에 있다. 뿌리의 테마는 기본 테마이고 모드는 달지 않아 기기 설정을 따른다. 들어오는
// 문의 띠에도 밝기 스위치가 없고 문은 기기의 설정을 따른다.
//
// 인라인 스크립트와 인라인 스타일이 없다(CSP 가 `script-src 'self'` 와 `style-src 'self'` 이다). 위쪽 띠, 문, 사이트 화면은 모두
// 숨긴 채 내고 페이지 스크립트가 "들어온 사람"의 답에 맞춰 보인다. 부품은 React 를 싣지 않는 페이지라 디자인 시스템 Alert 와 Button 의
// 마크업과 ARIA 를 옮긴 HTML 이다.

import { DEFAULT_THEME } from "@agent-os/ui/themes";
import {
  CLOSE_WINDOW_SCRIPT,
  FONTS_CSS,
  LOGIN_START_SCRIPT,
  PAGE_CSS,
  PAGE_SCRIPT,
  THEME_CSS,
  WIDGET_BUNDLE,
} from "./paths.ts";

const TITLE = "위젯 테스트 페이지";
const NOSCRIPT = "이 페이지는 스크립트가 있어야 동작합니다.";
const SITE_LABEL = "사이트";
const SWITCHED = "사이트를 바꿔 새 대화로 시작합니다.";
const EMPTY_TITLE = "열 수 있는 사이트가 없다.";
const EMPTY_BODY = "위젯 관리 화면에서 사이트를 위젯 테스트 페이지에 담는다.";
const UNAVAILABLE_TITLE = "위젯 관리 서버에 닿지 못했다";
const UNAVAILABLE_BODY = "위젯 관리 서버가 답하지 않아 사이트 목록을 받아 오지 못했다.";
const REPORT = "이 에이전트의 평가 보고서";
const DOOR_LEAD = "위젯을 시험하거나 질문하려면 로그인한다.";
const DOOR_OPERATOR = "운영자 계정";
const DOOR_OPERATOR_BODY =
  "Agent OS 관리 화면에 로그인한 운영자 계정으로 들어와 모든 사이트를 시험한다.";
const DOOR_LOGIN = "관리 화면에서 로그인";
const DOOR_NEW_TAB = "(새 탭에서 열림)";
const DOOR_RECHECK = "다시 확인";
const DOOR_RECHECK_HELP = "관리 화면에서 로그인한 뒤 이 탭으로 돌아오면 다시 확인한다.";
const EXPIRED_TITLE = "로그인이 끝났다";
const EXPIRED_BODY = "다시 로그인하면 이어서 쓸 수 있다.";
const UNVERIFIED_TITLE = "운영자 로그인을 확인하지 못했다";
const UNVERIFIED_BODY =
  "위젯 테스트 페이지는 운영자 로그인을 Agent OS 서버에 물어 확인하는데 그 서버가 답하지 않는다.";

// 아이콘은 Lucide 모양의 인라인 SVG 이고 선은 크기와 상관없이 화면 1.5px 이다(명세 "모양"). 글자와 함께 놓이는 꾸밈이라 화면
// 읽기 프로그램에서 숨긴다.
const ICON_SHAPES = {
  info: '<circle cx="12" cy="12" r="10" vector-effect="non-scaling-stroke"/><path d="M12 16v-4" vector-effect="non-scaling-stroke"/><path d="M12 8h.01" vector-effect="non-scaling-stroke"/>',
  "triangle-alert":
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" vector-effect="non-scaling-stroke"/><path d="M12 9v4" vector-effect="non-scaling-stroke"/><path d="M12 17h.01" vector-effect="non-scaling-stroke"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6" vector-effect="non-scaling-stroke"/>',
  "external-link":
    '<path d="M15 3h6v6" vector-effect="non-scaling-stroke"/><path d="M10 14 21 3" vector-effect="non-scaling-stroke"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" vector-effect="non-scaling-stroke"/>',
} as const;

function icon(name: keyof typeof ICON_SHAPES, size: number, className: string): string {
  return `<svg class="${className}" aria-hidden="true" width="${String(size)}" height="${String(size)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON_SHAPES[name]}</svg>`;
}

/** 알림. 제목과 본문을 든 상자이고, 바깥 속성(`id`, `hidden`)은 부르는 쪽이 준다. */
function alertHtml(
  tone: "info" | "warning",
  title: string,
  body: string,
  attributes: string,
): string[] {
  return [
    `<div class="pp-alert pp-alert-${tone}" role="status"${attributes}>`,
    `<span class="pp-alert-icon">${icon(tone === "info" ? "info" : "triangle-alert", 20, "pp-icon")}</span>`,
    '<div class="pp-alert-text">',
    `<p class="pp-alert-title">${title}</p>`,
    `<p class="pp-alert-body">${body}</p>`,
    "</div>",
    "</div>",
  ];
}

/**
 * 위젯 자리. 열 사이트가 없다는 상자와 위젯 관리 서버가 답하지 않을 때의 경고 상자(다시 확인 단추를 든다)만 숨긴 채 들고, 위젯 요소는 페이지 스크립트가 이 상자 안에 만들어 붙인다. 위젯이 제 면(고지 확인 덮개, 대화)을 그리므로 이 상자는 면을 가르지 않는다.
 */
function widgetPlaceHtml(): string {
  return [
    '<div class="pp-widget" id="pp-widget">',
    '<div class="pp-login" id="pp-empty" hidden>',
    ...alertHtml("info", EMPTY_TITLE, EMPTY_BODY, ""),
    "</div>",
    '<div class="pp-login" id="pp-unavailable" hidden>',
    ...alertHtml("warning", UNAVAILABLE_TITLE, UNAVAILABLE_BODY, ""),
    `<div class="pp-door-actions"><button class="pp-button" id="pp-unavailable-recheck" type="button">${DOOR_RECHECK}</button></div>`,
    "</div>",
    "</div>",
  ].join("\n");
}

/**
 * 위쪽 띠. 들어온 뒤에만 보인다. 왼쪽에 라벨 "사이트"와 셀렉트(사이트가 둘 이상일 때만 스크립트가 보이고 항목을 채운다), 오른쪽 끝에
 * 흐린 "운영자 <계정 이름>"이 선다. 어느 항목이 골라져 있는지는 스크립트가 `?site=` 로 정한다.
 */
function bandHtml(): string {
  return [
    '<header class="pp-band" id="pp-band" hidden>',
    '<div class="pp-site" id="pp-site-group" hidden>',
    `<label class="pp-site-label" for="pp-site">${SITE_LABEL}</label>`,
    '<span class="pp-select">',
    '<select class="pp-select-control" id="pp-site"></select>',
    icon("chevron-down", 16, "pp-icon pp-select-icon"),
    "</span>",
    "</div>",
    '<p class="pp-operator" id="pp-operator">운영자 <span id="pp-operator-name"></span></p>',
    "</header>",
  ].join("\n");
}

/** 바깥 링크가 새 탭으로 열린다는 것을 화면 읽기 프로그램에만 알리는 글. */
const NEW_TAB_NOTE = `<span class="pp-sr-only">${DOOR_NEW_TAB}</span>`;

/**
 * 들어오는 문. 세 상태(들어오기 전, 로그인 시간이 끝남, 확인하지 못함)의 마크업을 모두 들고 스크립트가 보일 것을 고른다. 문은 운영자
 * 문 하나다(portal-login 명세 "들어오는 문은 운영자 문 하나다").
 */
function doorHtml(adminUrl: string): string {
  return [
    '<section class="pp-door" id="pp-door" hidden>',
    '<div class="pp-door-head">',
    `<h1 class="pp-door-title">${TITLE}</h1>`,
    `<p class="pp-door-lead">${DOOR_LEAD}</p>`,
    "</div>",
    ...alertHtml("info", EXPIRED_TITLE, EXPIRED_BODY, ' id="pp-door-expired" hidden'),
    '<section class="pp-door-part" aria-labelledby="pp-door-operator" id="pp-door-signin">',
    '<div class="pp-door-part-head">',
    `<h2 class="pp-door-part-title" id="pp-door-operator">${DOOR_OPERATOR}</h2>`,
    `<p class="pp-door-part-body">${DOOR_OPERATOR_BODY}</p>`,
    "</div>",
    '<div class="pp-door-actions">',
    `<a class="pp-button" id="pp-door-login" href="${escapeHtml(adminUrl)}" target="_blank" rel="noopener">${DOOR_LOGIN}${icon("external-link", 16, "pp-icon")}${NEW_TAB_NOTE}</a>`,
    `<button class="pp-button" id="pp-door-recheck" type="button">${DOOR_RECHECK}</button>`,
    "</div>",
    `<p class="pp-door-help">${DOOR_RECHECK_HELP}</p>`,
    "</section>",
    '<section class="pp-door-part" aria-labelledby="pp-door-operator-unverified" id="pp-door-unverified" hidden>',
    `<h2 class="pp-door-part-title" id="pp-door-operator-unverified">${DOOR_OPERATOR}</h2>`,
    ...alertHtml("warning", UNVERIFIED_TITLE, UNVERIFIED_BODY, ""),
    `<div class="pp-door-actions"><button class="pp-button" id="pp-door-recheck-unverified" type="button">${DOOR_RECHECK}</button></div>`,
    "</section>",
    "</section>",
  ].join("\n");
}

/**
 * 사이트를 바꾼 뒤의 정보 글. 자리는 늘 있는 빈 `role="status"` 이고, 글은 템플릿을 복제해 자리에 넣을 때 읽히며 자리를
 * 비울 때 거둬진다. 있던 자리의 글을 보였다 숨기는 것보다 화면 읽기 프로그램이 새 글로 알아듣는다.
 */
function switchedHtml(): string {
  return [
    '<div class="pp-switched" id="pp-switched" role="status"></div>',
    '<template id="pp-switched-template">',
    '<div class="pp-switched-line">',
    icon("info", 14, "pp-icon pp-switched-icon"),
    `<p>${SWITCHED}</p>`,
    "</div>",
    "</template>",
  ].join("\n");
}

/** 보고서 링크. 주소는 사이트마다 달라 스크립트가 "들어온 사람"의 답에서 채우고, 없는 사이트는 숨긴 채로 둔다. */
function reportHtml(): string {
  return `<a class="pp-report" id="pp-report" target="_blank" rel="noopener" hidden>${REPORT}${icon("external-link", 14, "pp-icon")}</a>`;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/gu, (char) => HTML_ESCAPES[char] ?? char);
}

/** 두 종류의 페이지가 같이 쓰는 문서의 틀. 스타일 파일 셋은 같은 출처의 것이고 `body` 의 줄은 부르는 쪽이 준다. */
function documentHtml(body: readonly string[]): string {
  return [
    "<!doctype html>",
    `<html lang="ko" data-density="regular" data-theme="${DEFAULT_THEME}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${TITLE}</title>`,
    `<link rel="stylesheet" href="${THEME_CSS}">`,
    `<link rel="stylesheet" href="${FONTS_CSS}">`,
    `<link rel="stylesheet" href="${PAGE_CSS}">`,
    "</head>",
    '<body class="pp-body">',
    ...body,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

/** 새 창의 페이지의 갈래(portal-login 명세 "로그아웃", "문구"). */
export type WindowPage =
  /** 로그아웃했다. */
  | "logged-out"
  /** 서명이 맞는 로그인 상태 쿠키가 실리지 않았다. */
  | "no-login"
  /** 다른 사이트의 페이지가 연 이동이다. */
  | "cross-site"
  /** 항목을 받아 오지 못해 로그인 서버에서는 로그아웃하지 못했다. */
  | "settings-unavailable"
  /** 로그인한 뒤에 항목이 지워졌거나 바뀌었다. */
  | "settings-changed"
  /** 함께 로그아웃하는 항목인데 로그인 서버의 로그아웃 주소를 알아내지 못했다. */
  | "logout-address-unknown"
  /** 함께 로그아웃하는 항목인데 로그인 서버가 로그아웃 주소를 알리지 않는다. */
  | "logout-address-not-announced"
  /** 로그인했다. 아래부터는 "돌아온 요청"의 갈래다. */
  | "signed-in"
  /** ID 토큰에서 쓸 식별자를 얻지 못했다. 까닭의 문장은 위젯이 보인다. */
  | "login-denied"
  /** 이 브라우저가 시작한 로그인인지 확인하지 못했다. */
  | "login-incomplete"
  /** 로그인 서버가 오류를 돌려보냈다. 그 설명은 보이지 않는다. */
  | "login-refused"
  | "login-settings-unavailable"
  | "login-settings-changed"
  | "login-secret-unreadable"
  | "login-unreachable"
  /** 로그인 서버의 답이 맞지 않거나 ID 토큰의 검사에 실패했다. */
  | "login-unverified";

interface WindowPageText {
  readonly tone: "info" | "warning";
  readonly title: string;
  readonly body: string;
  /** `"close"` 면 뜨자마자 창을 닫으려 한다. 사람이 까닭을 읽어야 하는 갈래는 `"stay"` 다. */
  readonly after: "close" | "stay";
}

const BACK = "이 창을 닫고 위젯 테스트 페이지로 돌아간다.";
const ONLY_HERE = "위젯 테스트 페이지에서만 로그아웃했다";

const WINDOW_PAGES: Readonly<Record<WindowPage, WindowPageText>> = {
  "logged-out": { tone: "info", title: "로그아웃했다", body: BACK, after: "close" },
  "no-login": { tone: "info", title: "로그아웃할 로그인을 찾지 못했다", body: BACK, after: "stay" },
  "cross-site": {
    tone: "warning",
    title: TITLE,
    body: "이 주소는 위젯 테스트 페이지의 위젯에서 연다.",
    after: "stay",
  },
  "settings-unavailable": {
    tone: "warning",
    title: ONLY_HERE,
    body: `로그인 서버의 값을 받아 오지 못했다. ${BACK}`,
    after: "stay",
  },
  "settings-changed": {
    tone: "warning",
    title: ONLY_HERE,
    body: `로그인한 뒤에 로그인 서버의 설정이 바뀌었다. ${BACK}`,
    after: "stay",
  },
  "logout-address-unknown": {
    tone: "warning",
    title: ONLY_HERE,
    body: `로그인 서버에서 로그아웃 주소를 받지 못했다. ${BACK}`,
    after: "stay",
  },
  "logout-address-not-announced": {
    tone: "warning",
    title: ONLY_HERE,
    body: `이 로그인 서버가 로그아웃 주소를 알리지 않는다. ${BACK}`,
    after: "stay",
  },
  "signed-in": { tone: "info", title: "로그인했다", body: BACK, after: "close" },
  "login-denied": {
    tone: "warning",
    title: "로그인하지 못했다",
    body: `까닭은 위젯에 보인다. ${BACK}`,
    after: "close",
  },
  "login-incomplete": {
    tone: "warning",
    title: "로그인을 끝내지 못했다",
    body: "이 창을 닫고 위젯의 로그인 단추를 다시 누른다.",
    after: "stay",
  },
  "login-refused": {
    tone: "warning",
    title: "로그인 서버가 로그인을 받아들이지 않았다",
    body: "이 창을 닫고 다시 로그인하거나, 이 계정으로 로그인할 수 있는지 로그인 서버의 관리자에게 묻는다.",
    after: "stay",
  },
  "login-settings-unavailable": {
    tone: "warning",
    title: "로그인 서버의 값을 받아 오지 못했다",
    body: "위젯 관리 서버가 답하지 않는다. 이 창을 닫고 잠시 뒤 다시 로그인한다.",
    after: "stay",
  },
  "login-settings-changed": {
    tone: "warning",
    title: "로그인하는 동안 로그인 서버의 설정이 바뀌었다",
    body: "이 창을 닫고 위젯의 로그인 단추를 다시 누른다.",
    after: "stay",
  },
  "login-secret-unreadable": {
    tone: "warning",
    title: "이 로그인 서버의 비밀 값을 다시 넣어야 한다",
    body: '위젯 관리 화면의 "로그인 서버"에서 비밀 값을 넣고 저장한 뒤 다시 로그인한다.',
    after: "stay",
  },
  "login-unreachable": {
    tone: "warning",
    title: "로그인 서버가 응답하지 않는다",
    body: "이 창을 닫고 잠시 뒤 다시 로그인한다.",
    after: "stay",
  },
  "login-unverified": {
    tone: "warning",
    title: "로그인 서버의 답을 확인하지 못했다",
    body: '위젯 관리 화면의 "로그인 서버"에서 주소와 클라이언트 식별자와 비밀 값을 확인한다.',
    after: "stay",
  },
};

export function windowPageHtml(page: WindowPage): string {
  const { tone, title, body, after } = WINDOW_PAGES[page];
  return documentHtml([
    '<main class="pp-main">',
    '<section class="pp-door">',
    `<h1 class="pp-sr-only">${TITLE}</h1>`,
    ...alertHtml(tone, title, body, ""),
    "</section>",
    "</main>",
    ...(after === "close" ? [`<script defer src="${CLOSE_WINDOW_SCRIPT}"></script>`] : []),
  ]);
}

/**
 * 들르는 페이지가 까닭을 보이는 갈래(portal-login 명세 "로그인 흐름"의 "시작의 답"). `failed` 밖의 것은 "시작"이 답에 싣는
 * `status` 의 이름이고, `failed` 는 답을 알아보지 못했을 때 스크립트가 고른다. 스크립트(`browser/login-start.ts`)는 서버 모듈을
 * import 하지 못하므로 `data-start` 속성의 값으로 갈래를 찾는다.
 */
export type StartFailure =
  | "signed-out"
  | "unverified"
  | "settings-unavailable"
  | "login-server-not-found"
  | "client-secret-unreadable"
  | "login-server-unreachable"
  | "login-server-mismatch"
  | "failed";

interface StartText {
  readonly title: string;
  readonly body: string;
  /** 그 사이에 풀릴 수 있는 갈래만 `retry` 다. 그 갈래에 "다시 시도" 단추를 둔다. */
  readonly after: "retry" | "stay";
}

const START_GOING = "로그인 서버로 가는 중이다.";

const START_FAILURES: Readonly<Record<StartFailure, StartText>> = {
  "signed-out": {
    title: "운영자로 들어와야 한다",
    body: "이 창을 닫고 위젯 테스트 페이지에서 운영자 계정으로 들어온 뒤 다시 누른다.",
    after: "stay",
  },
  unverified: {
    title: UNVERIFIED_TITLE,
    body: "Agent OS 서버가 답하지 않는다.",
    after: "retry",
  },
  "settings-unavailable": {
    title: "로그인 서버의 값을 받아 오지 못했다",
    body: "위젯 관리 서버가 답하지 않는다.",
    after: "retry",
  },
  "login-server-not-found": {
    title: "이 주소의 로그인 서버가 없다",
    body: "이름이 바뀌었거나 지워졌다. 위젯 관리 화면에서 이 사이트의 로그인 주소를 확인한다.",
    after: "stay",
  },
  "client-secret-unreadable": {
    title: "이 로그인 서버의 비밀 값을 다시 넣어야 한다",
    body: '위젯 관리 화면의 "로그인 서버"에서 비밀 값을 넣고 저장한 뒤 다시 로그인한다.',
    after: "stay",
  },
  "login-server-unreachable": {
    title: "로그인 서버가 응답하지 않는다",
    body: "잠시 뒤 다시 시도한다.",
    after: "retry",
  },
  "login-server-mismatch": {
    title: "로그인 서버의 답이 등록한 값과 맞지 않는다",
    body: '위젯 관리 화면의 "로그인 서버"에서 로그인 서버 주소를 끝의 "/"까지 확인한다.',
    after: "stay",
  },
  failed: {
    title: "로그인을 시작하지 못했다",
    body: "이 창을 닫고 위젯의 로그인 단추를 다시 누른다.",
    after: "stay",
  },
};

const START_RETRY =
  '<div class="pp-door-actions"><button class="pp-button" type="button" data-start-retry>다시 시도</button></div>';

/**
 * 들르는 페이지. 위젯이 연 새 창의 첫 응답이라 어느 갈래가 될지 모른다. "가는 중"을 보이고 까닭은 모두 숨긴 채 들며,
 * 스크립트가 "시작"의 답에 맞춰 보인다. 항목의 이름과 로그인 서버의 주소는 싣지 않는다.
 */
export function loginStartPageHtml(): string {
  const failures = Object.entries(START_FAILURES).flatMap(([status, { title, body, after }]) => [
    `<div data-start="${status}" hidden>`,
    ...alertHtml("warning", title, body, ""),
    ...(after === "retry" ? [START_RETRY] : []),
    "</div>",
  ]);
  return documentHtml([
    '<main class="pp-main">',
    '<section class="pp-door">',
    `<h1 class="pp-sr-only">${TITLE}</h1>`,
    '<div data-start="going">',
    `<p class="pp-door-lead" role="status">${START_GOING}</p>`,
    "</div>",
    ...failures,
    "</section>",
    "</main>",
    `<script defer src="${LOGIN_START_SCRIPT}"></script>`,
  ]);
}

export function pageHtml(adminUrl: string): string {
  return documentHtml([
    bandHtml(),
    '<main class="pp-main">',
    doorHtml(adminUrl),
    '<div class="pp-column" id="pp-tester" hidden>',
    `<h1 class="pp-sr-only" id="pp-heading">${TITLE}</h1>`,
    switchedHtml(),
    widgetPlaceHtml(),
    reportHtml(),
    "</div>",
    `<noscript>${NOSCRIPT}</noscript>`,
    "</main>",
    `<script defer src="${PAGE_SCRIPT}"></script>`,
    `<script defer src="${WIDGET_BUNDLE}"></script>`,
  ]);
}
