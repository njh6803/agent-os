// 글 안의 링크(목록의 이름, 알림 속의 이름, 도움말 문장 속의 링크). 이 앱의 화면으로만 간다. 둘레 글과 글꼴이 같은 문장 속에 놓으면
// 색만으로는 갈리지 않아(axe `link-in-text-block`) 밑줄을 긋는다.
import Link from "next/link";

const PLACEMENT_CLASS = {
  alone: "",
  sentence: "underline",
} satisfies Record<"alone" | "sentence", string>;

interface TextLinkProps {
  readonly href: string;
  /** 링크가 놓인 자리. 표의 칸처럼 홀로 서면 `alone`(기본), 글꼴이 같은 문장 속이면 `sentence` 다. */
  readonly placement?: keyof typeof PLACEMENT_CLASS;
  readonly children: string;
}

export function TextLink({ href, placement = "alone", children }: TextLinkProps) {
  return (
    <Link
      href={href}
      className={`rounded-s text-accent hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${PLACEMENT_CLASS[placement]}`}
    >
      {children}
    </Link>
  );
}
