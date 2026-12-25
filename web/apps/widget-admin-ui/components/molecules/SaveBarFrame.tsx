// 저장 띠의 틀(portal-admin 티켓 07, portal-login-admin 티켓 07). 화면 아래에 붙고 왼쪽에 알릴 글, 오른쪽에 단추가 선다. 사이트와
// 로그인 서버의 저장 띠가 같이 쓴다. 글과 단추는 쓰는 쪽이 넘긴다.
import type { ReactNode } from "react";

interface SaveBarFrameProps {
  /** 왼쪽에 서는 글. 저장하지 못한 까닭이면 `role="alert"` 를 단 요소를 넘긴다. */
  readonly message: ReactNode;
  /** 오른쪽에 서는 단추들. */
  readonly children: ReactNode;
}

export function SaveBarFrame({ message, children }: SaveBarFrameProps) {
  return (
    <div
      role="group"
      aria-label="저장"
      className="sticky bottom-0 z-10 -mx-4 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-bg-raised px-4 py-3 wide:-mx-8 wide:px-8"
    >
      {message}
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  );
}
