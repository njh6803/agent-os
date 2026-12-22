// 작은 그림 고르기(portal-admin 티켓 07, 완성 화면 `mk-site.dc.html`의 "작은 그림 고르기"). 라디오 묶음이고 카드 전체가 라디오 하나의
// 라벨이다. 고른 카드는 테두리를 강조색으로 칠하고 오른쪽 위에 체크 아이콘을 함께 둔다(색만으로 보이지 않는다). 카드 위에 위젯을 줄인 회색
// 도식 그림이, 그 아래에 이름(기본이면 흐린 "(기본)")과 흐린 한 줄 설명이 선다. 묶음 이름이 칸의 라벨이고 화살표 키로 고른다.
//
// 라디오는 눈에 보이지 않을 뿐 포커스를 받는다(`sr-only`). 포커스가 카드의 바깥 선에 나타나게 형제 선택(`peer`)으로 칠한다.
// 저장을 보내는 동안에는 값을 바꾸지 못하게 하되 `disabled` 로 막지 않는다(고른 라디오가 포커스를 잃는다).
import { Icon } from "@agent-os/ui";
import type { Choice } from "../../lib/site-form/choices";
import { ChangedMark } from "../atoms/ChangedMark";
import { ChoiceSketch, type SketchKind } from "../atoms/ChoiceSketch";

interface ChoiceCardsProps<Value extends string> {
  readonly field: string;
  readonly legend: string;
  readonly choices: readonly Choice<Value>[];
  readonly value: Value;
  readonly changed: boolean;
  readonly locked: boolean;
  readonly onChange: (value: Value) => void;
  /** 칸 위의 도움말. */
  readonly help?: string;
  /** 선택지마다 그리는 도식 그림. */
  readonly sketch: (value: Value) => SketchKind;
}

export function ChoiceCards<Value extends string>({
  field,
  legend,
  choices,
  value,
  changed,
  locked,
  onChange,
  help,
  sketch,
}: ChoiceCardsProps<Value>) {
  return (
    <fieldset data-field={field} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 p-0 text-small font-medium text-text">
        {legend}
        {changed ? <ChangedMark /> : null}
      </legend>
      {help === undefined ? null : <p className="text-small text-text-muted">{help}</p>}
      <div className="grid grid-cols-1 gap-3 @wide:grid-cols-3">
        {choices.map((choice) => (
          <label key={choice.value} className="relative flex cursor-pointer">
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
              className="peer sr-only"
            />
            <span className="flex w-full flex-col gap-1 rounded-m border-2 border-border bg-bg-raised p-3 hover:bg-bg-hover peer-checked:border-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring">
              <span className="mb-1 flex justify-center rounded-s bg-bg py-2">
                <ChoiceSketch kind={sketch(choice.value)} />
              </span>
              <span className="text-body font-medium">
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
            {value === choice.value ? (
              <span className="absolute top-2 right-2 flex text-accent">
                <Icon name="check" size="16" />
              </span>
            ) : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
