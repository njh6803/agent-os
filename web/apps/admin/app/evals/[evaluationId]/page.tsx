import { EvaluationResultPage } from "../../../components/pages/EvaluationResultPage";

interface EvaluationRouteProps {
  readonly params: Promise<{ readonly evaluationId: string }>;
}

export default async function Page({ params }: EvaluationRouteProps) {
  const { evaluationId } = await params;
  return <EvaluationResultPage id={evaluationId} />;
}
