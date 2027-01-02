import { describe, expect, test } from "vitest";
import { missingSections, referencedSections } from "./guide.ts";

const SEARCH_GUIDE = `
# 안내

## 1. 시작하기 전에

### 서버의 메모리

## 14. 업그레이드

### 되돌리기

## 17. 문제가 생겼을 때

### 꺼내기
`;

describe("referencedSections", () => {
  test("절 번호와, 따옴표로 함께 적은 이름을 읽는다", () => {
    const guide = [
      "문서 검색 서버 안내 1절이 적은 값",
      '문서 검색 서버 안내 14절의 "되돌리기")을 따르고',
      '문서 검색 서버 안내 17절 "문제가 생겼을 때"',
      '문서 검색 서버 안내 17절(그 안의 "꺼내기")대로',
      "문서 검색 서버 안내의 `compose.yaml.old`",
    ].join("\n");
    expect(referencedSections(guide)).toEqual([
      { section: 1, name: null },
      { section: 14, name: "되돌리기" },
      { section: 17, name: "문제가 생겼을 때" },
      { section: 17, name: "꺼내기" },
    ]);
  });
});

describe("missingSections", () => {
  test("절 번호가 있고 이름이 그 절의 제목이나 소제목이면 없는 것이 없다", () => {
    const references = [
      { section: 1, name: "서버의 메모리" },
      { section: 14, name: "되돌리기" },
      { section: 17, name: "문제가 생겼을 때" },
    ];
    expect(missingSections(references, SEARCH_GUIDE)).toEqual([]);
  });

  test("없는 번호와, 다른 절에만 있는 이름을 알린다", () => {
    const references = [
      { section: 9, name: null },
      { section: 14, name: "꺼내기" },
    ];
    expect(missingSections(references, SEARCH_GUIDE)).toEqual(["9절", '14절의 "꺼내기"']);
  });
});
