// 좁은 폭의 카드에서 이름과 값의 줄들. `CardFields` 안에 `CardField` 를 줄마다 둔다.
import type { ReactNode } from "react";

export function CardFields({ children }: { readonly children: ReactNode }) {
  return <dl className="table w-fit border-separate border-spacing-y-1">{children}</dl>;
}

export function CardField({
  term,
  children,
}: {
  readonly term: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="table-row">
      <dt className="table-cell pr-3 text-small whitespace-nowrap text-text-muted">{term}</dt>
      <dd className="table-cell text-table wrap-anywhere">{children}</dd>
    </div>
  );
}
