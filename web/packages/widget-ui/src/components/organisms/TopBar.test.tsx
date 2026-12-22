// 위쪽 띠의 이름 자리(portal-admin 티켓 09). 이름이 비면 제목을 그리지 않고(빈 제목은 axe 위반), 위젯 관리 화면의 미리보기만 흐린 안내 글을
// 준다. 안내 글이 빈 문자열이어도 안이 빈 제목을 세우지 않는다.

import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { TopBar } from "./TopBar";

function bar(heading: string, headingPlaceholder?: string) {
  render(
    <TopBar
      heading={heading}
      headingPlaceholder={headingPlaceholder}
      modeSwitch={null}
      onNewConversation={() => undefined}
      newConversationDisabled={false}
    />,
  );
}

describe("위쪽 띠의 이름 자리는", () => {
  test("이름이 있으면 그 이름을 제목으로 그린다", () => {
    bar("고객센터 도우미", "위젯의 이름");

    expect(screen.getByRole("heading", { name: "고객센터 도우미" })).toBeTruthy();
    expect(screen.queryByText("위젯의 이름")).toBeNull();
  });

  test("이름이 비고 안내 글이 있으면 안내 글을 제목으로 그린다", () => {
    bar("", "위젯의 이름");

    expect(screen.getByRole("heading", { name: "위젯의 이름" })).toBeTruthy();
  });

  test("이름이 비고 안내 글이 없으면 제목을 그리지 않는다", () => {
    bar("");

    expect(screen.queryByRole("heading")).toBeNull();
  });

  test("이름도 안내 글도 비어 있으면 안이 빈 제목을 그리지 않는다", () => {
    bar("", "");

    expect(screen.queryByRole("heading")).toBeNull();
  });
});
