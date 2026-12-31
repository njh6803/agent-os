import { EvaluationSetPage } from "../../../../components/pages/EvaluationSetPage";

interface SetRouteProps {
  readonly params: Promise<{ readonly setId: string }>;
}

export default async function Page({ params }: SetRouteProps) {
  const { setId } = await params;
  return <EvaluationSetPage setId={setId} />;
}
