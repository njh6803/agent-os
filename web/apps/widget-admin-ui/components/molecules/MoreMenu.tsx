// 화면 머리의 "더 보기" 단추와 메뉴(사이트 화면과 로그인 서버 화면의 머리가 쓴다). 메뉴의 마지막 항목은 지우기다. 지우기를 누르면 메뉴를
// 닫고 포커스를 단추로 돌린 뒤 `onDelete` 를 부른다. 확인 창이 닫힐 때 포커스가 돌아올 자리가 단추이기 때문이다. 지우기 위에 다른
// 항목을 두려면 `children` 에 `role="menuitem"`, `tabIndex={-1}`, `MENU_ITEM_CLASS` 를 단 요소를 넘긴다. 방향 키와 첫 포커스는
// `usePopupMenu` 가 다룬다.
import { Icon } from "@agent-os/ui";
import { type ReactNode, useId } from "react";
import { usePopupMenu } from "../../hooks/usePopupMenu";

export const MENU_ITEM_CLASS =
  "flex h-control items-center gap-2 rounded-s px-3 text-left text-body hover:bg-bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

interface MoreMenuProps {
  /** 지우기 항목의 글. */
  readonly deleteLabel: string;
  readonly onDelete: () => void;
  readonly children?: ReactNode;
}

export function MoreMenu({ deleteLabel, onDelete, children }: MoreMenuProps) {
  const menu = usePopupMenu();
  const menuId = useId();
  return (
    <div ref={menu.rootRef} className="relative">
      <button
        ref={menu.triggerRef}
        type="button"
        title="더 보기"
        aria-label="더 보기"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.open ? menuId : undefined}
        onClick={menu.toggle}
        className={`inline-flex size-control items-center justify-center rounded-m border border-border text-text hover:bg-bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${menu.open ? "bg-bg-active" : ""}`}
      >
        <Icon name="ellipsis" size="16" />
      </button>
      {menu.open ? (
        <div
          ref={menu.menuRef}
          id={menuId}
          role="menu"
          aria-label="더 보기"
          onKeyDown={menu.onMenuKeyDown}
          className="absolute top-full right-0 z-10 mt-1 flex min-w-cell-max flex-col rounded-m border border-border bg-bg-raised p-1 shadow-float"
        >
          {children}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={`${MENU_ITEM_CLASS} text-danger`}
            onClick={() => {
              menu.toggle();
              menu.triggerRef.current?.focus();
              onDelete();
            }}
          >
            {deleteLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
