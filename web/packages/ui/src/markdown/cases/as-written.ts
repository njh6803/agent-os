// 한국어 답에서 쓴 대로 보여야 하는 글(ADR 0053 이력 2026-12-31, answer-markdown 티켓 05). 한국어는 물결표 하나로 범위를
// 적고(`9시~18시`), 주소 바로 뒤에 조사를 붙이고, 이름을 별표 하나로 가린다(`홍*동`).
import { a, BR, el, em, p, strong, sup, table } from "./skeleton";
import { type ShapeCase, tableMd } from "./breaks";

const del = (inner: string): string => el("del", {}, inner);

// ── 물결표. 취소선은 물결표 둘뿐이다 ────────────────────────────────────────────────────────────────────────────
export const TILDES: readonly ShapeCase[] = [
  {
    id: "w01-hours",
    input: "평일 9시~18시, 토요일 9시~13시에 엽니다.",
    want: p("평일 9시~18시, 토요일 9시~13시에 엽니다."),
  },
  {
    id: "w02-months",
    input: "1~3개월은 통상임금의 100%, 4~6개월은 80%를 받습니다.",
    want: p("1~3개월은 통상임금의 100%, 4~6개월은 80%를 받습니다."),
  },
  {
    id: "w03-around-a-word",
    note: "물결표 하나로 두른 글도 글자다",
    input: "이것은 ~취소~ 입니다",
    want: p("이것은 ~취소~ 입니다"),
  },
  {
    id: "w04-double",
    note: "이미 되는 것",
    input: "정가 ~~189,000원~~ 149,000원",
    want: p(`정가 ${del("189,000원")} 149,000원`),
  },
  {
    id: "w05-range-in-and-out-of-double",
    input: "~~9시~18시~~ 10시~17시로 바뀌었고 토요일은 9시~13시입니다",
    want: p(`${del("9시~18시")} 10시~17시로 바뀌었고 토요일은 9시~13시입니다`),
  },
  {
    id: "w06-table",
    input: tableMd(["요일", "시간"], ["평일", "9시~12시, 13시~18시"]),
    want: table(["요일", "시간"], [["평일", "9시~12시, 13시~18시"]]),
  },
];

// ── 대괄호 없이 쓴 주소에서 도메인의 끝 ─────────────────────────────────────────────────────────────────────────
const SITE = "https://www.example.co.kr";
/** 도메인에서 끝난 주소의 링크. 글에는 끝의 `/` 가 없고, 파서가 정규화한 주소에는 있다. */
const site = a(`${SITE}/`, SITE);

export const DOMAIN_ENDS: readonly ShapeCase[] = [
  {
    id: "u01-particle",
    input: `신청은 ${SITE}에서 합니다.`,
    want: p(`신청은 ${site}에서 합니다.`),
  },
  {
    id: "u02-www",
    input: "www.example.co.kr에서 신청합니다.",
    want: p(`${a("http://www.example.co.kr/", "www.example.co.kr")}에서 신청합니다.`),
  },
  {
    id: "u03-parentheses",
    input: `안내(${SITE})에서 신청합니다.`,
    want: p(`안내(${site})에서 신청합니다.`),
  },
  {
    id: "u04-quotes",
    input: `신청은 "${SITE}"에서 합니다.`,
    want: p(`신청은 "${site}"에서 합니다.`),
  },
  {
    id: "u05-strong",
    note: "주소가 삼켰던 닫는 별표를 돌려받아 굵게가 된다",
    input: `신청은 **${SITE}**에서 합니다.`,
    want: p(`신청은 ${strong(site)}에서 합니다.`),
  },
  {
    id: "u06-brackets",
    note: "여는 대괄호 뒤의 주소는 파서가 아니라 라이브러리의 둘째 훑기가 찾아 링크에 위치가 없다",
    input: `안내[${SITE}]에서 신청합니다.`,
    want: p(`안내[${site}]에서 신청합니다.`),
  },
  {
    id: "u07-citation",
    note: "주소가 삼켰던 번호를 돌려받아 위첨자가 된다",
    input: `주소는 ${SITE}[1]입니다`,
    want: p(`주소는 ${site}${sup(1)}입니다`),
  },
  {
    id: "u08-citation-at-end",
    note: "끝의 `]` 는 라이브러리가 주소에서 먼저 뗀다. 뒷글과 합쳐야 번호가 된다",
    input: `주소는 ${SITE}[1]`,
    want: p(`주소는 ${site}${sup(1)}`),
  },
  {
    id: "u09-ip",
    input: "관리 화면은 http://10.0.0.5에서 엽니다.",
    want: p(`관리 화면은 ${a("http://10.0.0.5/", "http://10.0.0.5")}에서 엽니다.`),
  },
  {
    id: "u10-one-label",
    input: "관리 화면은 http://localhost에서 엽니다.",
    want: p(`관리 화면은 ${a("http://localhost/", "http://localhost")}에서 엽니다.`),
  },
  {
    id: "u11-table",
    input: tableMd(["일", "곳"], ["신청", `${SITE}에서`]),
    want: table(["일", "곳"], [["신청", `${site}에서`]]),
  },
  {
    id: "u12-two-addresses",
    note: "끊고 남은 글에 든 둘째 주소는 글자로 둔다",
    input: "https://a.example,https://b.example 입니다",
    want: p(`${a("https://a.example/", "https://a.example")},https://b.example 입니다`),
  },
  {
    id: "u13-korean-label",
    note: "한글이 든 도메인도 마지막 점 뒤가 영문이면 그 끝을 안다",
    input: "https://www.한글.kr에서 봅니다",
    want: p(`${a("https://www.xn--bj0bj06e.kr/", "https://www.한글.kr")}에서 봅니다`),
  },
  {
    id: "u14-mixed-label",
    input: "https://www.lg전자.com에서 봅니다",
    want: p(`${a("https://www.xn--lg-c28j3o.com/", "https://www.lg전자.com")}에서 봅니다`),
  },
  {
    id: "u15-hyphen",
    note: "도메인은 줄표로 끝나지 않는다",
    input: `${SITE}-신청 안내`,
    want: p(`${site}-신청 안내`),
  },
  {
    id: "u16-uppercase",
    input: "HTTPS://WWW.EXAMPLE.CO.KR에서 신청합니다.",
    want: p(`${a(`${SITE}/`, "HTTPS://WWW.EXAMPLE.CO.KR")}에서 신청합니다.`),
  },
  {
    id: "u17-hidden-then-particle",
    note: "도메인과 조사 사이에 보이지 않는 글자가 끼어도 도메인의 끝에서 끊는다",
    input: `${SITE}\u200B에서 봅니다`,
    want: p(`${site}\u200B에서 봅니다`),
  },
  {
    id: "u18-percent-after-domain",
    note: "`20%DC` 의 `%DC` 는 퍼센트로 쓴 글자의 꼴이지만 도메인 뒤의 글이다",
    input: `${SITE}(20%DC 행사)에서 봅니다`,
    want: p(`${site}(20%DC 행사)에서 봅니다`),
  },
  {
    id: "u19-hyphen-inside",
    note: "줄표로 끝나지 않을 뿐, 가운데의 줄표는 도메인의 글자다",
    input: "관리 화면은 http://admin-01에서 엽니다.",
    want: p(`관리 화면은 ${a("http://admin-01/", "http://admin-01")}에서 엽니다.`),
  },
  // 아래는 끊지 않는 것이다. 도메인 뒤에 올 수 있는 글자 넷(`/`, `?`, `#`, `:`)과 한글 도메인은 이미 되던 대로다.
  {
    id: "u20-path",
    note: "경로 안의 한글은 주소다",
    input: "https://ko.wikipedia.org/wiki/한국어 문서",
    want: p(
      `${a("https://ko.wikipedia.org/wiki/%ED%95%9C%EA%B5%AD%EC%96%B4", "https://ko.wikipedia.org/wiki/한국어")} 문서`,
    ),
  },
  {
    id: "u21-path-then-particle",
    note: "경로 바로 뒤의 조사는 경로와 가를 수 없어 주소에 든다",
    input: `신청은 ${SITE}/refund에서 합니다.`,
    want: null,
    pinned: p(`신청은 ${a(`${SITE}/refund%EC%97%90%EC%84%9C`, `${SITE}/refund에서`)} 합니다.`),
  },
  {
    id: "u22-query",
    input: `${SITE}?q=환불 입니다`,
    want: p(`${a(`${SITE}/?q=%ED%99%98%EB%B6%88`, `${SITE}?q=환불`)} 입니다`),
  },
  {
    id: "u23-fragment",
    input: `${SITE}#안내 입니다`,
    want: p(`${a(`${SITE}/#%EC%95%88%EB%82%B4`, `${SITE}#안내`)} 입니다`),
  },
  {
    id: "u24-port",
    input: "http://10.0.0.5:8080/admin 입니다",
    want: p(`${a("http://10.0.0.5:8080/admin", "http://10.0.0.5:8080/admin")} 입니다`),
  },
  {
    id: "u25-port-then-particle",
    note: "쌍점 뒤가 숫자로 끝나지 않아 주소로 풀리지 않는다. 링크가 아니라 글자로 남는다",
    input: "관리 화면은 http://10.0.0.5:8080에서 엽니다.",
    want: null,
    pinned: p("관리 화면은 http://10.0.0.5:8080에서 엽니다."),
  },
  {
    id: "u26-korean-domain",
    input: "https://www.한글.kr 에서 봅니다",
    want: p(`${a("https://www.xn--bj0bj06e.kr/", "https://www.한글.kr")} 에서 봅니다`),
  },
  {
    id: "u27-korean-top-level",
    input: "https://www.example.한국 에서 봅니다",
    want: p(`${a("https://www.example.xn--3e0b707e/", "https://www.example.한국")} 에서 봅니다`),
  },
  {
    id: "u28-korean-top-level-then-particle",
    note: "마지막 점 뒤가 한글이면 도메인과 조사를 가를 수 없어 주소에 든다",
    input: "https://www.example.한국에서 봅니다",
    want: null,
    pinned: p(
      `${a("https://www.example.xn--3e0b868agnd2rt/", "https://www.example.한국에서")} 봅니다`,
    ),
  },
  {
    id: "u29-userinfo-then-particle",
    note: "사용자 정보가 든 주소는 앞쪽을 끊어 링크로 만들지 않는다. 쓴 글자 그대로 남는다",
    input: "https://shop.example.com@phish.example에서 받습니다",
    want: p("https://shop.example.com@phish.example에서 받습니다"),
  },
  {
    id: "u30-label-starts-with-hyphen",
    note: "줄표로 시작하는 칸도 도메인의 칸이다",
    input: "https://www.-a.example/notice 입니다",
    want: p(`${a("https://www.-a.example/notice", "https://www.-a.example/notice")} 입니다`),
  },
  {
    id: "u31-label-with-underscore",
    note: "밑줄이 든 칸과 밑줄로 시작하는 칸도 도메인의 칸이다",
    input: "https://my_shop._a.example.com/notice 입니다",
    want: p(
      `${a("https://my_shop._a.example.com/notice", "https://my_shop._a.example.com/notice")} 입니다`,
    ),
  },
  {
    id: "u32-dot-after-domain",
    note: "도메인 끝에 점 하나를 찍고 경로를 이은 주소도 주소다",
    input: `${SITE}./refund 입니다`,
    want: p(`${a(`${SITE}./refund`, `${SITE}./refund`)} 입니다`),
  },
  {
    id: "u33-userinfo-uppercase",
    input: "HTTPS://shop.example.com@phish.example에서 받습니다",
    want: p("HTTPS://shop.example.com@phish.example에서 받습니다"),
  },
  {
    id: "u34-userinfo-after-backslash",
    note: "역슬래시는 주소로 바뀔 때 퍼센트 꼴이 되어 그 앞까지 사용자 정보로 읽힌다",
    input: "https://shop.example.com\\@phish.example에서 받습니다",
    want: p("https://shop.example.com\\@phish.example에서 받습니다"),
  },
  {
    id: "u35-userinfo-fullwidth-at",
    note: "브라우저가 `@` 로 읽는 다른 꼴(전각, 작은 꼴, 퍼센트로 쓴 것)도 앞쪽을 끊어 링크로 만들지 않는다",
    input: "https://shop.example.com＠phish.example에서 받습니다",
    want: p("https://shop.example.com＠phish.example에서 받습니다"),
  },
  {
    id: "u36-userinfo-small-at",
    input: "https://shop.example.com﹫phish.example에서 받습니다",
    want: p("https://shop.example.com﹫phish.example에서 받습니다"),
  },
  {
    id: "u37-userinfo-percent-at",
    input: "https://shop.example.com%40phish에서 받습니다",
    want: p("https://shop.example.com%40phish에서 받습니다"),
  },
  // 아래는 브라우저가 도메인의 글자로 읽거나 빼고 읽는 것이다. 거기서 끊으면 바르게 가던 주소가 다른 사이트로 간다.
  {
    id: "u40-hidden-before-dot",
    note: "보이지 않는 글자(빈 폭 공백)는 브라우저가 빼고 읽는다",
    input: "https://www.example.co\u200B.kr/pay 입니다",
    want: p(`${a(`${SITE}/pay`, "https://www.example.co\u200B.kr/pay")} 입니다`),
  },
  {
    id: "u41-hidden-after-dot",
    input: "https://www.example.co.\u200Bkr/pay 입니다",
    want: p(`${a(`${SITE}/pay`, "https://www.example.co.\u200Bkr/pay")} 입니다`),
  },
  {
    id: "u42-hidden-in-last-label",
    note: "보이지 않는 붙임표도 같다",
    input: "https://www.example.co.k\u00ADr/pay 입니다",
    want: p(`${a(`${SITE}/pay`, "https://www.example.co.k\u00ADr/pay")} 입니다`),
  },
  {
    id: "u43-hidden-before-path",
    input: `${SITE}\u200B/pay 입니다`,
    want: p(`${a(`${SITE}/pay`, `${SITE}\u200B/pay`)} 입니다`),
  },
  {
    id: "u44-combining-mark",
    note: "앞 글자에 붙는 결합 문자도 도메인의 글자다",
    input: "https://www.cafe\u0301.com/menu 입니다",
    want: p(`${a("https://www.xn--caf-dma.com/menu", "https://www.cafe\u0301.com/menu")} 입니다`),
  },
  {
    id: "u45-fullwidth-letter",
    note: "전각 영문은 브라우저가 보통 글자로 읽는다",
    input: "https://www.example.cｏｍ/pay 입니다",
    want: p(`${a("https://www.example.com/pay", "https://www.example.cｏｍ/pay")} 입니다`),
  },
  {
    id: "u46-percent-label",
    note: "퍼센트로 쓴 한글은 브라우저가 한글로 읽는다. 조사는 도메인의 끝에서 떨어진다",
    input: "https://www.%ED%95%9C%EA%B8%80.kr에서 봅니다",
    want: p(`${a("https://www.xn--bj0bj06e.kr/", "https://www.%ED%95%9C%EA%B8%80.kr")}에서 봅니다`),
  },
  {
    id: "u47-symbol-in-domain",
    note: "그림 문자가 든 도메인은 그 앞에서 끊긴다. 도메인에 붙여 쓴 그림 문자와 가를 수 없다",
    input: "https://i❤.ws 입니다",
    want: null,
    pinned: p(`${a("https://i/", "https://i")}❤.ws 입니다`),
  },
  {
    id: "u48-latin-with-accent",
    note: "발음 부호가 붙은 라틴 문자로 된 최상위 도메인이 실제로 있다",
    input: "https://www.example.vermögensberatung에서 봅니다",
    want: p(
      `${a("https://www.example.xn--vermgensberatung-pwb/", "https://www.example.vermögensberatung")}에서 봅니다`,
    ),
  },
  {
    id: "u49-latin-with-separate-accent",
    note: "발음 부호를 따로 떼어 쓴 꼴도 브라우저가 같은 글자로 읽는다",
    input: "https://www.example.vermo\u0308gensberatung에서 봅니다",
    want: p(
      `${a("https://www.example.xn--vermgensberatung-pwb/", "https://www.example.vermo\u0308gensberatung")}에서 봅니다`,
    ),
  },
  {
    id: "u50-fullwidth-digit",
    input: "http://10.0.0.1２/pay 입니다",
    want: p(`${a("http://10.0.0.12/pay", "http://10.0.0.1２/pay")} 입니다`),
  },
  // 아래는 링크 정책이 막던 글이다. 앞쪽만 끊어 없던 링크를 만들지 않는지 본다. 마지막 하나는 끊는 것이 맞다.
  {
    id: "u51-userinfo-percent-fullwidth-at",
    note: "`＠` 를 퍼센트로 쓴 것도 브라우저가 `@` 로 읽는다",
    input: "https://shop.example.com%EF%BC%A0phish에서 받습니다",
    want: p("https://shop.example.com%EF%BC%A0phish에서 받습니다"),
  },
  {
    id: "u52-userinfo-percent-small-at",
    note: "`﹫` 를 퍼센트로 쓴 것도 같다. 소문자로 써도 같다",
    input: "https://shop.example.com%ef%b9%abphish에서 받습니다",
    want: p("https://shop.example.com%ef%b9%abphish에서 받습니다"),
  },
  {
    id: "u53-escaped-underscore",
    note: "마크다운에서는 밑줄 앞에 역슬래시를 붙이기도 한다. 도메인은 그 뒤로 이어진다",
    input: "https://my\\_shop.example.co.kr에서 봅니다",
    want: p("https://my\\_shop.example.co.kr에서 봅니다"),
  },
  {
    id: "u54-escaped-dot",
    note: "뒤로 이어지는 칸이 한글이어도 같다",
    input: "https://www.example\\.한국에서 봅니다",
    want: p("https://www.example\\.한국에서 봅니다"),
  },
  {
    id: "u55-escaped-hyphen",
    note: "점이 없는 도메인도 같다",
    input: "http://doc\\-search:8080/ 입니다",
    want: p("http://doc\\-search:8080/ 입니다"),
  },
  {
    id: "u56-escaped-twice",
    note: "역슬래시가 겹치거나 이스케이프한 기호가 이어져도 같다",
    input: "https://my\\\\_\\_shop.example.co.kr에서 봅니다",
    want: p("https://my\\\\_\\_shop.example.co.kr에서 봅니다"),
  },
  {
    id: "u57-bracketed-dot",
    note: "가짜 사이트를 알릴 때 눌리지 않게 점을 대괄호로 싸 적는다",
    input: "https://shop.example[.]com/login 은 가짜입니다",
    want: p("https://shop.example[.]com/login 은 가짜입니다"),
  },
  {
    id: "u58-bracketed-dot-word",
    note: "점 대신 `dot` 이라는 낱말을 싸 적은 것도 같다. 대문자로 써도 같다",
    input: "https://www.shop[DOT]example.com 은 가짜입니다",
    want: p("https://www.shop[DOT]example.com 은 가짜입니다"),
  },
  {
    id: "u59-escaped-mark-after-domain",
    note: "역슬래시 뒤가 도메인의 기호가 아니면 도메인은 그 앞에서 끝난다",
    input: `${SITE}\\*부가세 별도`,
    want: p(`${site}\\*부가세 별도`),
  },
];

// ── 대괄호 없이 쓴 주소에서 짝이 맞지 않는 닫는 괄호 ─────────────────────────────────────────────────────────────
const refund = a(`${SITE}/refund`, `${SITE}/refund`);
const WIKI = "https://ko.wikipedia.org/wiki/한국어";
const WIKI_HREF = "https://ko.wikipedia.org/wiki/%ED%95%9C%EA%B5%AD%EC%96%B4";

export const BRACKET_ENDS: readonly ShapeCase[] = [
  {
    id: "v01-particle",
    input: `안내(${SITE}/refund)에서 신청합니다.`,
    want: p(`안내(${refund})에서 신청합니다.`),
  },
  {
    id: "v02-square",
    note: "링크에 위치가 없는 갈래(u06 과 같다)",
    input: `안내[${SITE}/refund]에서 신청합니다.`,
    want: p(`안내[${refund}]에서 신청합니다.`),
  },
  {
    id: "v03-fullwidth",
    input: `안내（${SITE}/refund）에서 신청합니다.`,
    want: p(`안내（${refund}）에서 신청합니다.`),
  },
  {
    id: "v04-corner",
    input: `안내「${SITE}/refund」에서 신청합니다.`,
    want: p(`안내「${refund}」에서 신청합니다.`),
  },
  {
    id: "v05-comma",
    input: `안내(${SITE}/refund),신청합니다.`,
    want: p(`안내(${refund}),신청합니다.`),
  },
  {
    id: "v06-stop-before-bracket",
    note: "닫는 괄호 바로 앞의 문장부호는 주소가 아니다",
    input: `(신청은 ${SITE}/refund.)라고 적혀 있습니다.`,
    want: p(`(신청은 ${refund}.)라고 적혀 있습니다.`),
  },
  {
    id: "v07-port",
    input: `안내(${SITE}:8443)에서 신청합니다.`,
    want: p(`안내(${a(`${SITE}:8443/`, `${SITE}:8443`)})에서 신청합니다.`),
  },
  {
    id: "v08-korean-top-level",
    input: "안내(https://www.example.한국)에서 신청합니다.",
    want: p(
      `안내(${a("https://www.example.xn--3e0b707e/", "https://www.example.한국")})에서 신청합니다.`,
    ),
  },
  {
    id: "v09-paired-inside",
    note: "주소 안에서 짝이 맞는 괄호는 주소의 것이다. 바깥 괄호에서만 끊는다",
    input: `문서(${WIKI}_(언어))에서 봅니다.`,
    want: p(`문서(${a(`${WIKI_HREF}_(%EC%96%B8%EC%96%B4)`, `${WIKI}_(언어)`)})에서 봅니다.`),
  },
  {
    id: "v10-strong",
    note: "주소가 삼켰던 닫는 별표를 돌려받아 굵게가 된다",
    input: `**안내(${SITE}/refund)**에서 신청합니다.`,
    want: p(`${strong(`안내(${refund})`)}에서 신청합니다.`),
  },
  {
    id: "v11-citation",
    note: "주소가 삼켰던 번호를 돌려받아 위첨자가 된다",
    input: `신청할 수 있습니다(${SITE}/refund)[1]`,
    want: p(`신청할 수 있습니다(${refund})${sup(1)}`),
  },
  {
    id: "v12-two-addresses",
    note: "끊고 남은 글에 든 둘째 주소는 글자로 둔다",
    input: `신청(${SITE}/refund)/조회(${SITE}/status)에서 합니다.`,
    want: p(`신청(${refund})/조회(${SITE}/status)에서 합니다.`),
  },
  {
    id: "v13-strong-inside",
    note: "끊어 짧아진 주소의 글에도 원문의 위치가 남아, 주소 안의 닫히지 않던 굵게가 전처럼 굵다",
    input: `자세한 내용(${SITE}/refund에서**꼭**확인)을 보세요.`,
    want: p(
      `자세한 내용(${a(
        `${SITE}/refund%EC%97%90%EC%84%9C**%EA%BC%AD**%ED%99%95%EC%9D%B8`,
        `${SITE}/refund에서${strong("꼭")}확인`,
      )})을 보세요.`,
    ),
  },
  {
    id: "v14-at-in-path",
    note: "경로에 든 `@` 는 사용자 정보가 아니다",
    input: "영상(https://www.example.com/@shop)에서 봅니다.",
    want: p(
      `영상(${a("https://www.example.com/@shop", "https://www.example.com/@shop")})에서 봅니다.`,
    ),
  },
  // 아래는 끊지 않는 것이다.
  {
    id: "v20-paired",
    input: `${WIKI}_(언어) 문서`,
    want: p(`${a(`${WIKI_HREF}_(%EC%96%B8%EC%96%B4)`, `${WIKI}_(언어)`)} 문서`),
  },
  {
    id: "v21-space-after",
    note: "괄호 뒤가 빈칸이면 라이브러리가 이미 바르게 끊는다",
    input: `안내(${SITE}/refund) 에서 신청합니다.`,
    want: p(`안내(${refund}) 에서 신청합니다.`),
  },
  {
    id: "v22-userinfo",
    note: "사용자 정보가 든 주소는 괄호에서도 끊지 않는다. 쓴 글자 그대로 남는다",
    input: "안내(https://shop.example.com@phish.example/refund)에서 받습니다",
    want: p("안내(https://shop.example.com@phish.example/refund)에서 받습니다"),
  },
  {
    id: "v23-link-text",
    note: "대괄호 링크의 글이 주소처럼 생겨도 쓴 글 그대로 둔다",
    input: `[${SITE}/refund)에서](${SITE}/refund)`,
    want: p(a(`${SITE}/refund`, `${SITE}/refund)에서`)),
  },
  // 경로 바로 뒤에 붙은 것 가운데 짝 없는 닫는 괄호가 아닌 것은 주소와 가르지 않는다. 지금의 결과를 고정한다.
  {
    id: "v30-quotes",
    input: `신청은 "${SITE}/refund"에서 합니다.`,
    want: null,
    pinned: p(`신청은 "${a(`${SITE}/refund%22%EC%97%90%EC%84%9C`, `${SITE}/refund"에서`)} 합니다.`),
  },
  {
    id: "v31-strong",
    input: `신청은 **${SITE}/refund**에서 합니다.`,
    want: null,
    pinned: p(
      `신청은 **${a(`${SITE}/refund**%EC%97%90%EC%84%9C`, `${SITE}/refund**에서`)} 합니다.`,
    ),
  },
  {
    id: "v32-citation",
    note: "번호의 대괄호는 짝이 맞는다",
    input: `주소는 ${SITE}/refund[1]입니다`,
    want: null,
    pinned: p(
      `주소는 ${a(`${SITE}/refund%5B1%5D%EC%9E%85%EB%8B%88%EB%8B%A4`, `${SITE}/refund[1]입니다`)}`,
    ),
  },
];

// ── 가린 이름. 글자나 숫자 바로 뒤에 붙은 별표 하나는 글자다 ────────────────────────────────────────────────────
export const MASKED: readonly ShapeCase[] = [
  {
    id: "y01-two-names",
    input: "홍*동 고객님과 김*수 고객님의 주문입니다.",
    want: p("홍*동 고객님과 김*수 고객님의 주문입니다."),
  },
  {
    id: "y02-three-names",
    input: "홍*동, 김*수, 이*영 고객님",
    want: p("홍*동, 김*수, 이*영 고객님"),
  },
  { id: "y03-two-lines", input: "홍*동\n김*수", want: p(`홍*동${BR}김*수`) },
  {
    id: "y04-table",
    input: tableMd(["주문", "고객"], ["1", "홍*동과 김*수"]),
    want: table(["주문", "고객"], [["1", "홍*동과 김*수"]]),
  },
  {
    id: "y05-mail",
    input: "ab*c@example.com 과 de*f@example.com",
    want: p("ab*c@example.com 과 de*f@example.com"),
  },
  {
    id: "y06-inside-strong",
    input: "**홍*동 고객님과 김*수 고객님**의 주문입니다.",
    want: p(`${strong("홍*동 고객님과 김*수 고객님")}의 주문입니다.`),
  },
  {
    id: "y07-inside-unclosed-strong",
    note: "닫히지 않던 굵게는 글자 바로 뒤에서 열려도, 가린 이름이 들어도 되살아난다",
    input: "대상은**홍*동 고객님(본인)**입니다",
    want: p(`대상은${strong("홍*동 고객님(본인)")}입니다`),
  },
  {
    id: "y08-name-and-unclosed-asterisk",
    note: "닫히지 않는 별표를 되살릴 때도 가린 이름의 별표는 여는 별표가 되지 않는다",
    input: "홍*동 고객님(본인)*은 다르다",
    want: p("홍*동 고객님(본인)*은 다르다"),
  },
  {
    id: "y09-emphasis-after-space",
    note: "앞이 빈칸인 기울임은 그대로 기울임이다",
    input: "홍*동 고객님은 *반드시* 확인합니다.",
    want: p(`홍*동 고객님은 ${em("반드시")} 확인합니다.`),
  },
  {
    id: "y10-emphasis-after-punctuation",
    note: "앞이 문장부호인 기울임도 그대로다",
    input: "안내(*필독*)를 읽습니다.",
    want: p(`안내(${em("필독")})를 읽습니다.`),
  },
  {
    id: "y11-tight-emphasis",
    note: "치르는 값: 낱말에 바짝 붙여 쓴 기울임은 별표가 보인다",
    input: "이것은*강조*입니다",
    want: p("이것은*강조*입니다"),
  },
  {
    id: "y12-three-stars",
    note: "별표를 둘 이상 이어 쓴 강조는 글자 바로 뒤에서도 그대로다",
    input: "값은***둘 다***입니다",
    want: p(`값은${em(strong("둘 다"))}입니다`),
  },
  {
    id: "y13-after-cut-address",
    note: "끊은 주소에 바로 붙은 별표도 글자 바로 뒤의 별표다",
    input: `${SITE}*와 홍*동 고객님`,
    want: p(`${site}*와 홍*동 고객님`),
  },
  {
    id: "y14-two-unit-letters",
    note: "자리 둘을 쓰는 글자(드문 한자, 수식 글자)도 글자다",
    input: "𠮷*동 고객님, 𝑥*2 + 𝑦*2",
    want: p("𠮷*동 고객님, 𝑥*2 + 𝑦*2"),
  },
  {
    id: "y15-two-unit-letter-and-unclosed-asterisk",
    note: "닫히지 않는 별표를 되살릴 때도 같다",
    input: "𠮷*동 고객님(본인)*은 다르다",
    want: p("𠮷*동 고객님(본인)*은 다르다"),
  },
  {
    id: "y16-combining-mark",
    note: "결합 문자가 붙은 글자도 글자다",
    input: "cafe\u0301*a 와 cafe\u0301*b",
    want: p("cafe\u0301*a 와 cafe\u0301*b"),
  },
  {
    id: "y17-emoji-with-selector",
    note: "그림 문자는 글자가 아니다. 뒤에 붙은 모양 선택자(결합 문자다)를 글자로 보지 않는다",
    input: "\u2764\uFE0F*좋아요*입니다",
    want: p(`\u2764\uFE0F${em("좋아요")}입니다`),
  },
  {
    id: "y18-after-escape",
    note: "앞에 역슬래시로 쓴 글자가 있어 원문과 그린 글의 자리가 어긋나도 별표의 앞 글자를 바르게 본다",
    input: "1\\. 홍*동 고객님(본인)*은 다르다",
    want: p("1. 홍*동 고객님(본인)*은 다르다"),
  },
  // 받아들이는 한계. 바로 앞이 글자나 숫자가 아닌 별표와, 둘 이상 이어 쓴 별표는 그대로 기울임이나 굵게의 기호다.
  {
    id: "y20-star-first",
    input: "*길동 고객님과 김*수 고객님",
    want: null,
    pinned: p(`${em("길동 고객님과 김")}수 고객님`),
  },
  {
    id: "y21-after-bracket",
    input: "(단가+배송비)*수량*할인율",
    want: null,
    pinned: p(`(단가+배송비)${em("수량")}할인율`),
  },
  {
    id: "y22-two-stars",
    input: "홍**님과 김**님",
    want: null,
    pinned: p(`홍${strong("님과 김")}님`),
  },
  {
    id: "y23-one-of-three-stars",
    input: "가***나*다",
    want: null,
    pinned: p(`가**${em("나")}다`),
  },
];
