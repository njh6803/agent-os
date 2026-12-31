// 판정 화면의 왼쪽 열(answer-eval 티켓 22, 그림 judge-b·judge-closed). 거르기와 답의 줄이다. 줄의 판정은 지금 세는 것(사람의
// 판정이 있으면 사람의 것)이다. 접고 펴는 단추는 화면이 든다.
import type { AnswerFilter, EvaluationAnswerRow, EvaluationAnswers } from "../../api/evaluations";
import { Correctness } from "../molecules/Correctness";
import { SelectField } from "../molecules/SelectField";
import { answerFilter, FILTERS } from "./judgeChoices";

interface JudgeListProps {
  readonly answers: EvaluationAnswers;
  readonly show: AnswerFilter;
  readonly onShowChange: (show: AnswerFilter) => void;
  readonly selected: string | null;
  readonly onSelect: (runId: string) => void;
  /** 저장이 가는 동안 거르기를 바꾸지 못한다. */
  readonly disabled: boolean;
  /** 반복한 평가면 줄에 회차를 함께 적는다. */
  readonly rounds: number;
}

const ROW =
  "flex min-h-8 w-full items-center justify-between gap-2 rounded-m px-2 text-left text-table focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

function Row({
  row,
  current,
  rounds,
  onSelect,
}: {
  readonly row: EvaluationAnswerRow;
  readonly current: boolean;
  readonly rounds: number;
  readonly onSelect: () => void;
}) {
  const correct = row.human_verdict?.correct ?? row.verdict?.correct ?? null;
  return (
    <li>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={onSelect}
        className={`${ROW} ${current ? "bg-bg-selected" : "hover:bg-bg-hover"}`}
      >
        <span className="flex min-w-0 flex-col">
          <span className={`font-mono text-mono wrap-anywhere ${current ? "font-medium" : ""}`}>
            {row.item_id}
          </span>
          {rounds > 1 ? <span className="text-small text-text-muted">{row.round}회차</span> : null}
        </span>
        <Correctness correct={correct} />
      </button>
    </li>
  );
}

export function JudgeList({
  answers,
  show,
  onShowChange,
  selected,
  onSelect,
  disabled,
  rounds,
}: JudgeListProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SelectField
        label="보일 항목"
        disabled={disabled}
        value={show}
        options={FILTERS.map((filter) => ({
          value: filter.value,
          label: `${filter.label} ${String(answers.counts[filter.value])}`,
        }))}
        onChange={(value) => {
          onShowChange(answerFilter(value));
        }}
      />
      <ul aria-label="판정할 답" className="m-0 flex list-none flex-col p-0">
        {answers.answers.map((row) => (
          <Row
            key={row.run_id}
            row={row}
            current={row.run_id === selected}
            rounds={rounds}
            onSelect={() => {
              onSelect(row.run_id);
            }}
          />
        ))}
      </ul>
    </div>
  );
}
