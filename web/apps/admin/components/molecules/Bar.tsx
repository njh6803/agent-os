// 비율이나 수를 길이로 보이는 막대(answer-eval 명세 "화면"의 "막대"). 관리 화면 안의 부품이고 디자인 시스템에 올리지 않는다.
// 숫자는 막대 옆에 글자로 함께 적으므로 막대는 화면 읽기 프로그램에서 숨긴다.

interface BarProps {
  /** 0부터 `max`까지. */
  readonly value: number;
  /** 막대가 가득 차는 값. 0이면 비어 있다. */
  readonly max: number;
  /** 두 값을 한 자리에 견줄 때 둘째 값은 테두리 막대다(그림 compare). 기본은 채운 막대다. */
  readonly kind?: "filled" | "outline";
}

const FILL = {
  filled: "bg-text-muted",
  outline: "box-border border border-text-muted",
} satisfies Record<"filled" | "outline", string>;

export function Bar({ value, max, kind = "filled" }: BarProps) {
  const filled = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <span aria-hidden="true" className="block h-progress overflow-hidden rounded-full bg-bg-active">
      <span className={`block h-progress ${FILL[kind]}`} style={{ width: `${String(filled)}%` }} />
    </span>
  );
}
