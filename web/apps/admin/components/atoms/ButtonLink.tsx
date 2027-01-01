// 단추 모양의 링크(answer-eval 티켓 22). 다른 화면으로 옮기는 동작("판정 보기", "결과 보기")은 새 탭으로 열고 주소를 건넬 수
// 있어야 해서 링크다. 모양은 디자인 시스템의 `Button` 과 같게 두었다. 디자인 시스템에 링크 단추가 없어 `TextLink` 처럼 앱의
// atoms 에 둔다. `Button` 의 모양을 바꾸면 여기도 맞춘다.
import Link from "next/link";

type ButtonLinkVariant = "primary" | "secondary";

const VARIANT_CLASS = {
  primary:
    "border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active",
  secondary: "border-border bg-transparent text-text hover:bg-bg-hover active:bg-bg-active",
} satisfies Record<ButtonLinkVariant, string>;

interface ButtonLinkProps {
  readonly href: string;
  readonly variant?: ButtonLinkVariant;
  readonly children: string;
}

export function ButtonLink({ href, variant = "secondary", children }: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`inline-flex h-control items-center justify-center rounded-m border px-3 text-body font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${VARIANT_CLASS[variant]}`}
    >
      {children}
    </Link>
  );
}
