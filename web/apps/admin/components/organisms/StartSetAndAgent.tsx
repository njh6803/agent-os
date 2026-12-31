// 평가 시작 창 1단계(answer-eval 티켓 19, 그림 start-1). 평가 세트와 판과 에이전트를 고른다. 이 셋이 바뀌면 읽을 것이
// 달라져, 고른 값은 창 밖의 pages 가 든다(`StartTarget`).
import type { EvaluationSet, EvaluationSetVersion } from "../../api/evaluations";
import { SelectField } from "../molecules/SelectField";
import type { AgentChoice } from "./startChoices";

/** 읽을 것을 정하는 고름. `version` 이 null 이면 최신 판이다. */
export interface StartTarget {
  readonly setId: string | null;
  readonly version: number | null;
  readonly agent: string | null;
}

export function StartSetAndAgent({
  sets,
  agents,
  target,
  versions,
  latestVersion,
  version,
  onTargetChange,
}: {
  readonly sets: readonly EvaluationSet[];
  readonly agents: readonly AgentChoice[];
  readonly target: StartTarget;
  readonly versions: EvaluationSetVersion["versions"];
  readonly latestVersion: number | null;
  /** 고른 판. 읽는 동안에는 undefined 다. */
  readonly version: EvaluationSetVersion | undefined;
  readonly onTargetChange: (target: StartTarget) => void;
}) {
  const count =
    version === undefined
      ? null
      : `항목 ${String(version.item_count)}개, 판정 기준 ${String(version.criterion_count)}개.`;
  const chosenVersion = target.version ?? version?.version;
  const chosenAgent = agents.find((one) => one.name === target.agent);
  return (
    <>
      <SelectField
        label="평가 세트"
        value={target.setId ?? ""}
        options={sets.map((set) => ({ value: set.id, label: set.name }))}
        onChange={(setId) => {
          onTargetChange({ ...target, setId, version: null });
        }}
      />
      <SelectField
        label="판"
        value={chosenVersion === undefined ? "" : String(chosenVersion)}
        options={versions.map((one) => ({
          value: String(one.version),
          label: `판 ${String(one.version)}${one.version === latestVersion ? "(최신)" : ""}`,
        }))}
        help={count}
        error={
          version !== undefined && version.item_count === 0
            ? "이 판에는 항목이 없어 평가할 수 없다."
            : null
        }
        onChange={(chosen) => {
          onTargetChange({ ...target, version: Number(chosen) });
        }}
      />
      <SelectField
        label="에이전트"
        value={chosenAgent?.name ?? ""}
        options={[
          // 고른 에이전트가 목록에서 사라지면 다른 것을 고른 것처럼 보이지 않게 빈 자리를 보인다
          ...(chosenAgent === undefined
            ? [{ value: "", label: "에이전트를 고른다", disabled: true }]
            : []),
          ...agents.map((one) => ({
            value: one.name,
            label: `${one.name} ${one.version}${one.enabled ? "" : " (꺼짐)"}`,
            disabled: !one.enabled,
          })),
        ]}
        onChange={(agent) => {
          onTargetChange({ ...target, agent });
        }}
      />
    </>
  );
}
