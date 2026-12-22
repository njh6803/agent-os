// 사이트 화면의 머리가 쓰는 값(portal-admin 티켓 07). 순수 함수라 화면 없이 본다.

import { describe, expect, test } from "vitest";
import { formatChangedAt, portalOpenLink, widgetNameOf } from "./header";

describe("마지막으로 바꾼 때는", () => {
  test("날짜와 시각을 분까지 보인다", () => {
    expect(formatChangedAt("2026-11-16T10:42:09")).toBe("2026-11-16 10:42");
  });

  test("시간대가 붙은 값은 같은 순간이면 어느 시간대로 적었어도 같은 글이 된다", () => {
    expect(formatChangedAt("2026-11-16T19:42:00+09:00")).toBe(
      formatChangedAt("2026-11-16T10:42:00Z"),
    );
  });

  test("읽지 못하는 값은 받은 글을 그대로 둔다", () => {
    expect(formatChangedAt("어제")).toBe("어제");
  });
});

describe("위젯 테스트 페이지에서 열기의 주소는", () => {
  test("위젯 테스트 페이지의 주소에 사이트 이름을 질의로 붙인다", () => {
    expect(portalOpenLink("https://visit.example.com/portal/", "help-center")).toBe(
      "https://visit.example.com/portal/?site=help-center",
    );
  });

  test("주소를 아직 모르면 없다", () => {
    expect(portalOpenLink(null, "help-center")).toBeNull();
  });
});

describe("머리의 위젯 이름은", () => {
  test("위젯의 이름이 있으면 그것이다", () => {
    expect(widgetNameOf("고객센터 도우미", "support-bot")).toBe("고객센터 도우미");
  });

  test("비었으면 위젯이 그리는 대로 에이전트의 이름이다", () => {
    expect(widgetNameOf("", "support-bot")).toBe("support-bot");
  });

  test("둘 다 비었으면 없다", () => {
    expect(widgetNameOf("", "")).toBeNull();
  });
});
