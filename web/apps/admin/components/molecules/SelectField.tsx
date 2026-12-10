// 고르는 칸(브라우저 기본 `<select>`). 디자인 시스템에 없는 부품이라 앱이 짓고(ADR 0026) 글 입력(`TextField`)과 같은 모양과 같은
// 치수로 맞춘다. 라벨은 `<label for>` 로 칸에 잇고, 칸 아래 한 줄이 도움말이나 오류다. 오류가 있으면 그 글이 도움말의 자리를
// 차지하고 칸은 `aria-invalid` 다.
import { Icon } from "@agent-os/ui";
import { useId } from "react";

interface SelectFieldProps {
  /** 칸 위에 늘 보이는 이름. */
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
  readonly help?: string | null;
  /** 있으면 오류 상태이고 이 글이 도움말의 자리에 보인다. */
  readonly error?: string | null;
}

const CONTROL =
  "block h-control w-full min-w-0 rounded-m border bg-bg-raised px-3 text-body text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export function SelectField({
  label,
  value,
  options,
  onChange,
  help = null,
  error = null,
}: SelectFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? help;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={id} className="text-small font-medium text-text">
          {label}
        </label>
        <select
          id={id}
          value={value}
          aria-invalid={error === null ? undefined : true}
          aria-describedby={note === null ? undefined : noteId}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
          className={`${CONTROL} ${error === null ? "border-border-control hover:border-text-muted" : "border-danger"}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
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
