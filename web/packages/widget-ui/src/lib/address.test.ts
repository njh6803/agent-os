// 위젯이 열거나 부르기 전에 보는 주소의 형식(lib/address.ts).
//
// 두 부분이다. 앞은 위젯 안에서 판정을 굳히는 사례이고, 뒤는 위젯 관리 서버와 위젯 관리 화면이 함께 읽는 사례 표
// (`tests/fixtures/url_cases/cases.json`)를 읽어 판정만 견준다. 위젯은 통과하지 못한 주소를 없는 것으로 다룰 뿐 까닭을
// 보이지 않아서 까닭은 견주지 않는다(`.scratch/portal-admin/spec.md` "주소의 검사").

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { isAcceptedAddress, MAX_ADDRESS_CHARS } from "./address.ts";

const ACCEPTED = [
  "https://shop.example/login",
  "https://shop.example/login?next=%2Fcart#top",
  "HTTPS://shop.example/",
  "http://localhost:3000",
  "http://localhost/login",
  "http://site.localhost:8080/login",
  "http://a.b.localhost",
];

const REFUSED = [
  "http://localhost.example.test",
  "http://example.com",
  "http://notlocalhost",
  "http://xlocalhost.com",
  "javascript:alert(1)",
  "mailto:a@b",
  "data:text/html,hi",
  "ftp://shop.example/",
  "//shop.example/login",
  "/login",
  "login",
  "https://",
  "",
  " https://shop.example/",
];

for (const address of ACCEPTED) {
  test(`${JSON.stringify(address)} 는 받는다`, () => {
    expect(isAcceptedAddress(address)).toBe(true);
  });
}

for (const address of REFUSED) {
  test(`${JSON.stringify(address)} 는 받지 않는다`, () => {
    expect(isAcceptedAddress(address)).toBe(false);
  });
}

test("글자 수 상한은 2,000자다", () => {
  expect(MAX_ADDRESS_CHARS).toBe(2000);
});

test("코드 포인트로 센다. 2,000자인 주소는 받고 2,001자는 받지 않는다", () => {
  const prefix = "https://shop.example/";
  const emoji = "😀";
  const atLimit = prefix + emoji.repeat(MAX_ADDRESS_CHARS - prefix.length);
  expect(atLimit.length).toBeGreaterThan(MAX_ADDRESS_CHARS);
  expect(isAcceptedAddress(atLimit)).toBe(true);
  expect(isAcceptedAddress(atLimit + emoji)).toBe(false);
});

// --- 사례 표 ----------------------------------------------------------------------------------

interface Case {
  readonly url: string;
  readonly accepted: boolean;
}

/** 표에서 읽은 값이 한 줄(`url`, `accepted`, 있으면 `pad_to`)의 꼴인지 본다. 판정만 견주므로 `reason` 은 읽지 않는다. */
function caseOf(entry: unknown): Case {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("사례 표의 줄이 객체가 아니다");
  }
  const url: unknown = Reflect.get(entry, "url");
  const accepted: unknown = Reflect.get(entry, "accepted");
  const padTo: unknown = Reflect.get(entry, "pad_to");
  if (typeof url !== "string" || typeof accepted !== "boolean") {
    throw new Error("사례 표의 줄에 url(글)과 accepted(참·거짓)가 없다");
  }
  if (padTo === undefined) {
    return { url, accepted };
  }
  if (typeof padTo !== "number") {
    throw new Error("사례 표의 pad_to 가 수가 아니다");
  }
  return { url: url.padEnd(padTo, "a"), accepted };
}

function readTable(): { readonly maxLength: number; readonly cases: readonly Case[] } {
  const table: unknown = JSON.parse(
    readFileSync(
      join(
        import.meta.dirname,
        "..",
        "..",
        "..",
        "..",
        "..",
        "tests",
        "fixtures",
        "url_cases",
        "cases.json",
      ),
      "utf-8",
    ),
  );
  if (typeof table !== "object" || table === null) {
    throw new Error("사례 표가 객체가 아니다");
  }
  const maxLength: unknown = Reflect.get(table, "max_length");
  const cases: unknown = Reflect.get(table, "cases");
  if (typeof maxLength !== "number" || !Array.isArray(cases)) {
    throw new Error("사례 표에 max_length(수)와 cases(목록)가 없다");
  }
  return { maxLength, cases: cases.map(caseOf) };
}

const TABLE = readTable();

function label(address: string): string {
  return address.length < 80 ? address : `${address.slice(0, 40)}…(${String(address.length)}자)`;
}

test("표의 글자 수 상한은 위젯의 상한과 같다", () => {
  expect(TABLE.maxLength).toBe(MAX_ADDRESS_CHARS);
});

test("표는 받는 주소와 받지 않는 주소를 모두 든다", () => {
  expect(TABLE.cases.some((entry) => entry.accepted)).toBe(true);
  expect(TABLE.cases.some((entry) => !entry.accepted)).toBe(true);
});

for (const entry of TABLE.cases) {
  test(`표의 ${JSON.stringify(label(entry.url))} 는 ${entry.accepted ? "받는다" : "받지 않는다"}`, () => {
    expect(isAcceptedAddress(entry.url)).toBe(entry.accepted);
  });
}
