// 비밀 값의 상태 한 줄(portal-login-admin 티켓 06·08, 명세 "비밀 값의 상태"). 목록의 칸과 항목 화면의 비밀 값 칸이 같은 글과 아이콘을
// 쓴다. 상태를 색만으로 보이지 않으려고 아이콘 모양과 글자를 함께 쓴다.
import { Icon, type IconName } from "@agent-os/ui";
import type { SecretState } from "../../lib/login-server-form/state";

const SECRET_STATE = {
  set: { label: "설정됨", icon: "circle-check", tone: "text-success" },
  must_reenter: { label: "다시 넣어야 함", icon: "triangle-alert", tone: "text-warning" },
  unknown: { label: "확인하지 못함", icon: "circle-minus", tone: "text-text-muted" },
} as const satisfies Record<
  SecretState,
  { readonly label: string; readonly icon: IconName; readonly tone: string }
>;

export function SecretStateMark({ state }: { readonly state: SecretState }) {
  const { label, icon, tone } = SECRET_STATE[state];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-flex ${tone}`}>
        <Icon name={icon} size="16" />
      </span>
      {label}
    </span>
  );
}
