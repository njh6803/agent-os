// 페이지 HTML 짓기. 순수 함수라 관리 화면의 주소를 넣고 글을 본다. 서버가 질의와 쿠키를 보지 않고 같은 HTML 을 내며, 사이트의 목록도
// 사이트의 값도 싣지 않는다(portal-admin 13). 고지 확인 덮개와 짧은 고지, 다크 모드 스위치는 위젯이 그리므로 이 페이지의 HTML 에 없다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { pageHtml } from "./page.ts";

const ADMIN = "https://portal.example.com:8443";
const html = pageHtml(ADMIN);

test("뿌리에 한국어와 보통 밀도와 기본 테마를 달고 모드는 달지 않아 기기 설정을 따른다", () => {
  expect(html).toMatch(
    /^<!doctype html>\n<html lang="ko" data-density="regular" data-theme="nokcheong">/u,
  );
  expect(html).not.toContain("data-mode");
});

test("사이트의 이름도 값도 데이터 블록도 싣지 않는다", () => {
  expect(html).not.toContain("pp-data");
  expect(html).not.toContain("application/json");
  expect(html).not.toContain("<option");
  expect(html).not.toContain("assurance");
  expect(html).not.toContain("reportUrl");
});

test("질의와 쿠키를 받지 않으므로 같은 입력은 같은 글이고 다른 주소는 다른 글이다", () => {
  expect(pageHtml(ADMIN)).toBe(html);
  expect(pageHtml("https://other.example:9443")).not.toBe(html);
});

test("스크립트 열기는 둘(페이지 스크립트, 위젯 번들)뿐이고 인라인 스크립트와 스타일이 없다", () => {
  expect(html).not.toContain("<style");
  expect(html).not.toMatch(/\sstyle=/u);
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gu)].map((found) => found[1] ?? "");
  expect(scripts).toHaveLength(2);
  for (const attributes of scripts) {
    expect(attributes).toMatch(/src="/u);
  }
  expect(html).not.toMatch(/\son[a-z]+=/u);
});

test("토큰 CSS와 글꼴 CSS와 페이지 CSS를 링크하고 페이지 스크립트가 위젯 번들보다 앞서 돈다", () => {
  expect(html).toContain('<link rel="stylesheet" href="/portal/theme.css">');
  expect(html).toContain('<link rel="stylesheet" href="/portal/fonts.css">');
  expect(html).toContain('<link rel="stylesheet" href="/portal/portal.css">');
  const page = html.indexOf('<script defer src="/portal/portal.js">');
  const widget = html.indexOf('<script defer src="/widget/element.js">');
  expect(page).toBeGreaterThan(-1);
  expect(widget > page).toBe(true);
});

test("스크립트를 끈 브라우저에 보일 한 줄을 noscript 에 둔다", () => {
  expect(html).toContain("<noscript>이 페이지는 스크립트가 있어야 동작합니다.</noscript>");
});

test("문과 위쪽 띠와 사이트 화면은 모두 숨긴 채 낸다. 어느 것을 보일지는 스크립트가 정한다", () => {
  for (const id of ["pp-band", "pp-door", "pp-tester"]) {
    expect(html, id).toMatch(new RegExp(`id="${id}"[^>]*\\shidden`, "u"));
  }
});

/** 문(`<section id="pp-door">`)의 안쪽. */
function doorOf(source: string): string {
  const door =
    /<section class="pp-door" id="pp-door" hidden>(.*?)<\/section>\s*<div class="pp-column"/su.exec(
      source,
    );
  if (door?.[1] === undefined) {
    throw new Error("문이 없다");
  }
  return door[1];
}

test("문은 제목과 안내와 운영자 계정 구역을 든다", () => {
  const door = doorOf(html);

  expect(door).toMatch(/<h1 class="pp-door-title">위젯 테스트 페이지<\/h1>/u);
  expect(door).toContain("위젯을 시험하거나 질문하려면 로그인한다.");
  expect(door).toContain("운영자 계정");
  expect(door).toContain(
    "Agent OS 관리 화면에 로그인한 운영자 계정으로 들어와 모든 사이트를 시험한다.",
  );
});

test('"관리 화면에서 로그인" 은 관리 화면의 주소를 새 탭으로 열고 새 탭이라고 화면 읽기 프로그램에 알린다', () => {
  const link = /<a class="pp-button" id="pp-door-login"([^>]*)>(.*?)<\/a>/su.exec(html);

  expect(link?.[1]).toContain(`href="${ADMIN}"`);
  expect(link?.[1]).toContain('target="_blank"');
  expect(link?.[1]).toContain('rel="noopener"');
  expect(link?.[2]).toContain("관리 화면에서 로그인");
  expect(link?.[2]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  expect(link?.[2]).toContain("(새 탭에서 열림)");
});

test("관리 화면의 주소는 속성에 넣을 때 이스케이프한다", () => {
  const evil = pageHtml('https://x.example/"><script>alert(1)</script>');

  expect(evil).not.toContain("<script>alert");
  expect(evil).toContain("&quot;&gt;&lt;script&gt;");
});

test("문의 세 상태가 따로 숨겨져 있다. 로그인 시간이 끝남과 확인하지 못함은 알림이다", () => {
  const door = doorOf(html);

  const expired =
    /<div class="pp-alert pp-alert-info" role="status" id="pp-door-expired" hidden>(.*?)<\/div>\s*<\/div>/su.exec(
      door,
    );
  expect(expired?.[1]).toContain("로그인이 끝났다");
  expect(expired?.[1]).toContain("다시 로그인하면 이어서 쓸 수 있다.");
  expect(door).toMatch(/id="pp-door-signin"/u);
  const unverified = /id="pp-door-unverified" hidden>(.*?)<\/section>/su.exec(door);
  expect(unverified?.[1]).toContain("운영자 로그인을 확인하지 못했다");
  expect(unverified?.[1]).toContain(
    "위젯 테스트 페이지는 운영자 로그인을 Agent OS 서버에 물어 확인하는데 그 서버가 답하지 않는다.",
  );
  expect(unverified?.[1]).toContain('class="pp-alert pp-alert-warning"');
});

test('"다시 확인" 단추는 들어오기 전 구역과 확인하지 못함 구역에 하나씩 있다', () => {
  expect(html).toMatch(
    /<button class="pp-button" id="pp-door-recheck" type="button">다시 확인<\/button>/u,
  );
  expect(html).toMatch(
    /<button class="pp-button" id="pp-door-recheck-unverified" type="button">다시 확인<\/button>/u,
  );
  expect(html).toContain("관리 화면에서 로그인한 뒤 이 탭으로 돌아오면 다시 확인한다.");
});

test("문의 띠에는 밝기 스위치를 두지 않는다", () => {
  for (const gone of ['role="switch"', "다크 모드", "pp-mode", "pp-switch-"]) {
    expect(html, gone).not.toContain(gone);
  }
});

test("고지 확인 덮개와 뼈대와 짧은 고지와 로그인 단추 줄을 그리지 않는다", () => {
  // 이 면들은 위젯이 그린다. 이 페이지는 다른 사이트에 심은 위젯처럼 사이트 이름만 넘긴다.
  for (const gone of [
    "pp-cover",
    "pp-skeleton",
    "pp-acknowledge",
    "pp-notice",
    "pp-both",
    "pp-login-button",
    "고지 전문",
    "질문하기 전에 읽어 주세요",
    "확인하고 질문하기",
    "개인정보를 넣지 마세요",
  ]) {
    expect(html, gone).not.toContain(gone);
  }
});

/** 위쪽 띠(`<header id="pp-band">`)의 안쪽. */
function bandOf(source: string): string {
  const band = /<header class="pp-band" id="pp-band" hidden>(.*?)<\/header>/su.exec(source);
  if (band?.[1] === undefined) {
    throw new Error("위쪽 띠가 없다");
  }
  return band[1];
}

test("위쪽 띠는 본문 앞에 서고 라벨 사이트와 빈 셀렉트와 운영자 이름 자리를 든다", () => {
  expect(html.indexOf('id="pp-band"')).toBeLessThan(html.indexOf('<main class="pp-main">'));
  const band = bandOf(html);

  expect(band).toContain('<label class="pp-site-label" for="pp-site">사이트</label>');
  expect(band).toMatch(/<select class="pp-select-control" id="pp-site"><\/select>/u);
  expect(band).toMatch(/<svg class="pp-icon pp-select-icon" aria-hidden="true"/u);
  expect(band).toMatch(
    /<p class="pp-operator" id="pp-operator">운영자 <span id="pp-operator-name"><\/span><\/p>/u,
  );
});

test("사이트를 바꾼 뒤의 정보 글 자리는 비어 있는 role status 이고 글은 템플릿에서 복제해 채운다", () => {
  expect(html).toContain('<div class="pp-switched" id="pp-switched" role="status"></div>');
  const template = /<template id="pp-switched-template">(.*?)<\/template>/su.exec(html);
  expect(template?.[1]).toContain("사이트를 바꿔 새 대화로 시작합니다.");
  expect(template?.[1]).toMatch(/<svg[^>]*aria-hidden="true"/u);
});

test("로그인 사이트의 상자와 열 사이트가 없다는 상자는 위젯 자리 안에서 처음에 숨겨져 있다", () => {
  const login =
    /<div class="pp-login" id="pp-login" hidden>(.*?)<\/div>\s*<\/div>\s*<\/div>/su.exec(html);
  expect(login?.[1]).toContain('<div class="pp-alert pp-alert-info" role="status">');
  expect(login?.[1]).toContain("이 사이트는 로그인이 필요합니다.");
  expect(login?.[1]).toContain("로그인은 아직 제공하지 않습니다.");
  expect(login?.[1]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  const empty =
    /<div class="pp-login" id="pp-empty" hidden>(.*?)<\/div>\s*<\/div>\s*<\/div>/su.exec(html);
  expect(empty?.[1]).toContain("열 수 있는 사이트가 없다.");
  expect(empty?.[1]).toContain("위젯 관리 화면에서 사이트를 위젯 테스트 페이지에 담는다.");
  expect(html.indexOf('id="pp-login"')).toBeGreaterThan(html.indexOf('id="pp-widget"'));
  expect(html.indexOf('id="pp-empty"')).toBeGreaterThan(html.indexOf('id="pp-widget"'));
});

test("위젯 관리 서버가 답하지 않을 때의 경고 상자는 위젯 자리 안에서 처음에 숨겨져 있고 다시 확인 단추를 든다", () => {
  const unavailable =
    /<div class="pp-login" id="pp-unavailable" hidden>(.*?)<\/div>\s*<\/div>\s*<div class="pp-door-actions">(.*?)<\/div>\s*<\/div>/su.exec(
      html,
    );

  expect(unavailable?.[1]).toContain('<div class="pp-alert pp-alert-warning" role="status">');
  expect(unavailable?.[1]).toContain(
    "위젯 관리 서버가 답하지 않아 사이트 목록을 받아 오지 못했다.",
  );
  expect(unavailable?.[1]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  expect(unavailable?.[2]).toContain(
    '<button class="pp-button" id="pp-unavailable-recheck" type="button">다시 확인</button>',
  );
  expect(html.indexOf('id="pp-unavailable"')).toBeGreaterThan(html.indexOf('id="pp-widget"'));
});

test("위젯 자리는 안내 상자만 들고 위젯 요소는 페이지 스크립트가 만든다", () => {
  expect(html).toContain('<div class="pp-widget" id="pp-widget">');
  expect(html).not.toContain("<agent-os-widget");
  expect(html).not.toMatch(/id="pp-widget"[^>]*tabindex/u);
});

test("보고서 링크는 처음에 숨겨져 있고 새 탭에 noopener 로 열며 바깥 링크 아이콘은 꾸밈이다", () => {
  const link = /<a class="pp-report" id="pp-report"([^>]*)>(.*?)<\/a>/su.exec(html);

  expect(link?.[1]).toContain('target="_blank"');
  expect(link?.[1]).toContain('rel="noopener"');
  expect(link?.[1]).toContain("hidden");
  expect(link?.[2]).toContain("이 에이전트의 평가 보고서");
  expect(link?.[2]).toMatch(/<svg[^>]*aria-hidden="true"/u);
  expect(link?.[1]).not.toContain("href");
});

test("읽는 차례는 셀렉트, 위젯 자리, 보고서 링크 순이다", () => {
  const order = ['id="pp-site"', 'id="pp-widget"', 'id="pp-report"'].map((marker) =>
    html.indexOf(marker),
  );
  expect(order.every((at) => at > -1)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});

test("페이지 스크립트가 id 로 찾는 요소가 모두 마크업에 있다", () => {
  // 요소 하나가 빠지면 스크립트의 부품 찾기가 실패해 아무 표시 없이 멈춘다(티켓 07 의 PR 봇이 짚었다). 스크립트의 원문에서
  // 찾는 id 를 모아 마크업과 맞댄다.
  const script = readFileSync(join(import.meta.dirname, "..", "browser", "portal.ts"), "utf-8");
  const wanted = new Set(
    [...script.matchAll(/(?:[Bb]yId|getElementById)\(\s*"(pp-[a-z-]+)"/gu)].flatMap((found) =>
      found[1] === undefined ? [] : [found[1]],
    ),
  );

  expect(wanted.size).toBeGreaterThanOrEqual(14);
  const missing = [...wanted].filter((id) => !html.includes(`id="${id}"`));
  expect(missing).toEqual([]);
});
