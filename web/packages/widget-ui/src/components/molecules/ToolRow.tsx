// 도구 줄 하나(화면 디자인 mk-conversation). 아이콘, 고정폭 도구 이름, 성공·실패 글자다. 성공과 실패는 아이콘 모양과
// 글자로 함께 가르고 색만으로 가르지 않는다. 아이콘은 글자 옆이라 화면 읽기 프로그램에서 숨는다. 도는 중에 끊은 도구는
// 다른 아이콘을 쓰고 "부르던 중에 멈춤"은 화면 읽기 프로그램만 읽는다(answer-streaming 명세).
import { Icon, type IconName } from "@agent-os/ui";
import type { ToolStep } from "../../lib/conversation";

export interface ToolRowProps {
  /** 고치거나 줄이지 않고 그대로 보인다. */
  readonly tool: string;
  readonly state: ToolStep["state"];
}

const STATES = {
  ok: { icon: "circle-check", color: "text-success", label: "성공", shown: true },
  failed: { icon: "circle-x", color: "text-danger", label: "실패", shown: true },
  cut: { icon: "circle-minus", color: "text-text-muted", label: "부르던 중에 멈춤", shown: false },
} satisfies Record<
  ToolStep["state"],
  {
    readonly icon: IconName;
    readonly color: string;
    readonly label: string;
    readonly shown: boolean;
  }
>;

export function ToolRow({ tool, state }: ToolRowProps) {
  const { icon, color, label, shown } = STATES[state];
  return (
    <li className="flex items-center gap-2 text-small text-text-muted">
      <span className={`flex ${color}`}>
        <Icon name={icon} size="14" />
      </span>
      <span className="font-mono font-medium wrap-anywhere text-text">{tool}</span>
      <span className={shown ? "shrink-0" : "sr-only"}>{label}</span>
    </li>
  );
}
