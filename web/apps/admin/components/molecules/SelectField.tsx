// 고르는 칸(브라우저 기본 `<select>`). 디자인 시스템에 없는 부품이라 앱이 짓고(ADR 0026) 글 입력(`TextField`)과 같은 모양과 같은
// 치수로 맞춘다. 라벨은 `<label for>` 로 칸에 잇고, 칸 아래 한 줄이 도움말이나 오류다. 오류가 있으면 그 글이 도움말의 자리를
// 차지하고 칸은 `aria-invalid` 다.
import { Icon } from "@agent-os/ui";
import { useId } from "react";

interface SelectFieldProps {
  /** 칸 위에 늘 보이는 이름. `hideLabel` 이면 화면에서만 숨고 칸의 접근 이름은 이 글이다. */
  readonly label: string;
  /** 라벨을 화면에서만 숨긴다. 칸의 쓰임이 둘레 글로 뻔할 때만 쓴다(평가 세트의 판 고르기). */
  readonly hideLabel?: boolean;
  readonly value: string;
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
    /** 목록에 보이되 고를 수 없다(꺼진 모델). */
    readonly disabled?: boolean;
  }[];
  readonly onChange: (value: string) => void;
  /** 칸 전체를 고를 수 없다. 까닭은 도움말에 적는다. */
  readonly disabled?: boolean;
  readonly help?: string | null;
  /** 있으면 오류 상태이고 이 글이 도움말의 자리에 보인다. */
  readonly error?: string | null;
}

const CONTROL =
  "block h-control w-full min-w-0 rounded-m border px-3 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

/** 칸의 상태 색은 글 입력(`TextField`)과 같다. 쓸 수 없어도 라벨은 그대로 둔다(그림 start-states). 그때는 올림의 클래스도 두지 않는다. */
function stateClass({
  disabled,
  error,
}: {
  readonly disabled: boolean;
  readonly error: string | null;
}): string {
  if (disabled) {
    return "border-border bg-bg-disabled text-text-disabled";
  }
  return error === null
    ? "border-border-control bg-bg-raised text-text hover:border-text-muted"
    : "border-danger bg-bg-raised text-text";
}

export function SelectField({
  label,
  hideLabel = false,
  value,
  options,
  onChange,
  help = null,
  error = null,
  disabled = false,
}: SelectFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? help;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={id} className={hideLabel ? "sr-only" : "text-small font-medium text-text"}>
          {label}
        </label>
        <select
          id={id}
          value={value}
          disabled={disabled}
          aria-invalid={error === null ? undefined : true}
          aria-describedby={note === null ? undefined : noteId}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
          className={`${CONTROL} ${stateClass({ disabled, error })}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {note === null ? null : (
        <p
          id={noteId}
          className={`flex items-center gap-1 text-small ${error === null ? "text-text-muted" : "text-danger"}`}
        >
          {error === null ? null : <Icon name="circle-x" size="14" />}
          {note}
        </p>
      )}
    </div>
  );
}
