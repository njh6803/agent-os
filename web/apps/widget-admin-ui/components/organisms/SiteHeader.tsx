// 사이트 하나 화면의 머리(portal-admin 티켓 07, 완성 화면 `mk-site.dc.html`). 돌아가기 링크 "사이트 목록", 사이트 이름(고정폭), 그 아래
// 흐린 한 줄(위젯 이름과 마지막으로 바꾼 때와 계정)이 서고, 오른쪽 위에 "위젯 테스트 페이지에서 열기"와 더 보기 단추가 선다.
// 좁은 폭에서는 양식 옆의 미리보기 칸이 없어, 오른쪽 위의 단추 줄에 "미리보기" 단추가 서서 미리보기를 창으로 연다(더 보기 단추가
// 서는 사이트에서는 그 옆이다. 티켓 11, 완성 화면 `mk-site-m.dc.html`). 그 단추도 늘 그려 두고 넓은 폭에서 CSS 로 숨긴다(`@split:hidden`).
//
// "위젯 테스트 페이지에서 열기"는 그 사이트를 고른 위젯 테스트 페이지를 새 탭으로 연다. 위젯 테스트 페이지에 담은 사이트에만 서므로
// 주소(`openLink`)가 없으면 서지 않는다. 좁은 폭에서는 그 링크가 더 보기 메뉴 안으로 들어간다(명세 "화면과 다르게 짓는 것"). 단추 줄의
// 링크는 넓은 폭에서만 보이고(`hidden @split:inline-flex`) 메뉴 안의 같은 링크는 좁은 폭에서만 보이게(`@split:hidden`) 둘 다 늘
// 그려 CSS 로 가른다. 더 보기 단추는 "사이트 지우기"(티켓 09)가 늘 들어 있어 어느 폭에서나 서고, 눌러 열면 지우기 확인 창을 연다
// (`onDelete`). 숨긴 링크는 메뉴의 방향 키와 첫 포커스가 건너뛴다(`usePopupMenu`).
//
// 머리 아래에 "저장했다. 다음에 위젯을 여는 사람부터 바뀐다."가 다음 바뀜까지 남는다. 화면 읽기 프로그램에 알려지게 그 자리(`role="status"`)는
// 글이 없을 때도 그려 둔다.
import { Button, Icon } from "@agent-os/ui";
import Link from "next/link";
import { useId } from "react";
import { usePopupMenu } from "../../hooks/usePopupMenu";
import { formatChangedAt } from "../../lib/site-form/header";
import { NewTabMark } from "../molecules/NewTabMark";

interface SiteHeaderProps {
  readonly name: string;
  readonly widgetName: string | null;
  readonly changedAt: string | null;
  readonly changedBy: string | null;
  /** 위젯 테스트 페이지에서 이 사이트를 여는 주소. 담지 않은 사이트나 주소를 모를 때는 null. */
  readonly openLink: string | null;
  /** 저장이 된 뒤 다음 바뀜까지 흐린 안내를 보인다. */
  readonly justSaved: boolean;
  /** 좁은 폭의 "미리보기" 단추를 눌렀다. 넓은 폭에서는 양식 옆에 칸이 있어 그 단추가 보이지 않는다. */
  readonly onPreview: () => void;
  /** 더 보기 메뉴의 "사이트 지우기"를 눌렀다. 확인 창을 여는 것은 쓰는 쪽이다. */
  readonly onDelete: () => void;
}

// 보임과 숨김(`hidden`, `@split:inline-flex`)은 쓰는 쪽이 붙인다. 여기에 `inline-flex` 가 있으면 `hidden` 을 덮는다.
const LINK_LOOK =
  "h-control items-center justify-center gap-2 whitespace-nowrap rounded-m border border-border px-3 text-body font-medium text-text hover:bg-bg-hover active:bg-bg-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const ITEM =
  "flex h-control items-center gap-2 rounded-s px-3 text-left text-body hover:bg-bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export function SiteHeader({
  name,
  widgetName,
  changedAt,
  changedBy,
  openLink,
  justSaved,
  onPreview,
  onDelete,
}: SiteHeaderProps) {
  const menu = usePopupMenu();
  const menuId = useId();

  return (
    <header className="flex flex-col gap-2">
      <Link
        href="/sites"
        className="w-fit rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        사이트 목록
      </Link>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-mono text-title wrap-anywhere">{name}</h1>
          <p className="flex flex-wrap gap-x-4 text-small text-text-muted">
            {widgetName === null ? null : <span>{widgetName}</span>}
            {changedAt === null ? null : (
              <span>
                마지막으로 바꾼 때{" "}
                <span className="font-mono text-mono">{formatChangedAt(changedAt)}</span>
                {changedBy === null ? null : (
                  <>
                    {" "}
                    <span className="font-mono text-mono">{changedBy}</span>
                  </>
                )}
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="@split:hidden">
            <Button variant="secondary" onClick={onPreview}>
              미리보기
            </Button>
          </div>
          {openLink === null ? null : (
            <a
              href={openLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`hidden @split:inline-flex ${LINK_LOOK}`}
            >
              위젯 테스트 페이지에서 열기
              <NewTabMark />
            </a>
          )}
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
                {openLink === null ? null : (
                  <a
                    href={openLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    tabIndex={-1}
                    className={`${ITEM} @split:hidden`}
                  >
                    위젯 테스트 페이지에서 열기
                    <NewTabMark />
                  </a>
                )}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`${ITEM} text-danger`}
                  onClick={() => {
                    // 메뉴를 닫고 포커스를 단추로 돌려 둔다. 확인 창이 닫힐 때 포커스가 돌아올 자리가 단추다.
                    menu.toggle();
                    menu.triggerRef.current?.focus();
                    onDelete();
                  }}
                >
                  사이트 지우기
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <p role="status" className="min-h-4 text-small text-text-muted">
        {justSaved ? "저장했다. 다음에 위젯을 여는 사람부터 바뀐다." : null}
      </p>
    </header>
  );
}
