// 덮개(widget-login-state 티켓 04, 06)의 포커스. 덮개는 모달이 아니다. 위쪽 띠의 단추가 덮개가 선 동안에도 쓰여서(티켓 06),
// 덮개 안에서 누른 Tab 이 덮개 안에 갇히지 않고 문서의 차례대로 덮개 밖으로 나간다. 여기서는 덮개 앞뒤에 단추를 하나씩 두고
// 방향마다 본다.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { Overlay } from "./Overlay";

function stand() {
  render(
    <>
      <button type="button">앞</button>
      <Overlay name="고지 확인">
        <button type="button">처음</button>
        <button type="button">가운데</button>
        <button type="button">끝</button>
      </Overlay>
      <button type="button">뒤</button>
    </>,
  );
  return userEvent.setup();
}

describe("덮개", () => {
  test("이름이 붙은 대화상자로 서고 모달이라고 알리지 않으며 열리면 포커스가 안쪽 첫 요소로 들어간다", () => {
    stand();

    const dialog = screen.getByRole("dialog", { name: "고지 확인" });
    expect(dialog.getAttribute("aria-modal")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "처음" }));
  });

  test("Tab 은 안쪽 차례로 가고 마지막에서 덮개 밖의 다음 단추로 나간다", async () => {
    const user = stand();

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "가운데" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "끝" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "뒤" }));
  });

  test("Shift+Tab 은 안쪽 거꾸로 가고 처음에서 덮개 밖의 앞 단추로 나간다", async () => {
    const user = stand();

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "앞" }));
  });

  test("포커스를 받는 것이 없으면 대화상자 자신이 포커스를 받는다", () => {
    render(
      <Overlay name="안내">
        <p>글만 있다</p>
      </Overlay>,
    );

    expect(document.activeElement).toBe(screen.getByRole("dialog", { name: "안내" }));
  });

  test("스크롤하는 칸(tabindex 0)이 안에 있으면 그 칸이 첫 포커스를 받는다", () => {
    render(
      <Overlay name="고지 전문">
        <div role="region" aria-label="전문" tabIndex={0}>
          글
        </div>
        <button type="button">확인</button>
      </Overlay>,
    );

    expect(document.activeElement).toBe(screen.getByRole("region", { name: "전문" }));
  });

  test("Esc 는 덮개를 닫지 않는다", async () => {
    const user = stand();

    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog", { name: "고지 확인" })).toBeTruthy();
  });
});
