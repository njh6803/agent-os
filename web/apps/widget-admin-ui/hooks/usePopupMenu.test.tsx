// 메뉴 단추의 동작(`usePopupMenu`). 화면에 보이지 않는 항목(CSS 로 숨긴 것)은 포커스를 받을 수 없으므로 첫 항목과 방향 키에서 건너뛴다.
// 사이트 화면의 더 보기 메뉴가 넓은 폭에서 숨기는 "위젯 테스트 페이지에서 열기"가 그 사례다(portal-admin 티켓 09).

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { usePopupMenu } from "./usePopupMenu";

function Harness() {
  const menu = usePopupMenu();
  return (
    <div ref={menu.rootRef}>
      <button ref={menu.triggerRef} type="button" onClick={menu.toggle}>
        메뉴
      </button>
      {menu.open ? (
        <div ref={menu.menuRef} role="menu" aria-label="항목" onKeyDown={menu.onMenuKeyDown}>
          <a role="menuitem" href="#hidden" style={{ display: "none" }}>
            숨김
          </a>
          <button type="button" role="menuitem">
            보임 하나
          </button>
          <button type="button" role="menuitem">
            보임 둘
          </button>
        </div>
      ) : null}
    </div>
  );
}

describe("메뉴를 열면", () => {
  test("숨긴 항목을 건너뛰고 보이는 첫 항목에 포커스가 간다", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "메뉴" }));

    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "보임 하나" }));
  });

  test("방향 키는 보이는 항목 사이만 돈다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "메뉴" }));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "보임 둘" }));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "보임 하나" }));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "보임 둘" }));
  });
});
