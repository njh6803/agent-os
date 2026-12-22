// 로그인한 계정의 자리와 그 메뉴(portal-admin 명세 "위젯 관리 화면의 틀과 주소", 그림 mk-account-menu). 틀(WidgetAdminFrame)의
// `account` 슬롯에 든다. 넓은 폭(`wide` 이상)에서는 옆 탐색의 맨 아래에 이름과 "Agent OS 운영자 계정"이 두 줄로 서고 메뉴가 위로
// 열린다. 좁은 폭에서는 위 막대 첫 줄 오른쪽에 이름만 든 단추가 서고 메뉴가 아래로 열리며, 계정 이름 위의 흐린 글은 메뉴 맨
// 위에 보인다. 두 벌을 그리지 않고 같은 요소의 배치만 바꾼다(WidgetAdminFrame 의 머리 주석과 같은 까닭).
//
// 이 화면은 로그인을 직접 다루지 않는다. 계정은 관리 화면의 것이어서 메뉴에는 로그아웃 단추가 없고, 새 탭으로 여는 "관리 화면
// 열기"와 로그아웃이 어디서 되는지의 안내만 있다. 안내는 그림처럼 맨 위에 서고, 메뉴(`role="menu"`) 앞에 두어 메뉴 안에는 계정
// 소개와 메뉴 항목만 든다.
//
// 키보드는 메뉴 단추 패턴을 따른다(`hooks/usePopupMenu`). 눌러 열면 첫 항목에 포커스가 가고, Esc 는 닫으며 계정 단추로 돌아온다.
import { Icon } from "@agent-os/ui";
import { useId } from "react";
import { usePopupMenu } from "../../hooks/usePopupMenu";
import { NewTabMark } from "../molecules/NewTabMark";

const ACCOUNT_KIND = "Agent OS 운영자 계정";

const ITEM =
  "flex h-control items-center gap-2 rounded-s px-3 text-left text-body hover:bg-bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

interface AccountMenuProps {
  readonly name: string;
  /** 관리 화면의 주소. 아직 모르면 null 이라 항목을 두지 않는다. */
  readonly adminLink: string | null;
  /**
   * 메뉴를 연 채 그린다. 화면(pages)은 쓰지 않는다. 사진 비교는 클릭하기 전의 그림이라, 열린 모양을 사진에 남기려는 스토리가
   * args 로 그린다(`.claude/rules/web-design.md`).
   */
  readonly initiallyOpen?: boolean;
}

export function AccountMenu({ name, adminLink, initiallyOpen = false }: AccountMenuProps) {
  const menu = usePopupMenu({ initiallyOpen });
  const menuId = useId();

  return (
    <div
      ref={menu.rootRef}
      className="relative order-2 wide:order-none wide:mt-auto wide:border-t wide:border-border wide:pt-3"
    >
      {menu.open ? (
        <div className="absolute top-full right-0 z-10 mt-1 flex min-w-cell-max max-w-form flex-col rounded-m border border-border bg-bg-raised p-1 shadow-float wide:top-auto wide:right-0 wide:bottom-full wide:left-0 wide:mt-0 wide:mb-1 wide:max-w-none">
          <p className="px-3 py-2 text-small text-text-muted">
            로그아웃은 관리 화면에서 한다. 관리 화면에서 로그아웃하면 이 화면에서도 나간다.
          </p>
          <div role="separator" className="my-1 border-t border-border" />
          <div
            ref={menu.menuRef}
            id={menuId}
            role="menu"
            aria-label={`${name} 계정`}
            className="flex flex-col"
            onKeyDown={menu.onMenuKeyDown}
          >
            {/* 좁은 폭의 단추에는 이름만 있어 계정의 종류를 메뉴 맨 위에 보인다. 넓은 폭은 단추에 이미 있다. */}
            <div className="flex flex-col px-3 py-2 wide:hidden">
              <span className="text-small text-text-muted">{ACCOUNT_KIND}</span>
              <span className="font-mono text-mono font-medium">{name}</span>
            </div>
            <div role="separator" className="my-1 border-t border-border wide:hidden" />
            {adminLink === null ? null : (
              <a
                href={adminLink}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                tabIndex={-1}
                className={ITEM}
              >
                관리 화면 열기
                <NewTabMark />
              </a>
            )}
          </div>
        </div>
      ) : null}
      <button
        ref={menu.triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.open ? menuId : undefined}
        onClick={menu.toggle}
        className={`flex h-control w-full items-center gap-1 rounded-m px-2 text-left text-body hover:bg-bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring wide:h-auto wide:gap-2 wide:px-3 wide:py-2 ${menu.open ? "bg-bg-active" : ""}`}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-mono text-mono font-medium">{name}</span>
          <span className="hidden text-small text-text-muted wide:block">{ACCOUNT_KIND}</span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-text-muted">
          <Icon name="chevrons-up-down" size="16" />
        </span>
      </button>
    </div>
  );
}
