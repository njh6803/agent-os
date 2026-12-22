// 사이트 등록 화면의 양식 옆 미리보기(portal-admin 티켓 09, 11). 비운 칸마다 위젯의 기본값으로 그리고, 위젯의 이름과 에이전트가 모두 비어 있으면
// 위젯 머리에 흐린 "위젯의 이름"이 선다. 양식의 값이 입력이 되는 규칙은 `lib/preview/screen.test.ts` 가 보고 사이트 화면의 미리보기는
// `SitePage.preview.test.tsx` 가 본다. 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { DEFAULT_PLACEHOLDER } from "@agent-os/widget-ui";
import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { openNewSite } from "../../testing/newSitePage";

const stage = () => screen.getByRole("img", { name: "미리보기, 저장하지 않은 값으로 그린 위젯" });

describe("등록 화면의 미리보기는", () => {
  test("양식 옆에 선다", async () => {
    await openNewSite();

    expect(screen.getByRole("heading", { name: "미리보기" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "보는 상태" })).toBeTruthy();
  });

  test("비운 칸은 위젯의 기본값으로 그린다", async () => {
    await openNewSite();

    expect(within(stage()).getByPlaceholderText(DEFAULT_PLACEHOLDER)).toBeTruthy();
  });

  test("위젯의 이름과 에이전트가 모두 비어 있으면 머리에 흐린 위젯의 이름이 선다", async () => {
    await openNewSite();

    const heading = within(stage()).getByText("위젯의 이름");
    expect(heading.className).toContain("text-text-muted");
  });

  test("에이전트를 적으면 그 이름으로 바뀐다", async () => {
    const user = await openNewSite();

    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "support-bot");

    expect(within(stage()).getByText("support-bot")).toBeTruthy();
    expect(within(stage()).queryByText("위젯의 이름")).toBeNull();
  });

  test("위젯의 이름을 적으면 그 이름으로 바뀐다", async () => {
    const user = await openNewSite();
    await user.click(screen.getByRole("tab", { name: /^글/ }));

    await user.type(screen.getByRole("textbox", { name: /^위젯의 이름/ }), "고객센터");

    expect(within(stage()).getByText("고객센터")).toBeTruthy();
    expect(within(stage()).queryByText("위젯의 이름")).toBeNull();
  });
});
