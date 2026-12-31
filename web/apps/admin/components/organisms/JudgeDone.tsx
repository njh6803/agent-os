// 모든 답을 사람이 봤을 때의 화면(answer-eval 티켓 22, 그림 judge-done). 정답률과 그 옆의 줄은 결과 화면의 "숫자" 표와 같은
// 줄이고, "답이 없어 판정하지 못함" 줄은 그림대로 이 화면에만 따로 선다.
import type { EvaluationDetail } from "../../api/evaluations";
import { ButtonLink } from "../atoms/ButtonLink";
import { judgedRows, type SummaryRow } from "./evaluationRows";
import { formatCount, slotWords } from "./evaluationText";
import { Numbers } from "./EvaluationSummary";

/** 답이 없어 판정하지 못한 자리의 줄. 없으면 서지 않는다. */
function noAnswerRows(detail: EvaluationDetail): SummaryRow[] {
  const verdicts = detail.numbers.verdicts;
  if (verdicts === null || verdicts.no_answer === 0) {
    return [];
  }
  const { unit } = slotWords(detail.rounds);
  return [
    {
      name: "답이 없어 판정하지 못함",
      value: `${formatCount(verdicts.no_answer)}${unit}`,
      face: "number",
      note: `판정 기준이 붙은 ${formatCount(verdicts.criterion_slots)}${unit} 가운데 실행이 실패한 것이다.`,
    },
  ];
}

export function JudgeDone({
  detail,
  resultHref,
}: {
  readonly detail: EvaluationDetail;
  readonly resultHref: string;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-body font-semibold">모든 답을 사람이 봤다</h2>
        <p className="text-body text-text-muted">판정을 다시 보려면 왼쪽 목록에서 항목을 누른다.</p>
      </div>
      <Numbers label="판정의 결과" rows={[...judgedRows(detail), ...noAnswerRows(detail)]} />
      <div className="flex">
        <ButtonLink href={resultHref} variant="primary">
          결과 보기
        </ButtonLink>
      </div>
    </section>
  );
}
