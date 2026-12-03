// 위젯 미리보기 페이지의 HTML 을 짓는다(pilot-portal 명세 "페이지", widget-login-state 12). 서버는 질의와 쿠키를 보지 않고 늘 같은
// 글을 내고, 어느 사이트를 그릴지는 페이지 스크립트가 `?site=` 를 읽어 정한다. 그래서 입력은 사이트 목록뿐이고 출력은 결정적이다.
//
// 이 페이지는 다른 사이트에 심은 위젯처럼 행동한다. 고지 확인 덮개, 짧은 고지, 다크 모드 스위치, 로그인 단추 줄은 위젯이
// 그리므로 여기 없다. 위젯 요소도 서버가 내리지 않고 페이지 스크립트가 사이트 이름만 속성으로 달아 만든다. 에이전트, 제목, 소개,
// 테마, 모드, 고지 글은 위젯 설정(위젯 관리 서버)에 있다. 뿌리의 테마는 기본 테마이고 모드는 달지 않아 기기 설정을 따른다.
//
// 인라인 스크립트와 인라인 스타일이 없다(CSP 가 `script-src 'self'` 와 `style-src 'self'` 이다). 사이트마다의 값은 JSON 데이터
// 블록(`type="application/json"`, 실행되지 않는다)에 싣고 페이지 스크립트가 읽는다.
//
// 위쪽 띠의 라벨 "사이트"와 셀렉트는 사이트가 둘 이상일 때만 그린다(설정이 정하는 것이라 HTML 이 요청에 따라 갈리지 않는다).
// 셀렉트가 없는 페이지에는 띠도 없다. 로그인 사이트의 상자, 사이트를 바꾼 뒤의 정보 글, 보고서 링크는 숨긴 채 내고 스크립트가
// 고른 사이트에 맞춰 보인다. 부품은 React 를 싣지 않는 페이지라 디자인 시스템 Alert 의 마크업과 ARIA 를 옮긴 HTML 이다.

import { DEFAULT_THEME } from "@agent-os/ui/themes";
import type { PortalSite } from "./config.ts";
import { FONTS_CSS, PAGE_CSS, PAGE_SCRIPT, THEME_CSS, WIDGET_BUNDLE } from "./paths.ts";

const NOSCRIPT = "이 페이지는 스크립트가 있어야 동작합니다.";
const SITE_LABEL = "사이트";
const SWITCHED = "사이트를 바꿔 새 대화로 시작합니다.";
const LOGIN_TITLE = "이 사이트는 로그인이 필요합니다.";
const LOGIN_BODY = "로그인은 아직 제공하지 않습니다.";
const REPORT = "이 에이전트의 평가 보고서";

// 아이콘은 Lucide 모양의 인라인 SVG 이고 선은 크기와 상관없이 화면 1.5px 이다(명세 "모양"). 글자와 함께 놓이는 꾸밈이라 화면
// 읽기 프로그램에서 숨긴다.
const ICON_SHAPES = {
  info: '<circle cx="12" cy="12" r="10" vector-effect="non-scaling-stroke"/><path d="M12 16v-4" vector-effect="non-scaling-stroke"/><path d="M12 8h.01" vector-effect="non-scaling-stroke"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6" vector-effect="non-scaling-stroke"/>',
  "external-link":
    '<path d="M15 3h6v6" vector-effect="non-scaling-stroke"/><path d="M10 14 21 3" vector-effect="non-scaling-stroke"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" vector-effect="non-scaling-stroke"/>',
} as const;

function icon(name: keyof typeof ICON_SHAPES, size: number, className: string): string {
  return `<svg class="${className}" aria-hidden="true" width="${String(size)}" height="${String(size)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON_SHAPES[name]}</svg>`;
}

/**
 * 위젯 자리. 로그인 사이트의 안내 상자만 숨긴 채 들고, 위젯 요소는 페이지 스크립트가 이 상자 안에 만들어 붙인다. 위젯이 제 면
 * (고지 확인 덮개, 대화)을 그리므로 이 상자는 면을 가르지 않는다.
 */
function widgetPlaceHtml(): string {
  return [
    '<div class="pp-widget" id="pp-widget">',
    '<div class="pp-login" id="pp-login" hidden>',
    '<div class="pp-alert pp-alert-info" role="status">',
    `<span class="pp-alert-icon">${icon("info", 20, "pp-icon")}</span>`,
    '<div class="pp-alert-text">',
    `<p class="pp-alert-title">${LOGIN_TITLE}</p>`,
    `<p class="pp-alert-body">${LOGIN_BODY}</p>`,
    "</div>",
    "</div>",
    "</div>",
    "</div>",
  ].join("\n");
}

/**
 * 위쪽 띠. 사이트가 둘 이상일 때만 있고, 라벨 "사이트"와 셀렉트를 든다. 셀렉트의 항목은 사이트마다 하나이고 값과 글이 이름이다.
 * 어느 항목이 골라져 있는지는 스크립트가 `?site=` 로 정한다. 사이트가 하나면 빈 배열이다.
 */
function bandHtml(sites: readonly PortalSite[]): string[] {
  if (sites.length < 2) {
    return [];
  }
  const options = sites.map(
    (site) => `<option value="${escapeHtml(site.name)}">${escapeHtml(site.name)}</option>`,
  );
  return [
    '<header class="pp-band" id="pp-band">',
    '<div class="pp-site">',
    `<label class="pp-site-label" for="pp-site">${SITE_LABEL}</label>`,
    '<span class="pp-select">',
    `<select class="pp-select-control" id="pp-site">${options.join("")}</select>`,
    icon("chevron-down", 16, "pp-icon pp-select-icon"),
    "</span>",
    "</div>",
    "</header>",
  ];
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

/** 보고서 링크. 주소는 사이트마다 달라 스크립트가 데이터 블록에서 채우고, 없는 사이트는 숨긴 채로 둔다. */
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

/** JSON 을 `<script>` 안에 싣는 글로 바꾼다. `<` 를 글자 코드로 바꿔 `</script>` 가 블록을 닫지 못하게 한다. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</gu, "\\u003c");
}

function dataOf(sites: readonly PortalSite[]): unknown {
  return {
    sites: sites.map((site) => ({
      name: site.name,
      assurance: site.assurance,
      reportUrl: site.reportUrl ?? null,
    })),
  };
}

export function pageHtml(sites: readonly PortalSite[]): string {
  const [first] = sites;
  if (first === undefined) {
    throw new Error("위젯 미리보기 페이지에 사이트가 하나도 없다. 시작 검사가 어긋났다.");
  }
  const name = escapeHtml(first.name);
  return [
    "<!doctype html>",
    `<html lang="ko" data-density="regular" data-theme="${DEFAULT_THEME}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${name}</title>`,
    `<link rel="stylesheet" href="${THEME_CSS}">`,
    `<link rel="stylesheet" href="${FONTS_CSS}">`,
    `<link rel="stylesheet" href="${PAGE_CSS}">`,
    "</head>",
    '<body class="pp-body">',
    ...bandHtml(sites),
    '<main class="pp-main">',
    `<h1 class="pp-sr-only" id="pp-heading">${name}</h1>`,
    '<div class="pp-column">',
    switchedHtml(),
    widgetPlaceHtml(),
    reportHtml(),
    "</div>",
    `<noscript>${NOSCRIPT}</noscript>`,
    "</main>",
    `<script type="application/json" id="pp-data">${jsonForScript(dataOf(sites))}</script>`,
    `<script defer src="${PAGE_SCRIPT}"></script>`,
    `<script defer src="${WIDGET_BUNDLE}"></script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
