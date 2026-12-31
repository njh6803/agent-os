// 검사 결과의 글 하나(항목 표의 칸과 실행 패널의 "검사" 줄이 함께 쓴다). 색이 있는 글에는 아이콘이 함께 선다.
import { Icon } from "@agent-os/ui";
import type { CellText, Tone } from "./evaluationChecks";

const TONE_CLASS = {
  plain: "",
  muted: "text-text-muted",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
} as const satisfies Record<Tone, string>;

export function CheckMark({ cell }: { readonly cell: CellText }) {
  return (
    <span className={`flex items-center gap-1 ${TONE_CLASS[cell.tone]}`}>
      {cell.icon === null ? null : <Icon name={cell.icon} size="14" />}
      {cell.text}
    </span>
  );
}
