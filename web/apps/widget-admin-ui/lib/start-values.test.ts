// 화면이 컨테이너가 뜰 때 받는 시작 값 둘(관리 화면의 주소, 위젯 테스트 페이지의 주소). 둘 다 없어도 뜬다. 있으면 http(s) 주소
// 하나여야 한다. 읽는 자리는 시작 래퍼(tools/start.ts)와 서버가 그리는 레이아웃(app/layout.tsx)이다.

import { describe, expect, test } from "vitest";
import { ADMIN_ADDRESS_ENV, PORTAL_ADDRESS_ENV, startValuesFrom } from "./start-values.ts";

function problemOf(env: Record<string, string | undefined>): string {
  const found = startValuesFrom(env);
  if (!("problem" in found)) {
    throw new Error("구성 오류가 아니다");
  }
  return found.problem;
}

describe("시작 값 읽기", () => {
  test("둘 다 없으면 둘 다 없음으로 읽는다", () => {
    expect(startValuesFrom({})).toEqual({ values: { adminAddress: null, portalAddress: null } });
  });

  test("빈 값은 없는 것으로 읽는다. compose 가 비운 변수를 그대로 넘겨도 뜬다", () => {
    expect(startValuesFrom({ [ADMIN_ADDRESS_ENV]: "", [PORTAL_ADDRESS_ENV]: "" })).toEqual({
      values: { adminAddress: null, portalAddress: null },
    });
  });

  test("받은 주소는 URL 이 정규화한 글로 돌려준다", () => {
    expect(
      startValuesFrom({
        [ADMIN_ADDRESS_ENV]: "https://admin.example.com:8443",
        [PORTAL_ADDRESS_ENV]: "https://admin.example.com/portal/",
      }),
    ).toEqual({
      values: {
        adminAddress: "https://admin.example.com:8443/",
        portalAddress: "https://admin.example.com/portal/",
      },
    });
  });

  test("둘 가운데 하나만 줘도 뜬다", () => {
    expect(startValuesFrom({ [ADMIN_ADDRESS_ENV]: "http://localhost:3000" })).toEqual({
      values: { adminAddress: "http://localhost:3000/", portalAddress: null },
    });
  });
});

describe("시작 값의 구성 오류", () => {
  for (const [name, value] of [
    ["https 나 http 가 아닌 스킴", "ftp://admin.example.com"],
    ["스킴이 없는 글", "admin.example.com:8443"],
    ["계정이 실린 주소", "https://user:secret@admin.example.com"],
    ["질의가 붙은 주소", "https://admin.example.com/?a=1"],
    ["조각이 붙은 주소", "https://admin.example.com/#x"],
  ] as const) {
    test(`${name} 는 구성 오류이고 환경 변수의 이름을 말한다`, () => {
      expect(problemOf({ [ADMIN_ADDRESS_ENV]: value })).toContain(ADMIN_ADDRESS_ENV);
      expect(problemOf({ [PORTAL_ADDRESS_ENV]: value })).toContain(PORTAL_ADDRESS_ENV);
    });
  }

  test("진단은 받은 값을 싣지 않는다. 계정의 비밀번호가 로그에 남지 않는다", () => {
    expect(
      problemOf({ [ADMIN_ADDRESS_ENV]: "https://user:secret@admin.example.com" }),
    ).not.toContain("secret");
  });
});
