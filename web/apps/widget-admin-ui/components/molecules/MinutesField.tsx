// 유지하는 시간(분)을 넣는 좁은 칸(portal-login-admin 티켓 07, 완성 화면 `mk-item-more.dc.html`). "정한 시간 동안" 라디오 아래에 들여 서고,
// 칸 뒤에 "분"과 도움말(거절되면 그 자리의 오류)이 한 줄로 선다. 디자인 시스템의 글 입력(`TextField`)은 자리를 꽉 채우고 도움말을
// 칸 아래에 두어 그림의 한 줄이 되지 않으므로, 같은 토큰의 클래스로 입력을 직접 그린다. 저장을 보내는 동안에는 읽기 전용이다.
import { Icon } from "@agent-os/ui";
import { useId } from "react";

interface MinutesFieldProps {
  readonly value: string;
  readonly locked: boolean;
  /** 지금 값이 몇 시간인지와 상한을 말한다. */
  readonly help: string;
  readonly error: string | null;
  readonly onChange: (value: string) => void;
}

export function MinutesField({ value, locked, help, error, onChange }: MinutesFieldProps) {
  const noteId = useId();
  return (
    <div className="flex flex-wrap items-center gap-2 py-1 pl-6">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label="유지하는 시간(분)"
        aria-invalid={error === null ? undefined : true}
        aria-describedby={noteId}
        data-field="session_minutes"
        readOnly={locked}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        className={`h-control w-cell-min rounded-m border bg-bg-raised px-3 font-mono text-mono text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${error === null ? "border-border-control hover:border-text-muted" : "border-danger"}`}
      />
      <span className="text-body">분</span>
      <span
        id={noteId}
        className={`flex items-center gap-1 text-small ${error === null ? "text-text-muted" : "text-danger"}`}
      >
        {error === null ? null : <Icon name="circle-x" size="14" />}
        {error ?? help}
      </span>
    </div>
  );
}
