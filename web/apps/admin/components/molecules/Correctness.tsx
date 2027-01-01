// 답 하나의 맞음·틀림·판정 없음(answer-eval 티켓 22). 색만으로 말하지 않게 아이콘과 글자를 함께 둔다.
import { Icon, type IconName } from "@agent-os/ui";

type Face = "correct" | "wrong" | "unjudged";

const FACE = {
  correct: { text: "맞음", icon: "check", className: "text-success" },
  wrong: { text: "틀림", icon: "x", className: "text-danger" },
  unjudged: { text: "판정 없음", icon: null, className: "text-text-muted" },
} as const satisfies Record<
  Face,
  { readonly text: string; readonly icon: IconName | null; readonly className: string }
>;

/** `correct` 가 null 이면 판정이 없는 것이다. */
export function Correctness({ correct }: { readonly correct: boolean | null }) {
  const face = FACE[correct === null ? "unjudged" : correct ? "correct" : "wrong"];
  return (
    <span className={`flex items-center gap-1 whitespace-nowrap ${face.className}`}>
      {face.icon === null ? null : <Icon name={face.icon} size="14" />}
      {face.text}
    </span>
  );
}
