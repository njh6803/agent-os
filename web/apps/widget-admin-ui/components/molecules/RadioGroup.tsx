// 사이트 양식의 라디오 묶음(portal-admin 티켓 07, 색 테마·처음 밝기·로그아웃을 부르는 방법·신원 확인 방식). 묶음 이름이 칸의 라벨이고
// 브라우저 기본 라디오라 화살표 키로 고른다. 저장 단추를 눌러야 적용되는 값이라 스위치가 아니라 라디오와 체크박스다.
//
// 저장을 보내는 동안 값을 바꾸지 못하게 하되 `disabled` 로 막지 않는다. 고른 라디오가 `disabled` 가 되면 포커스를 잃기 때문이다.
// 막는 것은 양식의 상태(`state.ts` 의 `saving`)가 한다. 이 부품은 `locked` 인 동안 바뀌었다는 알림을 보내지 않고 고른 값을 그대로 둔다.
import { Icon } from "@agent-os/ui";
import { Fragment, type ReactNode } from "react";
import type { Choice } from "../../lib/site-form/choices";
import { ChangedMark } from "../atoms/ChangedMark";

interface RadioGroupProps<Value extends string> {
  /** 칸의 이름. 라디오 묶음의 `name` 이고 거절된 칸에 포커스를 줄 때 찾는 표지다. */
  readonly field: string;
  readonly legend: string;
  readonly choices: readonly Choice<Value>[];
  /** 고른 값. 고른 것이 없으면 null 이다. */
  readonly value: Value | null;
  readonly changed: boolean;
  readonly locked: boolean;
  readonly onChange: (value: Value) => void;
  readonly help?: string;
  /** 있으면 오류 상태이고 이 글이 선택지 아래에 보인다. 묶음(`fieldset`, 역할 `group`)에는 `aria-invalid` 를 달 수 없어 글을 설명으로만 잇는다. */
  readonly error?: string | null;
  /** 선택지 앞의 작은 견본(색 테마의 색 점). */
  readonly sample?: (value: Value) => ReactNode;
  /** 선택지 바로 아래에 이어 붙일 것(정한 시간 동안을 고를 때의 분 입력). */
  readonly after?: (value: Value) => ReactNode;
}

export function RadioGroup<Value extends string>({
  field,
  legend,
  choices,
  value,
  changed,
  locked,
  onChange,
  help,
  error = null,
  sample,
  after,
}: RadioGroupProps<Value>) {
  const described = choices.some((choice) => choice.description !== undefined);
  const errorId = `${field}-error`;
  return (
    <fieldset
      data-field={field}
      aria-describedby={error === null ? undefined : errorId}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="mb-2 p-0 text-small font-medium text-text">
        {legend}
        {changed ? <ChangedMark /> : null}
      </legend>
      {help === undefined ? null : <p className="text-small text-text-muted">{help}</p>}
      <div className={described ? "flex flex-col gap-1" : "flex flex-wrap gap-x-6"}>
        {choices.map((choice) => (
          <Fragment key={choice.value}>
            <label className="flex min-h-control cursor-pointer items-start gap-2 py-1 text-body">
              <input
                type="radio"
                name={field}
                value={choice.value}
                checked={value === choice.value}
                onChange={() => {
                  if (!locked) {
                    onChange(choice.value);
                  }
                }}
                className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              />
              {sample === undefined ? null : sample(choice.value)}
              <span className="flex flex-col">
                <span>
                  {choice.name}
                  {choice.isDefault === true ? (
                    <>
                      {" "}
                      <span className="inline-block font-regular text-text-muted">(기본)</span>
                    </>
                  ) : null}
                </span>
                {choice.description === undefined ? null : (
                  <span className="text-small text-text-muted">{choice.description}</span>
                )}
              </span>
            </label>
            {after === undefined ? null : after(choice.value)}
          </Fragment>
        ))}
      </div>
      {error === null ? null : (
        <p id={errorId} className="flex items-center gap-1 text-small text-danger">
          <Icon name="circle-x" size="14" />
          {error}
        </p>
      )}
    </fieldset>
  );
}
