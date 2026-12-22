// 예시 질문 칸(portal-admin 티켓 07). 줄마다 한 줄 입력과 지우기 단추가 서고, 아래에 "예시 질문 더하기"가 선다. 넷이 차면 그 단추는
// 쓸 수 없는 상태가 된다. 빈 줄은 저장할 때 서버가 뺀다. 목록 전체가 바뀐 칸 하나다.
//
// 저장을 보내는 동안(`locked`)에는 줄의 글이 읽기 전용이고 더하기와 지우기가 아무것도 하지 않는다. 단추를 `disabled` 로 막지 않는 까닭은
// 포커스가 있던 단추가 포커스를 잃기 때문이다(`SiteTextField` 와 같다).
import { Button, IconButton, TextField } from "@agent-os/ui";
import { ChangedMark } from "../atoms/ChangedMark";

interface ExampleQuestionsFieldProps {
  readonly field: string;
  readonly label: string;
  readonly values: readonly string[];
  readonly max: number;
  readonly changed: boolean;
  readonly locked: boolean;
  readonly onChange: (values: readonly string[]) => void;
  readonly help: string;
  /** 줄마다의 오류. 키는 0부터 센 줄의 순번이다. */
  readonly errors?: ReadonlyMap<number, string>;
}

export function ExampleQuestionsField({
  field,
  label,
  values,
  max,
  changed,
  locked,
  onChange,
  help,
  errors,
}: ExampleQuestionsFieldProps) {
  const full = values.length >= max;
  return (
    <fieldset data-field={field} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 p-0 text-small font-medium text-text">
        {label}
        {changed ? <ChangedMark /> : null}
      </legend>
      {values.map((value, at) => (
        // 줄은 차례가 곧 이름이라 차례를 열쇠로 쓴다. 지우면 뒤 줄이 앞으로 당겨지고 입력은 값으로 채워진다.
        <div key={at} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              id={`${field}-${String(at)}`}
              label={`예시 질문 ${String(at + 1)}`}
              hideLabel
              value={value}
              error={errors?.get(at) ?? null}
              readOnly={locked}
              onChange={(next) => {
                onChange(values.map((old, index) => (index === at ? next : old)));
              }}
            />
          </div>
          <IconButton
            icon="x"
            label={`예시 질문 ${String(at + 1)} 지우기`}
            onClick={() => {
              if (!locked) {
                onChange(values.filter((_, index) => index !== at));
              }
            }}
          />
        </div>
      ))}
      <div>
        <Button
          variant="secondary"
          disabled={full}
          onClick={() => {
            if (!locked) {
              onChange([...values, ""]);
            }
          }}
        >
          예시 질문 더하기
        </Button>
      </div>
      <p className="text-small text-text-muted">{help}</p>
    </fieldset>
  );
}
