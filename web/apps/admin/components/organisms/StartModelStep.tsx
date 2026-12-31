// 평가 시작 창 2단계(answer-eval 티켓 19, 그림 start-steps, 명세 "판정 모델을 부르는 법"). 모델과 판정 모델을 고르고
// 모델카드를 적는다. 고른 값은 창이 든다.
import { TextField } from "@agent-os/ui";
import { SelectField } from "../molecules/SelectField";
import type { ModelChoice } from "./startChoices";

const MODEL_CARD_LENGTH = 200;

/** 모델카드에 적는 칸. 빈 글은 적지 않은 것이다. */
export interface CardFields {
  readonly license: string;
  readonly quantization: string;
  readonly gpu: string;
}

function modelOptions(models: readonly ModelChoice[], placeholder: string) {
  return [
    { value: "", label: placeholder, disabled: true },
    ...models.map((one) => ({
      value: one.name,
      label: one.enabled ? one.name : `${one.name} (꺼짐)`,
      disabled: !one.enabled,
    })),
  ];
}

export function StartModelStep({
  models,
  fixedModel,
  model,
  onModelChange,
  criterionCount,
  judge,
  onJudgeChange,
  card,
  onCardChange,
}: {
  readonly models: readonly ModelChoice[];
  /** 에이전트의 매니페스트가 정한 모델. 없으면 null 이고 그때 고른다. */
  readonly fixedModel: string | null;
  readonly model: string;
  readonly onModelChange: (model: string) => void;
  /** 판정 기준이 든 항목의 수. 판정 기준이 없는 세트면 null 이다. */
  readonly criterionCount: number | null;
  readonly judge: string;
  readonly onJudgeChange: (judge: string) => void;
  readonly card: CardFields;
  readonly onCardChange: (card: CardFields) => void;
}) {
  return (
    <>
      {fixedModel === null ? (
        <SelectField
          label="모델"
          value={model}
          options={modelOptions(models, "모델을 고른다")}
          help="이 평가에서만 쓴다. 에이전트의 설정은 바뀌지 않는다."
          onChange={onModelChange}
        />
      ) : (
        <SelectField
          label="모델"
          value={fixedModel}
          options={[{ value: fixedModel, label: fixedModel }]}
          disabled
          help={`이 에이전트의 매니페스트가 모델을 ${fixedModel}로 정해 고를 수 없다.`}
          onChange={onModelChange}
        />
      )}
      {criterionCount === null ? (
        <div className="flex flex-col gap-1">
          <span className="text-small font-medium text-text">판정 모델</span>
          <p className="text-body text-text-muted">
            이 세트에는 판정 기준이 없어 판정 모델을 쓰지 않는다.
          </p>
        </div>
      ) : (
        <SelectField
          label="판정 모델"
          value={judge}
          options={modelOptions(models, "판정 모델을 고른다")}
          help={`항목 ${String(criterionCount)}개의 답을 판정한다. 사람이 나중에 고칠 수 있다.`}
          onChange={onJudgeChange}
        />
      )}
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-border p-0 pt-4">
        <legend className="float-left p-0 text-body font-medium">모델카드</legend>
        <p className="clear-both text-small text-text-muted">
          평가 보고서에 그대로 적는다. 비워도 된다.
        </p>
        <TextField
          label="라이선스"
          name="license"
          autoComplete="off"
          maxLength={MODEL_CARD_LENGTH}
          value={card.license}
          onChange={(license) => {
            onCardChange({ ...card, license });
          }}
        />
        <TextField
          label="양자화"
          name="quantization"
          autoComplete="off"
          maxLength={MODEL_CARD_LENGTH}
          value={card.quantization}
          onChange={(quantization) => {
            onCardChange({ ...card, quantization });
          }}
        />
        <TextField
          label="GPU 등급"
          name="gpu"
          autoComplete="off"
          maxLength={MODEL_CARD_LENGTH}
          value={card.gpu}
          onChange={(gpu) => {
            onCardChange({ ...card, gpu });
          }}
        />
      </fieldset>
    </>
  );
}
