// 평가 시작 창 마지막 단계(answer-eval 명세 "시작 창이 알리는 것", 그림 start-steps 의 4단계). 고른 것을 모두 보이고,
// 이 평가가 가져올 일을 명세의 표 차례로 적는다. 어느 알림도 시작을 막지 않는다. 판정 호출 수는 시작 전에 아는 예정
// 횟수다(판정이 실패하면 한 번 더 부를 수 있다).
import { Alert, type AlertTone } from "@agent-os/ui";
import type { ReactNode } from "react";
import type { ApprovedTool } from "../../api/evaluations";
import type { ModelChoice } from "./startChoices";
import { toolKey } from "./StartToolsField";

/** 확인 단계가 보이는 고른 것. */
export interface StartSummary {
  readonly setName: string;
  readonly version: number;
  readonly agent: string;
  readonly agentVersion: string;
  readonly model: string;
  /** 판정 기준이 없는 세트면 null 이다. */
  readonly judge: string | null;
  readonly card: readonly string[];
  readonly rounds: number;
  readonly tools: readonly ApprovedTool[];
  readonly itemCount: number;
  readonly criterionCount: number;
  readonly hasReading: boolean;
}

interface StartConfirmProps {
  readonly summary: StartSummary;
  readonly models: readonly ModelChoice[];
  /** 이 평가 앞에 있는 평가의 수. */
  readonly ahead: number;
  readonly workerRunning: boolean;
  /** 시작을 보내는 중이다. 이 동안에는 단계를 되돌아가지 못한다(창을 닫지 못하게). */
  readonly busy: boolean;
  /** 그 값을 고르는 단계로 돌아간다. */
  readonly onEdit: (step: number) => void;
}

export function StartConfirm({
  summary,
  models,
  ahead,
  workerRunning,
  busy,
  onEdit,
}: StartConfirmProps) {
  const runs = summary.itemCount * summary.rounds;
  const judged = summary.judge === null ? null : summary.criterionCount * summary.rounds;
  const rows: readonly { term: string; step: number; value: ReactNode }[] = [
    { term: "평가 세트", step: 1, value: `${summary.setName} 판 ${String(summary.version)}` },
    { term: "에이전트", step: 1, value: `${summary.agent} ${summary.agentVersion}` },
    { term: "모델", step: 2, value: summary.model },
    ...(summary.judge === null ? [] : [{ term: "판정 모델", step: 2, value: summary.judge }]),
    { term: "모델카드", step: 2, value: summary.card.join(", ") || "적지 않음" },
    { term: "반복 횟수", step: 3, value: `${String(summary.rounds)}회` },
    {
      term: "미리 승인할 도구",
      step: 3,
      value: summary.tools.length === 0 ? "없음" : <ToolNames tools={summary.tools} />,
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <dl className="m-0 flex flex-col">
        {rows.map(({ term, step, value }) => (
          <div key={term} className="flex items-center gap-3 py-1">
            <dt className="w-1/3 shrink-0 text-table text-text-muted">{term}</dt>
            <dd className="m-0 min-w-0 flex-1 text-table wrap-anywhere">{value}</dd>
            <dd className="m-0 shrink-0">
              <button
                type="button"
                disabled={busy}
                aria-label={`${term} 수정`}
                className="h-6 min-w-8 rounded-s text-small text-accent disabled:text-text-disabled focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                onClick={() => {
                  onEdit(step);
                }}
              >
                수정
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1">
        <p className="text-body font-medium">
          {`실행 ${String(runs)}번(항목 ${String(summary.itemCount)}개 × ${String(summary.rounds)}회)`}
          {judged === null ? "" : `, 판정 모델 호출 ${String(judged)}번`}
        </p>
        {judged === null ? null : (
          <p className="text-small text-text-muted">판정이 실패하면 한 번 더 부를 수 있다.</p>
        )}
      </div>
      <Notices
        summary={summary}
        models={models}
        ahead={ahead}
        workerRunning={workerRunning}
        runs={runs}
      />
    </div>
  );
}

/** 고른 도구의 이름들. 두 연결에 같은 이름이 있으면 연결의 이름을 함께 적는다. */
function ToolNames({ tools }: { readonly tools: readonly ApprovedTool[] }) {
  return tools.map((one, index) => (
    <span key={toolKey(one)}>
      {index === 0 ? null : ", "}
      <span className="font-mono text-mono font-medium">
        {tools.some((other) => other !== one && other.tool === one.tool)
          ? `${one.tool}(${one.server})`
          : one.tool}
      </span>
    </span>
  ));
}

/** 글이 가는 곳. 외부 API 로 나가거나 모델 서버로 간다. */
type Destination = "external" | "server";

const DESTINATION_TEXT = {
  external: {
    measured: "글이 외부 API로 나간다",
    judging: "판정에 쓰는 글이 외부 API로 나간다",
    goes: "밖으로 나간다",
  },
  server: {
    measured: "글이 모델 서버로 간다",
    judging: "판정에 쓰는 글이 모델 서버로 간다",
    goes: "그 서버로 간다",
  },
} as const satisfies Record<Destination, object>;

/** 그 모델에 글이 어디로 가는가. 외부 API 도 모델 서버도 아니면(등록 정보가 없으면) null 이다. */
function destinationOf(
  model: ModelChoice | undefined,
): { readonly to: Destination; readonly lead: string } | null {
  if (model === undefined) {
    return null;
  }
  if (model.provider === "anthropic") {
    return { to: "external", lead: `${model.name}는 외부 API(Anthropic)다.` };
  }
  if (model.baseUrl === null) {
    return null;
  }
  // 주소가 회사 안의 것인지는 제품이 알 수 없어, 안과 밖을 가르지 않고 호스트를 적는다(명세 "시작 창이 알리는 것").
  // 서버의 매니페스트 검사를 지난 주소도 브라우저는 읽지 못할 수 있다(포트 80000). 그때는 적은 그대로 보인다.
  const host = URL.canParse(model.baseUrl) ? new URL(model.baseUrl).hostname : model.baseUrl;
  return { to: "server", lead: `${model.name}는 ${host}의 모델 서버다.` };
}

function Notices({
  summary,
  models,
  ahead,
  workerRunning,
  runs,
}: {
  readonly summary: StartSummary;
  readonly models: readonly ModelChoice[];
  readonly ahead: number;
  readonly workerRunning: boolean;
  readonly runs: number;
}) {
  const find = (name: string | null) => models.find((one) => one.name === name);
  const measured = destinationOf(find(summary.model));
  const judging = destinationOf(find(summary.judge));
  const material = summary.hasReading ? ", 도구가 준 글" : "";
  const notices: { key: string; tone: AlertTone; title: string; body: ReactNode }[] = [];
  if (measured !== null) {
    const text = DESTINATION_TEXT[measured.to];
    notices.push({
      key: "model",
      tone: "warning",
      title: text.measured,
      body: `${measured.lead} 질문과, 에이전트가 도구로 받은 문서의 글이 ${text.goes}.`,
    });
  }
  if (judging !== null) {
    const text = DESTINATION_TEXT[judging.to];
    notices.push({
      key: "judge",
      tone: "warning",
      title: text.judging,
      body: `${judging.lead} 항목 ${String(summary.criterionCount)}개의 질문, 기대하는 답의 요지, 답${material}이 ${text.goes}.`,
    });
  }
  if (summary.judge !== null && summary.judge === summary.model) {
    notices.push({
      key: "same",
      tone: "warning",
      title: "판정 모델이 재는 모델과 같다",
      body: "판정 모델이 자기가 쓴 답을 판정한다. 다른 모델을 고르면 정답률을 더 믿을 수 있다.",
    });
  }
  if (summary.tools.length > 0) {
    notices.push({
      key: "tools",
      tone: "warning",
      title: "미리 승인한 도구를 사람이 보지 않고 부른다",
      body: (
        <>
          <ToolNames tools={summary.tools} />를 사람에게 묻지 않고 실제로 부른다. 실행 {runs}번에서
          한 번에 여러 번 부를 수도 있다.
        </>
      ),
    });
  }
  if (ahead > 0) {
    notices.push({
      key: "ahead",
      tone: "info",
      title: `앞에 평가 ${String(ahead)}개가 있다`,
      body: "한 번에 하나씩 돌아, 앞의 것이 끝나면 시작한다.",
    });
  }
  if (!workerRunning) {
    notices.push({
      key: "worker",
      tone: "warning",
      title: "평가를 돌리는 worker가 떠 있지 않다",
      body: "시작하면 줄에 서고, worker를 띄우면 돈다.",
    });
  }
  if (notices.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3">
      {notices.map(({ key, tone, title, body }) => (
        <Alert key={key} tone={tone} title={title}>
          {body}
        </Alert>
      ))}
    </div>
  );
}
