// 평가 시작 창(answer-eval 티켓 19, 명세 "시작 창이 알리는 것"·"미리 승인"·"판정 모델을 부르는 법", 그림 start-1,
// start-steps, start-states). 네 단계로 고른다. 평가 세트와 에이전트, 모델과 판정 모델과 모델카드, 반복 횟수와 미리 승인할
// 도구, 마지막이 확인이다.
//
// 읽을 것이 걸린 고름(세트, 판, 에이전트)은 pages 가 들고(`target`), 나머지는 창이 든다. 그 셋이 바뀌면 pages 가 다시
// 읽는다. 어느 읽기든 실패하면 옛 값을 믿지 않고 실패만 보이며 다음으로 가지 못한다(`.claude/rules/web-admin.md`). 서버가
// 시작을 막으면 그 글이 창 위에 서고 고른 것은 남는다.
import { Button, Icon, Progress, TextField } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";
import type {
  ApprovedTool,
  EvaluationAgent,
  EvaluationSet,
  EvaluationSetVersion,
  EvaluationStart,
} from "../../api/evaluations";
import { describeFailure, RequestFailure } from "../../api/failure";
import type { PluginRow } from "../../api/plugins";
import { AfterDelay } from "../atoms/AfterDelay";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";
import { SelectField } from "../molecules/SelectField";
import type { EvaluationPermissions } from "./permissions";
import { agentsOf, type AgentChoice, type ModelChoice, modelsOf } from "./startChoices";
import { StartConfirm, type StartSummary } from "./StartConfirm";
import { StartToolsField, toolKey, type ToolRow } from "./StartToolsField";

const STEPS = ["세트와 에이전트", "모델", "돌리는 법", "확인"] as const;
const LAST_STEP = STEPS.length;
/** 반복 횟수는 1에서 5까지다(명세, 서버의 상한). */
const ROUNDS = /^[1-5]$/;
const MODEL_CARD_LENGTH = 200;

/** 읽을 것을 정하는 고름. `version` 이 null 이면 최신 판이다. */
export interface StartTarget {
  readonly setId: string | null;
  readonly version: number | null;
  readonly agent: string | null;
}

/** 창이 고를 것. `ahead` 는 이 평가 앞에서 돌거나 기다리는 평가의 수다. */
export interface StartChoices {
  readonly sets: readonly EvaluationSet[];
  readonly plugins: readonly PluginRow[];
  readonly ahead: number;
  readonly workerRunning: boolean;
}

/** 읽기 하나의 결과. */
interface Lookup<T> {
  readonly data: T | undefined;
  readonly error: unknown;
}

/** 모델카드에 적는 칸. 빈 글은 적지 않은 것이다. */
export interface CardFields {
  readonly license: string;
  readonly quantization: string;
  readonly gpu: string;
}

export interface ToolChoice {
  /** 고른 도구의 열쇠(`toolKey`). */
  readonly checked: readonly string[];
  /** 직접 적어 더한 도구. */
  readonly added: readonly ApprovedTool[];
}

const EMPTY_CARD: CardFields = { license: "", quantization: "", gpu: "" };
const NO_TOOLS: ToolChoice = { checked: [], added: [] };

interface StartEvaluationDialogProps {
  readonly choices: Lookup<StartChoices>;
  readonly target: StartTarget;
  readonly onTargetChange: (target: StartTarget) => void;
  /** `target` 의 세트와 판. 다른 판의 답이 남아 있을 수 있어 `id` 와 `version` 을 맞춰 본다. */
  readonly setVersion: Lookup<EvaluationSetVersion>;
  /** `target` 의 에이전트의 연결과 도구. */
  readonly agentInfo: Lookup<EvaluationAgent>;
  readonly permissions: EvaluationPermissions;
  /** 시작을 보낸다. 서버가 막으면 던진다. */
  readonly onStart: (body: EvaluationStart) => Promise<void>;
  readonly onClose: () => void;
  /** 그 단계와 고른 것을 채운 채 그린다. 사진에 남기려는 스토리가 args 로 준다. 화면(pages)은 쓰지 않는다. */
  readonly preview?: {
    readonly step?: number;
    readonly model?: string;
    readonly judge?: string;
    readonly card?: CardFields;
    readonly tools?: ToolChoice;
  };
}

export function StartEvaluationDialog({
  choices,
  target,
  onTargetChange,
  setVersion,
  agentInfo,
  permissions,
  onStart,
  onClose,
  preview,
}: StartEvaluationDialogProps) {
  const [step, setStep] = useState(preview?.step ?? 1);
  const [model, setModel] = useState(preview?.model ?? "");
  const [judge, setJudge] = useState(preview?.judge ?? "");
  const [card, setCard] = useState(preview?.card ?? EMPTY_CARD);
  const [roundsText, setRoundsText] = useState("1");
  const [tools, setTools] = useState(preview?.tools ?? NO_TOOLS);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const body = useStepFocus(step);

  const error: unknown = choices.error ?? setVersion.error ?? agentInfo.error;
  const agents = choices.data === undefined ? [] : agentsOf(choices.data.plugins);
  const models = choices.data === undefined ? [] : modelsOf(choices.data.plugins);
  const agent = agents.find((one) => one.name === target.agent);
  const found = setVersion.data?.id === target.setId ? setVersion.data : undefined;
  const version =
    found !== undefined && found.version === (target.version ?? found.latest_version)
      ? found
      : undefined;
  const judged = version !== undefined && version.criterion_count > 0;
  const fixedModel = agent?.model ?? null;
  const chosenModel = fixedModel ?? model;
  const rounds = ROUNDS.test(roundsText) ? Number(roundsText) : null;

  const rows: readonly ToolRow[] = rowsOf(agentInfo.data, tools.added);
  const checked = new Set(tools.checked);
  const approved: readonly ApprovedTool[] = permissions.decideApprovals
    ? rows
        .filter((row) => !row.blocked && checked.has(toolKey(row)))
        .map(({ server, tool }) => ({ server, tool }))
    : [];

  const pickable = (name: string) => models.some((one) => one.name === name && one.enabled);
  const stepDone = [
    version !== undefined && version.item_count > 0 && agent !== undefined && agent.enabled,
    (fixedModel !== null || pickable(model)) && (!judged || pickable(judge)),
    rounds !== null && agentInfo.data !== undefined,
  ];
  /** 그 단계까지 다 골랐는가. 읽기가 실패하면 어느 단계도 넘지 못한다. */
  const readyThrough = (last: number) =>
    error === undefined && choices.data !== undefined && stepDone.slice(0, last).every(Boolean);

  const summary: StartSummary | null =
    version === undefined || agent === undefined || rounds === null
      ? null
      : {
          setName: version.name,
          version: version.version,
          agent: agent.name,
          agentVersion: agent.version,
          model: chosenModel,
          judge: judged ? judge : null,
          card: [card.license, card.quantization, card.gpu]
            .map((value) => value.trim())
            .filter((value) => value !== ""),
          rounds,
          tools: approved,
          itemCount: version.item_count,
          criterionCount: version.criterion_count,
          hasReading: version.has_reading,
        };

  /**
   * 확인 단계에서는 그사이 꺼진 것이 있어도 단추를 죽이지 않는다. 서버가 까닭을 담아 막는다. 그 앞 단계에서는 그 단계까지
   * 다 골라야 넘어간다.
   */
  const canContinue =
    step < LAST_STEP
      ? readyThrough(step)
      : error === undefined && choices.data !== undefined && summary !== null;

  async function send(request: EvaluationStart): Promise<void> {
    if (pending) {
      return;
    }
    setPending(true);
    setFailure(null);
    try {
      await onStart(request);
    } catch (cause) {
      setFailure(cause);
      setPending(false);
      return;
    }
    onClose();
  }

  function submit(): void {
    if (!canContinue) {
      return;
    }
    if (step < LAST_STEP) {
      setStep(step + 1);
      return;
    }
    if (version === undefined || agent === undefined || rounds === null) {
      return;
    }
    void send({
      set_id: version.id,
      version: version.version,
      agent: agent.name,
      model: agent.model === null ? model : null,
      judge_model: judged ? judge : null,
      rounds,
      approved_tools: [...approved],
      model_card: {
        license: card.license.trim() || null,
        quantization: card.quantization.trim() || null,
        gpu: card.gpu.trim() || null,
      },
    });
  }

  function content() {
    if (error !== undefined) {
      return <FailureAlert title="고를 것을 읽지 못했다" {...describeFailure(error)} />;
    }
    if (choices.data === undefined) {
      return (
        <AfterDelay>
          <Progress label="고를 것을 불러오는 중" />
        </AfterDelay>
      );
    }
    switch (step) {
      case 1:
        return (
          <SetAndAgent
            sets={choices.data.sets}
            agents={agents}
            target={target}
            versions={found?.versions ?? []}
            latestVersion={found?.latest_version ?? null}
            version={version}
            onTargetChange={(next) => {
              if (next.agent !== target.agent) {
                setTools(NO_TOOLS);
              }
              onTargetChange(next);
            }}
          />
        );
      case 2:
        return (
          <ModelStep
            models={models}
            fixedModel={fixedModel}
            model={model}
            onModelChange={setModel}
            criterionCount={judged ? version.criterion_count : null}
            judge={judge}
            onJudgeChange={setJudge}
            card={card}
            onCardChange={setCard}
          />
        );
      case 3:
        return (
          <>
            <TextField
              label="반복 횟수"
              name="rounds"
              autoComplete="off"
              inputMode="numeric"
              value={roundsText}
              help="2 이상이면 같은 질문에 같은 결과가 나오는지도 잰다."
              error={rounds === null ? "1에서 5까지의 정수로 적는다." : null}
              onChange={setRoundsText}
            />
            <StartToolsField
              rows={rows}
              checked={checked}
              servers={agentInfo.data?.servers ?? []}
              canDecide={permissions.decideApprovals}
              onToggle={(key) => {
                setTools(toggled(tools, key));
              }}
              onAdd={(added) => {
                setTools(withAdded(tools, rows, added));
              }}
            />
          </>
        );
      default:
        return summary === null ? null : (
          <StartConfirm
            summary={summary}
            models={models}
            ahead={choices.data.ahead}
            workerRunning={choices.data.workerRunning}
            busy={pending}
            onEdit={setStep}
          />
        );
    }
  }

  const failureText = failure === null ? null : failureTextOf(failure);
  return (
    <Dialog title="평가 시작" onClose={onClose} busy={pending}>
      <Steps current={step} />
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {failureText === null ? null : (
          <FailureAlert
            title="평가를 시작하지 못했다"
            message={failureText.message}
            requestId={failureText.requestId}
          />
        )}
        <div ref={body} tabIndex={-1} className="flex flex-col gap-4 focus:outline-none">
          {content()}
        </div>
        <div className="flex justify-end gap-2">
          {step === 1 ? (
            <Button key="cancel" variant="secondary" onClick={onClose}>
              취소
            </Button>
          ) : (
            <Button
              key="back"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setStep(step - 1);
              }}
            >
              이전
            </Button>
          )}
          {/* 단추의 key 를 갈라 '다음'의 DOM 단추를 '평가 시작'으로 다시 쓰지 않는다. 단계가 바뀌면 포커스는 내용으로 간다. */}
          {step < LAST_STEP ? (
            <Button key="next" type="submit" disabled={!canContinue}>
              다음
            </Button>
          ) : (
            <Button key="start" type="submit" loading={pending} disabled={!canContinue && !pending}>
              평가 시작
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

/** 단계가 바뀌면 그 단계의 내용으로 포커스를 옮긴다. 처음 여는 때는 창이 정한다(`Dialog`). */
function useStepFocus(step: number) {
  const body = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) {
      shown.current = step;
      body.current?.focus();
    }
  }, [step]);
  return body;
}

/** 서버의 형식 오류(422)는 봉투의 글이 뭉뚱그려 있어, 까닭을 든 위반의 글을 보인다. */
function failureTextOf(cause: unknown): {
  readonly message: string;
  readonly requestId: string | null;
} {
  const text = describeFailure(cause);
  const violations = cause instanceof RequestFailure ? (cause.envelope?.violations ?? []) : [];
  return violations.length === 0
    ? text
    : { ...text, message: violations.map((one) => one.message).join(" ") };
}

/** 이름이 적힌 도구 뒤에 직접 적은 도구를 둔다. 이미 적힌 것은 두 번 두지 않는다. */
function rowsOf(
  agent: EvaluationAgent | undefined,
  added: readonly ApprovedTool[],
): readonly ToolRow[] {
  const listed = agent?.tools ?? [];
  const keys = new Set(listed.map(toolKey));
  return [
    ...listed,
    ...added.filter((one) => !keys.has(toolKey(one))).map((one) => ({ ...one, blocked: false })),
  ];
}

function toggled(tools: ToolChoice, key: string): ToolChoice {
  return {
    ...tools,
    checked: tools.checked.includes(key)
      ? tools.checked.filter((one) => one !== key)
      : [...tools.checked, key],
  };
}

function withAdded(tools: ToolChoice, rows: readonly ToolRow[], tool: ApprovedTool): ToolChoice {
  const key = toolKey(tool);
  return {
    checked: tools.checked.includes(key) ? tools.checked : [...tools.checked, key],
    added: rows.some((row) => toolKey(row) === key) ? tools.added : [...tools.added, tool],
  };
}

function Steps({ current }: { readonly current: number }) {
  return (
    <ol aria-label="단계" className="m-0 flex list-none flex-wrap gap-4 p-0 text-small">
      {STEPS.map((name, index) => {
        const number = index + 1;
        if (number < current) {
          return (
            <li key={name} className="flex items-center gap-1 text-text-muted">
              <Icon name="check" size="14" />
              {name}
            </li>
          );
        }
        return number === current ? (
          <li key={name} aria-current="step" className="font-semibold">
            {number} {name}
          </li>
        ) : (
          <li key={name} className="text-text-muted">
            {number} {name}
          </li>
        );
      })}
    </ol>
  );
}

function SetAndAgent({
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

function ModelStep({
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
