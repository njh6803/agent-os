// 글 안의 링크(목록의 이름, 알림 속의 이름). 이 앱의 화면으로만 간다.
import Link from "next/link";

export function TextLink({ href, children }: { readonly href: string; readonly children: string }) {
  return (
    <Link
      href={href}
      className="rounded-s text-accent hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      {children}
    </Link>
  );
}
