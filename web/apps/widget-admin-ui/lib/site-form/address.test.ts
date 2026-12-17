// 위젯 관리 화면이 주소인 칸을 떠날 때 거는 형식 검사(lib/site-form/address.ts, portal-admin 티켓 08).
//
// 두 부분이다. 앞은 이 화면만의 사례(비운 칸, 앞뒤 공백 자르기)이고, 뒤는 위젯 관리 서버와 위젯이 함께 읽는 사례 표
// (`tests/fixtures/url_cases/cases.json`)를 읽어 판정과 까닭을 함께 견준다(`.scratch/portal-admin/spec.md` "주소의 검사").
// 이 파일이 표를 읽는지는 서버의 시험(`tests/widget_admin/test_address.py`)이 잡는다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import {
  addressProblem,
  fieldAddressProblem,
  MAX_ADDRESS_CHARS,
  trimLikeServer,
  type AddressProblem,
} from "./address";

test("비운 칸은 틀린 값이 아니다", () => {
  expect(fieldAddressProblem("")).toBeNull();
  expect(fieldAddressProblem("   ")).toBeNull();
});

test("앞뒤 공백은 자른 값을 판정한다", () => {
  expect(fieldAddressProblem("  https://help.example.com/login \n")).toBeNull();
});

test("파이썬이 자르는 글자는 자르고 자르지 않는 글자는 남긴다", () => {
  // `strip()` 은 U+001C~001F 와 U+0085 를 자르고 U+FEFF 는 자르지 않는다. 자바스크립트 `trim()` 은 U+001C~001F 와 U+0085 를 자르지 않고 U+FEFF 를 자른다.
  expect(trimLikeServer("\u001chttps://a.example/\u0085")).toBe("https://a.example/");
  expect(trimLikeServer("\uFEFFhttps://a.example/")).toBe("\uFEFFhttps://a.example/");
  expect(fieldAddressProblem("\uFEFFhttps://a.example/")).toBe("not_url");
});

test("공백이 아주 길게 이어진 글도 곧바로 잘라 낸다", () => {
  const gap = " ".repeat(100000);
  const started = performance.now();

  expect(trimLikeServer(`${gap}https://a.example/${gap}`)).toBe("https://a.example/");
  expect(trimLikeServer(`x${gap}x`)).toBe(`x${gap}x`);
  expect(trimLikeServer(gap)).toBe("");
  // 글자 수에 비례하는 길이면 몇십 밀리초이다. 정규식으로 자르면 한가운데에 공백이 길게 이어진 글에서 제곱으로 느려진다(변이 24가 그 모양을 되돌려 이 단언이 빨개지는 것을 본다).
  expect(performance.now() - started).toBeLessThan(1000);
});

test("글 한가운데의 공백은 자르지 않아 받지 않는다", () => {
  expect(fieldAddressProblem("https://a.example/a b")).toBe("not_url");
});

// --- 사례 표 ----------------------------------------------------------------------------------

interface Case {
  readonly url: string;
  readonly accepted: boolean;
  readonly reason: AddressProblem | null;
}

function reasonOf(value: unknown): AddressProblem | null {
  if (value === null || value === "not_url" || value === "url_userinfo" || value === "too_long") {
    return value;
  }
  throw new Error("사례 표의 까닭이 모르는 이름이다");
}

/** 표에서 읽은 값이 한 줄(`url`, `accepted`, `reason`, 있으면 `pad_to`)의 꼴인지 본다. */
function caseOf(entry: unknown): Case {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("사례 표의 줄이 객체가 아니다");
  }
  const url: unknown = Reflect.get(entry, "url");
  const accepted: unknown = Reflect.get(entry, "accepted");
  const reason = reasonOf(Reflect.get(entry, "reason"));
  const padTo: unknown = Reflect.get(entry, "pad_to");
  if (typeof url !== "string" || typeof accepted !== "boolean") {
    throw new Error("사례 표의 줄에 url(글)과 accepted(참·거짓)가 없다");
  }
  if (padTo === undefined) {
    return { url, accepted, reason };
  }
  if (typeof padTo !== "number") {
    throw new Error("사례 표의 pad_to 가 수가 아니다");
  }
  return { url: url.padEnd(padTo, "a"), accepted, reason };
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

test("표의 글자 수 상한은 화면의 상한과 같다", () => {
  expect(TABLE.maxLength).toBe(MAX_ADDRESS_CHARS);
});

test("표는 받는 주소와 받지 않는 까닭 셋을 모두 든다", () => {
  expect(TABLE.cases.some((entry) => entry.accepted)).toBe(true);
  expect(
    new Set(TABLE.cases.filter((entry) => !entry.accepted).map((entry) => entry.reason)),
  ).toEqual(new Set(["not_url", "url_userinfo", "too_long"]));
});

for (const entry of TABLE.cases) {
  test(`표의 ${JSON.stringify(label(entry.url))} 는 ${entry.accepted ? "받는다" : `${String(entry.reason)} 로 받지 않는다`}`, () => {
    const problem = addressProblem(entry.url);

    expect(problem === null).toBe(entry.accepted);
    expect(problem).toBe(entry.reason);
  });
}
