import { EvaluationJudgePage } from "../../../../components/pages/EvaluationJudgePage";

interface JudgeRouteProps {
  readonly params: Promise<{ readonly evaluationId: string }>;
}

export default async function Page({ params }: JudgeRouteProps) {
  const { evaluationId } = await params;
  return <EvaluationJudgePage id={evaluationId} />;
}
