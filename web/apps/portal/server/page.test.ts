// 페이지 HTML 짓기. 순수 함수라 사이트 값을 넣고 글을 본다. 서버가 질의와 쿠키를 보지 않고 같은 HTML 을 내므로 입력은 사이트
// 목록뿐이다(widget-login-state 12). 고지 확인 덮개와 짧은 고지, 다크 모드 스위치는 위젯이 그리므로 이 페이지의 HTML 에 없다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { PortalSite } from "./config.ts";
import { pageHtml } from "./page.ts";

function site(overrides: Partial<PortalSite> = {}): PortalSite {
  return {
    name: "demo",
    issuer: "https://demo.example",
    assurance: "anonymous",
    reportUrl: undefined,
    ...overrides,
  };
}

const DATA_BLOCK = /<script type="application\/json" id="pp-data">([^<]*)<\/script>/u;

function dataOf(html: string): unknown {
  const text = DATA_BLOCK.exec(html)?.[1];
  if (text === undefined) {
    throw new Error("데이터 블록이 없다");
  }
  const value: unknown = JSON.parse(text);
  return value;
}

const TWO_SITES = [site({ name: "calc-demo" }), site({ name: "store" })];

test("뿌리에 한국어와 보통 밀도와 기본 테마를 달고 모드는 달지 않아 기기 설정을 따른다", () => {
  const html = pageHtml(TWO_SITES);

  expect(html).toMatch(
    /^<!doctype html>\n<html lang="ko" data-density="regular" data-theme="nokcheong">/u,
  );
  expect(html).not.toContain("data-mode");
});

test("페이지 제목과 화면 읽기 프로그램만 읽는 h1 이 첫 사이트의 이름이다", () => {
  const html = pageHtml([site({ name: "first-site" }), site({ name: "two" })]);

  expect(html).toContain("<title>first-site</title>");
  expect(html).toMatch(/<h1 class="pp-sr-only" id="pp-heading">first-site<\/h1>/u);
});

test("이름의 꺾쇠와 앰퍼샌드와 따옴표는 HTML 글자로 이스케이프한다", () => {
  const html = pageHtml([site({ name: `<b>"A" & 'B'</b>` })]);

  expect(html).toContain("<title>&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;</title>");
  expect(html).not.toContain("<b>");
});

test("데이터 블록은 사이트마다 이름과 신원 확인 방식과 보고서 주소만 든다", () => {
  const html = pageHtml([
    site({ reportUrl: "https://report.example/calc" }),
    site({ name: "gate", assurance: "login" }),
  ]);

  expect(dataOf(html)).toEqual({
    sites: [
      { name: "demo", assurance: "anonymous", reportUrl: "https://report.example/calc" },
      { name: "gate", assurance: "login", reportUrl: null },
    ],
  });
});

test("데이터 블록은 </script> 가 든 이름을 이스케이프해 블록을 닫지 못하게 한다", () => {
  const evil = 'x</script><script>alert("p")</script>&';
  const html = pageHtml([site({ name: evil })]);

  // 스크립트 열기는 셋(데이터 블록, 페이지 스크립트, 위젯 번들)뿐이다.
  expect(html.match(/<script/gu)).toHaveLength(3);
  expect(html.match(/<\/script>/gu)).toHaveLength(3);
  expect(html).toContain("\\u003c/script");
  expect(dataOf(html)).toMatchObject({ sites: [{ name: evil }] });
});

test("인라인 스크립트와 인라인 스타일이 없다", () => {
  const html = pageHtml([site()]);

  expect(html).not.toContain("<style");
  expect(html).not.toMatch(/\sstyle=/u);
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gu)].map((found) => found[1] ?? "");
  expect(scripts).toHaveLength(3);
  for (const attributes of scripts) {
    expect(attributes).toMatch(/src="|type="application\/json"/u);
  }
  expect(html).not.toMatch(/\son[a-z]+=/u);
});

test("토큰 CSS와 글꼴 CSS와 페이지 CSS를 링크하고 페이지 스크립트가 위젯 번들보다 앞서 돈다", () => {
  const html = pageHtml([site()]);

  expect(html).toContain('<link rel="stylesheet" href="/portal/theme.css">');
  expect(html).toContain('<link rel="stylesheet" href="/portal/fonts.css">');
  expect(html).toContain('<link rel="stylesheet" href="/portal/portal.css">');
  const page = html.indexOf('<script defer src="/portal/portal.js">');
  const widget = html.indexOf('<script defer src="/widget/element.js">');
  expect(page).toBeGreaterThan(-1);
  expect(widget > page).toBe(true);
});

test("스크립트를 끈 브라우저에 보일 한 줄을 noscript 에 둔다", () => {
  const html = pageHtml([site()]);

  expect(html).toContain("<noscript>이 페이지는 스크립트가 있어야 동작합니다.</noscript>");
});

test("위젯 자리는 로그인 안내 상자만 들고 위젯 요소는 페이지 스크립트가 만든다", () => {
  const html = pageHtml([site()]);

  expect(html).toContain('<div class="pp-widget" id="pp-widget">');
  expect(html).not.toContain("<agent-os-widget");
  expect(html).not.toMatch(/id="pp-widget"[^>]*tabindex/u);
});

test("고지 확인 덮개와 뼈대와 짧은 고지와 다크 모드 스위치와 로그인 단추 줄을 그리지 않는다", () => {
  // 이 면들은 위젯이 그린다. 이 페이지는 다른 사이트에 심은 위젯처럼 사이트 이름만 넘긴다.
  const html = pageHtml(TWO_SITES);

  for (const gone of [
    "pp-cover",
    "pp-skeleton",
    "pp-acknowledge",
    "pp-notice",
    "pp-mode",
    "pp-switch-",
    'role="switch"',
    "pp-both",
    "pp-login-button",
    "고지 전문",
    "질문하기 전에 읽어 주세요",
    "확인하고 질문하기",
    "다크 모드",
    "개인정보를 넣지 마세요",
  ]) {
    expect(html, gone).not.toContain(gone);
  }
});

/** 위쪽 띠(`<header id="pp-band">`)의 안쪽. */
function bandOf(html: string): string {
  const band = /<header class="pp-band" id="pp-band">(.*?)<\/header>/su.exec(html);
  if (band?.[1] === undefined) {
    throw new Error("위쪽 띠가 없다");
  }
  return band[1];
}

test("사이트가 여럿이면 위쪽 띠에 라벨 사이트와 셀렉트가 본문 앞에 선다", () => {
  const html = pageHtml(TWO_SITES);

  expect(html.indexOf('id="pp-band"')).toBeLessThan(html.indexOf('<main class="pp-main">'));
  const band = bandOf(html);
  expect(band).toContain('<label class="pp-site-label" for="pp-site">사이트</label>');
  expect(band).toMatch(/<select class="pp-select-control" id="pp-site">/u);
});

test("셀렉트의 항목은 사이트마다 하나이고 값과 글이 모두 이름이며 꺾쇠는 이스케이프한다", () => {
  const html = pageHtml([site({ name: "calc-demo" }), site({ name: "<store>" })]);

  const options = [...bandOf(html).matchAll(/<option value="([^"]*)">([^<]*)<\/option>/gu)].map(
    (found) => [found[1], found[2]],
  );
  expect(options).toEqual([
    ["calc-demo", "calc-demo"],
    ["&lt;store&gt;", "&lt;store&gt;"],
  ]);
});

test("셀렉트의 꺾쇠 아이콘은 꾸밈이라 화면 읽기 프로그램에서 숨긴다", () => {
  const band = bandOf(pageHtml(TWO_SITES));

  expect(band).toMatch(/<svg class="pp-icon pp-select-icon" aria-hidden="true"/u);
});

test("사이트가 하나면 띠도 라벨도 셀렉트도 그리지 않는다", () => {
  const html = pageHtml([site()]);

  expect(html).not.toContain("pp-band");
  expect(html).not.toContain("<select");
  expect(html).not.toContain("pp-site-label");
});

test("사이트를 바꾼 뒤의 정보 글 자리는 비어 있는 role status 이고 글은 템플릿에서 복제해 채운다", () => {
  const html = pageHtml([site()]);

  expect(html).toContain('<div class="pp-switched" id="pp-switched" role="status"></div>');
  const template = /<template id="pp-switched-template">(.*?)<\/template>/su.exec(html);
  expect(template?.[1]).toContain("사이트를 바꿔 새 대화로 시작합니다.");
  expect(template?.[1]).toMatch(/<svg[^>]*aria-hidden="true"/u);
});

test("로그인 사이트의 상자는 위젯 자리 안에서 처음에 숨겨져 있고 정보 알림을 제목과 본문으로 든다", () => {
  const html = pageHtml([site()]);

  const login =
    /<div class="pp-login" id="pp-login" hidden>(.*?)<\/div>\s*<\/div>\s*<\/div>/su.exec(html);
  expect(login?.[1]).toContain('<div class="pp-alert pp-alert-info" role="status">');
  expect(login?.[1]).toContain("이 사이트는 로그인이 필요합니다.");
  expect(login?.[1]).toContain("로그인은 아직 제공하지 않습니다.");
  expect(login?.[1]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  expect(html.indexOf('id="pp-login"')).toBeGreaterThan(html.indexOf('id="pp-widget"'));
});

test("보고서 링크는 처음에 숨겨져 있고 새 탭에 noopener 로 열며 바깥 링크 아이콘은 꾸밈이다", () => {
  const html = pageHtml([site({ reportUrl: "https://report.example/calc" })]);

  const link = /<a class="pp-report" id="pp-report"([^>]*)>(.*?)<\/a>/su.exec(html);
  expect(link?.[1]).toContain('target="_blank"');
  expect(link?.[1]).toContain('rel="noopener"');
  expect(link?.[1]).toContain("hidden");
  expect(link?.[2]).toContain("이 에이전트의 평가 보고서");
  expect(link?.[2]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  // 주소는 사이트마다 달라 데이터 블록에서 스크립트가 채운다.
  expect(html.replace(DATA_BLOCK, "")).not.toContain("report.example");
});

test("읽는 차례는 셀렉트, 위젯 자리, 보고서 링크 순이다", () => {
  const html = pageHtml(TWO_SITES);

  const order = ['id="pp-site"', 'id="pp-widget"', 'id="pp-report"'].map((marker) =>
    html.indexOf(marker),
  );
  expect(order.every((at) => at > -1)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});

test("페이지 스크립트가 id 로 찾는 요소가 모두 마크업에 있다", () => {
  // 요소 하나가 빠지면 스크립트의 부품 찾기가 실패해 아무 표시 없이 멈춘다(티켓 07 의 PR 봇이 짚었다). 스크립트의 원문에서
  // 찾는 id 를 모아 사이트가 여럿인 페이지의 마크업과 맞댄다.
  const script = readFileSync(join(import.meta.dirname, "..", "browser", "portal.ts"), "utf-8");
  const wanted = new Set(
    [...script.matchAll(/(?:[Bb]yId|getElementById)\(\s*"(pp-[a-z-]+)"/gu)].flatMap((found) =>
      found[1] === undefined ? [] : [found[1]],
    ),
  );
  const html = pageHtml(TWO_SITES);

  expect(wanted.size).toBeGreaterThanOrEqual(8);
  const missing = [...wanted].filter((id) => !html.includes(`id="${id}"`));
  expect(missing).toEqual([]);
});

test("질의나 쿠키를 받지 않으므로 같은 입력은 같은 글이다", () => {
  expect(pageHtml([site()])).toBe(pageHtml([site()]));
});
