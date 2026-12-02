// 덮개(widget-login-state 티켓 04)의 포커스 순환. 스토리(`CoverCycleAndClose`)의 덮개 안에는 포커스를 받는 단추가 하나뿐이라
// 끝에서 처음으로, 처음에서 끝으로 가는 갈림이 드러나지 않는다. 여기서는 단추 셋을 두고 방향마다 본다.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { Overlay } from "./Overlay";

function stand() {
  render(
    <Overlay name="고지 확인">
      <button type="button">처음</button>
      <button type="button">가운데</button>
      <button type="button">끝</button>
    </Overlay>,
  );
  return userEvent.setup();
}

describe("덮개", () => {
  test("이름이 붙은 대화상자로 서고 열리면 포커스가 안쪽 첫 요소로 들어간다", () => {
    stand();

    const dialog = screen.getByRole("dialog", { name: "고지 확인" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "처음" }));
  });

  test("Tab 은 안쪽 차례로 가고 마지막에서 처음으로 돌아온다", async () => {
    const user = stand();

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "가운데" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "끝" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "처음" }));
  });

  test("Shift+Tab 은 안쪽 거꾸로 가고 처음에서 마지막으로 돌아온다", async () => {
    const user = stand();

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "끝" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "가운데" }));
  });

  test("Esc 는 덮개를 닫지 않는다", async () => {
    const user = stand();

    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog", { name: "고지 확인" })).toBeTruthy();
  });
});
