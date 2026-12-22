// 사이트 양식의 체크박스 하나(portal-admin 티켓 07, 밝기 스위치 숨기기·위젯 테스트 페이지에 담는다). 저장 단추를 눌러야 적용되는 값이라
// 스위치가 아니라 체크박스다. 저장을 보내는 동안에는 `disabled` 로 막지 않고(포커스를 잃는다) 바뀐 값을 알리지 않는다.
import { ChangedMark } from "../atoms/ChangedMark";

interface CheckFieldProps {
  readonly field: string;
  readonly label: string;
  readonly checked: boolean;
  readonly changed: boolean;
  readonly locked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly help?: string;
}

export function CheckField({
  field,
  label,
  checked,
  changed,
  locked,
  onChange,
  help,
}: CheckFieldProps) {
  return (
    <div data-field={field} className="flex min-w-0 flex-col gap-1">
      <label className="flex min-h-control cursor-pointer items-start gap-2 py-1 text-body">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => {
            if (!locked) {
              onChange(event.currentTarget.checked);
            }
          }}
          className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
        <span>
          {label}
          {changed ? <ChangedMark /> : null}
        </span>
      </label>
      {help === undefined ? null : <p className="pl-6 text-small text-text-muted">{help}</p>}
    </div>
  );
}
