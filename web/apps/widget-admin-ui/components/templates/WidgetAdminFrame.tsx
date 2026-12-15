// 위젯 관리 화면의 틀(portal-admin 명세 "위젯 관리 화면의 틀과 주소", 그림의 옆 탐색과 위 막대). 슬롯만 받는다. 채우는 것은 pages 다.
//
// 넓은 폭(`wide` 이상)에서는 왼쪽 옆 탐색(폭 `nav`)과 본문을 바탕 한 단계(`bg-raised`와 `bg`)와 테두리로 가르고, 옆 탐색 맨 위에
// "위젯 관리 화면", 그 아래 탐색 항목, 맨 아래에 계정 자리(`account`)가 선다. 좁은 폭에서는 같은 틀이 위 막대가 되어 두 줄이 된다.
// 첫 줄에 "위젯 관리 화면"과 계정 자리, 둘째 줄에 글자 탐색이 선다. 서랍이나 메뉴 단추는 두지 않는다. 옆 탐색과 위 막대는 따로 그린 두
// 벌이 아니라 배치만 바뀌는 요소 하나다(두 벌을 그리고 CSS 로 하나를 숨기면 CSS 를 싣지 않는 페이지 시험(jsdom)에 이름이 같은 탐색이
// 둘 보인다). "위젯 관리 화면" 은 제목 요소가 아닌 글자다. 화면의 밝기는 기기의 설정을 따르고 스위치를 두지 않는다.
//
// 본문 칸은 이름 없는 컨테이너(`@container`)다. 화면의 갈래(`@split:`)가 뷰포트가 아니라 이 칸의 폭으로 갈린다.
import type { ReactNode } from "react";

interface WidgetAdminFrameProps {
  /** 탐색 항목들. */
  readonly nav: ReactNode;
  /** 로그인한 계정의 자리. "지금 누구인지"를 읽기 전에는 없다(틀만 선다). */
  readonly account?: ReactNode;
  /** 본문. "지금 누구인지"를 읽기 전에는 없다(틀만 선다). */
  readonly children?: ReactNode;
}

export function WidgetAdminFrame({ nav, account, children }: WidgetAdminFrameProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text wide:flex-row">
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-bg-raised px-4 py-2 wide:w-nav wide:flex-col wide:flex-nowrap wide:items-stretch wide:gap-y-1 wide:border-r wide:border-b-0 wide:px-3 wide:py-4">
        <span className="min-h-control flex flex-1 items-center text-body font-semibold wide:mb-3 wide:h-nav-item wide:min-h-0 wide:flex-none wide:px-3">
          위젯 관리 화면
        </span>
        <nav
          aria-label="위젯 관리 화면"
          className="order-3 flex w-full flex-wrap items-center gap-1 wide:order-none wide:flex-col wide:items-stretch"
        >
          {nav}
        </nav>
        {account}
      </header>
      <main className="@container min-w-0 flex-1 px-4 pt-6 pb-8 wide:p-8">{children}</main>
    </div>
  );
}
