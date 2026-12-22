// 보조 버튼과 같은 모양의 화면 안 링크(portal-admin 티켓 09의 등록 화면 "취소"). 일을 일으키는 것이 아니라 다른 화면으로 가는 것이라
// 버튼 요소가 아니라 링크다. 링크라서 바뀐 칸이 있을 때의 떠나기 확인(`useLeaveGuard`)이 그대로 묻는다. 버튼 컴포넌트로 지을 수
// 없어 같은 클래스를 쓴다(`PrimaryLink` 와 같은 까닭).
import Link from "next/link";

export const SECONDARY_LINK_CLASS =
  "inline-flex h-control items-center justify-center gap-2 whitespace-nowrap rounded-m border border-border px-3 text-body font-medium text-text hover:bg-bg-hover active:bg-bg-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

interface SecondaryLinkProps {
  readonly href: string;
  readonly children: string;
}

export function SecondaryLink({ href, children }: SecondaryLinkProps) {
  return (
    <Link href={href} className={SECONDARY_LINK_CLASS}>
      {children}
    </Link>
  );
}
