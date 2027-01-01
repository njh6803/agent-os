// 결과 화면의 조건과 모델카드 탭(answer-eval 티켓 20, 그림 run-cond). 시작할 때 고른 것, 이 제품이 알 수 없는 것, 모델카드의
// 값, 판정 모델에 실제로 준 지시문이다. 지시문은 눌러야 보이고, 보일 때는 받은 글을 그대로 보인다.
//
// 그림은 "이 판에는 지시문이 비어 있어 제품에 든 기본 지시문을 썼다"고 적지만, 평가의 응답은 세트의 지시문이 비었는지를
// 말하지 않아 그 글을 적지 않는다.
import { Button } from "@agent-os/ui";
import { type ReactNode, useId, useState } from "react";
import type { EvaluationDetail } from "../../api/evaluations";
import { CodeBlock } from "../atoms/CodeBlock";
import { agentWithVersion } from "./evaluationText";

const HEADING = "text-body font-semibold";
const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 text-left align-middle wrap-anywhere";

/** 이 제품이 알 수 없는 것(명세 "도는 동안 바뀐 설정"). 보고서의 조건 표와 같은 글이다. */
const UNKNOWABLE = "에이전트의 코드와 문서 검색 서버의 문서가 바뀐 것은 이 제품이 알 수 없다";

interface Fact {
  readonly name: string;
  readonly value: ReactNode;
}

function mono(text: string) {
  return <span className="font-mono text-mono">{text}</span>;
}

function Facts({
  title,
  head,
  note,
  facts,
}: {
  readonly title: string;
  readonly head: string;
  readonly note: string | null;
  readonly facts: readonly Fact[];
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className={HEADING}>{title}</h2>
      {note === null ? null : <p className="text-small text-text-muted">{note}</p>}
      <table className="w-full table-fixed border-collapse text-table">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL} style={{ width: "34%" }}>
              {head}
            </th>
            <th scope="col" className={HEAD_CELL}>
              값
            </th>
          </tr>
        </thead>
        <tbody>
          {facts.map((fact) => (
            <tr key={fact.name}>
              <th scope="row" className={`${CELL} font-regular`}>
                {fact.name}
              </th>
              <td className={CELL}>{fact.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function chosen(detail: EvaluationDetail): readonly Fact[] {
  const { conditions } = detail;
  const judge =
    detail.judge_model === null
      ? "없음"
      : mono(
          conditions.judge_model_id === null
            ? detail.judge_model
            : `${detail.judge_model} (${conditions.judge_model_id})`,
        );
  const approved = conditions.approved_tools.map((tool) => `${tool.server}:${tool.tool}`);
  const last: Fact[] =
    detail.last_run_by === detail.started_by
      ? []
      : [{ name: "마지막으로 돌린 계정", value: detail.last_run_by }];
  return [
    { name: "평가 세트", value: `${detail.set_name} 판 ${String(detail.version)}` },
    { name: "에이전트", value: mono(agentWithVersion(detail)) },
    { name: "모델", value: mono(detail.model) },
    { name: "모델의 model_id", value: mono(conditions.model_id ?? "") },
    { name: "판정 모델", value: judge },
    { name: "반복 횟수", value: `${String(detail.rounds)}회` },
    {
      name: "미리 승인한 도구",
      value: approved.length === 0 ? "없음" : mono(approved.join(", ")),
    },
    { name: "시작한 계정", value: detail.started_by },
    ...last,
    { name: "agent-os 판", value: mono(conditions.agent_os_version ?? "") },
    { name: "알 수 없는 것", value: UNKNOWABLE },
  ];
}

function card(detail: EvaluationDetail): readonly Fact[] {
  const { model_card: written } = detail.conditions;
  const values: readonly (readonly [string, string | null])[] = [
    ["라이선스", written.license ?? null],
    ["양자화", written.quantization ?? null],
    ["GPU 등급", written.gpu ?? null],
  ];
  return [
    { name: "모델", value: mono(detail.model) },
    ...values.map(([name, value]) => ({
      name,
      value: value === null ? <span className="text-text-muted">적지 않음</span> : value,
    })),
  ];
}

function Instructions({
  text,
  initiallyShown,
}: {
  readonly text: string | null;
  readonly initiallyShown: boolean;
}) {
  const [shown, setShown] = useState(initiallyShown);
  const textId = useId();
  return (
    <section className="flex min-w-0 flex-col items-start gap-2">
      <h2 className={HEADING}>판정 지시문</h2>
      {text === null ? (
        <p className="text-body text-text-muted">
          판정 모델을 쓰지 않았다. 판정 기준이 붙은 항목이 없다.
        </p>
      ) : (
        <>
          <p className="text-body text-text-muted">판정 모델에 실제로 준 지시문 전체다.</p>
          <Button
            variant="secondary"
            aria-expanded={shown}
            aria-controls={textId}
            onClick={() => {
              setShown(!shown);
            }}
          >
            {shown ? "쓴 지시문 접기" : "쓴 지시문 보기"}
          </Button>
          <div id={textId} className="w-full min-w-0">
            {shown ? <CodeBlock>{text}</CodeBlock> : null}
          </div>
        </>
      )}
    </section>
  );
}

export function EvaluationConditions({
  detail,
  instructionsShown = false,
}: {
  readonly detail: EvaluationDetail;
  /** 처음부터 지시문을 편 채 그린다. 스토리만 준다. */
  readonly instructionsShown?: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Facts title="시작할 때 고른 것" head="조건" note={null} facts={chosen(detail)} />
      <Facts
        title="모델카드"
        head="항목"
        note="시작할 때 운영자가 적은 값이다."
        facts={card(detail)}
      />
      <Instructions
        text={detail.conditions.judge_instructions}
        initiallyShown={instructionsShown}
      />
    </div>
  );
}
