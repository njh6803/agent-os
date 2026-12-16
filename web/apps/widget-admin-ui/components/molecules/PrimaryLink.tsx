// 주 버튼과 같은 모양의 화면 안 링크(portal-admin 티켓 06의 "사이트 등록"). 일을 일으키는 것이 아니라 다른 화면(`/new`)으로 가는
// 것이라 버튼 요소가 아니라 링크다. 버튼 컴포넌트로 지을 수 없어 같은 클래스를 쓴다. 새 탭으로 여는 `LoginRequired` 의 링크도
// 이 클래스를 가져다 쓴다.
import Link from "next/link";

export const PRIMARY_LINK_CLASS =
  "inline-flex h-control items-center justify-center gap-2 whitespace-nowrap rounded-m border border-transparent bg-primary px-3 text-body font-medium text-on-primary hover:bg-primary-hover active:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

interface PrimaryLinkProps {
  readonly href: string;
  readonly children: string;
}

export function PrimaryLink({ href, children }: PrimaryLinkProps) {
  return (
    <Link href={href} className={PRIMARY_LINK_CLASS}>
      {children}
    </Link>
  );
}
