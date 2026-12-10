import { IconButton } from "@agent-os/ui";
import { useId } from "react";
import { usePopupMenu } from "../../hooks/usePopupMenu";

const MENU_ITEM =
  "flex h-control items-center rounded-s px-3 text-left text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring aria-disabled:text-text-disabled";

/** 쓸 수 있는 항목만 올림에 칠한다. 쓸 수 없음에는 올림의 클래스를 두지 않는다(`.claude/rules/web-design.md`). */
const MENU_ITEM_HOVER = "hover:bg-bg-hover";

export interface ActionMenuItem {
  readonly label: string;
  readonly run: () => void;
  /** 이 항목 앞에 가르는 줄을 둔다. */
  readonly separated?: boolean;
}

interface ActionMenuProps {
  /** 단추와 메뉴의 이름. 화면 읽기 프로그램이 어느 줄의 동작인지 알도록 줄을 가리키는 글이 든다("kim.dev의 동작"). */
  readonly label: string;
  /** 비어 있으면 메뉴가 없다(단추도 없다). */
  readonly items: readonly ActionMenuItem[];
  /** 쓰기가 가는 중이다. 이 동안 항목은 `aria-disabled` 이고 눌러도 받지 않는다. */
  readonly busy: boolean;
  /** 처음부터 연 채 그린다. 사진 비교의 스토리가 쓴다. */
  readonly initiallyOpen?: boolean;
}

/**
 * 표의 줄 끝에 서는 메뉴(계정 목록, 백업 목록, 예약 표). 메뉴 단추 패턴이다(`hooks/usePopupMenu`). 항목이 없으면 단추도
 * 없다. 쓰기가 가는 동안은 항목이 `aria-disabled` 이고 눌러도 받지 않는다.
 */
export function ActionMenu({ label, items, busy, initiallyOpen = false }: ActionMenuProps) {
  const menu = usePopupMenu({ initiallyOpen });
  const menuId = useId();
  if (items.length === 0) {
    return null;
  }
  return (
    <div ref={menu.rootRef} className="relative inline-block text-left">
      <IconButton
        ref={menu.triggerRef}
        icon="ellipsis"
        label={label}
        size="s"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.open ? menuId : undefined}
        onClick={menu.toggle}
      />
      {menu.open ? (
        <div
          ref={menu.menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={menu.onMenuKeyDown}
          className="absolute top-full right-0 z-10 mt-1 flex min-w-cell-max flex-col rounded-m border border-border bg-bg-raised p-1 shadow-float"
        >
          {items.map((item) => (
            <MenuEntry key={item.label} item={item} busy={busy} choose={menu.choose} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MenuEntry({
  item,
  busy,
  choose,
}: {
  readonly item: ActionMenuItem;
  readonly busy: boolean;
  readonly choose: (action: () => void) => void;
}) {
  return (
    <>
      {item.separated === true ? (
        <div role="separator" className="my-1 border-t border-border" />
      ) : null}
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) {
            choose(item.run);
          }
        }}
        className={busy ? MENU_ITEM : `${MENU_ITEM} ${MENU_ITEM_HOVER}`}
      >
        {item.label}
      </button>
    </>
  );
}
