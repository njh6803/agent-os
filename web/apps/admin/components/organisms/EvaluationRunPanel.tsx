// 항목의 실행 패널(answer-eval 티켓 21, 그림 run-item). 머리는 실행 식별자와 상태와 항목과 걸린 시간이고, 시도가 여럿이면
// 머리에서 시도를 고른다. 본문은 질문, "검사" 묶음(검사마다 한 줄, 판정은 판정한 모델이나 고친 계정과 함께), 지금의 실행
// 읽기 화면과 같은 부품(`EventItem`)의 이벤트다. 실행을 시작하지 못한 시도는 원인과 글만, 기록이 사라진 실행은 "이 실행의
// 기록이 없다."가 선다(명세 "실패와 다시 돌리기", "지우기와 백업"). 대화 화면의 `RunPanel` 과 같은 자리와 모양이다.
import { IconButton, StatusBadge, type StatusBadgeStatus } from "@agent-os/ui";
import { type ReactNode, useId } from "react";
import type { EvaluationAttempt, EvaluationItemRow, EvaluationRun } from "../../api/evaluations";
import { useSidePanel } from "../../hooks/useSidePanel";
import { SelectField } from "../molecules/SelectField";
import { CheckMark } from "./CheckMark";
import {
  bad,
  broken,
  type CellText,
  effectiveVerdict,
  good,
  muted,
  plain,
  searchText,
  UNCOUNTED,
} from "./evaluationChecks";
import { failureCauseName, formatDuration } from "./evaluationText";
import { EventItem } from "./EventItem";
import { ReadSection, type ReadState } from "./ReadSection";

/** 패널이 읽은 것. 실행을 시작하지 못한 시도는 `run` 이 null 이다. */
export type PanelData =
  | { readonly kind: "missing" }
  | {
      readonly kind: "attempt";
      readonly row: EvaluationItemRow;
      readonly attempt: EvaluationAttempt;
      readonly run: EvaluationRun | null;
    };

/** 시도 하나를 가르는 말. 주소의 `?try=` 와 고르는 칸의 값이다. */
export function attemptKey(attempt: Pick<EvaluationAttempt, "round" | "attempt">): string {
  return `${String(attempt.round)}.${String(attempt.attempt)}`;
}

interface EvaluationRunPanelProps extends ReadState<PanelData> {
  readonly itemId: string;
  /** 그 항목의 시도 전부. 읽기 전이거나 항목이 없으면 빈 배열이다. */
  readonly attempts: readonly EvaluationAttempt[];
  /** 고른 시도(`attemptKey`). */
  readonly selected: string | null;
  readonly onSelect: (key: string) => void;
  readonly rounds: number;
  /** 시작할 때 고른 판정 모델의 이름. 판정 기준이 없는 세트면 null 이다. */
  readonly judgeModel: string | null;
  readonly onClose: () => void;
}

export function EvaluationRunPanel({
  itemId,
  attempts,
  selected,
  onSelect,
  rounds,
  judgeModel,
  onClose,
  ...read
}: EvaluationRunPanelProps) {
  const panelRef = useSidePanel(onClose);
  const shown = read.error === undefined && read.data?.kind === "attempt" ? read.data : null;
  return (
    <aside
      ref={panelRef}
      aria-label="실행 패널"
      className="fixed inset-0 z-10 overflow-y-auto bg-bg px-6 py-4 wide:left-auto wide:w-panel wide:border-l wide:border-border wide:shadow-float"
    >
      <ReadSection
        {...read}
        headingLevel="h2"
        title="실행"
        description={<Header itemId={itemId} shown={shown} />}
        loadingLabel="실행을 불러오는 중"
        failureTitle="실행을 읽지 못했다"
        actions={<IconButton icon="x" label="닫기" onClick={onClose} />}
        above={
          attempts.length > 1 ? (
            <SelectField
              label="시도"
              value={selected ?? ""}
              options={attempts.map((attempt) => ({
                value: attemptKey(attempt),
                label: attemptLabel(attempt, rounds),
              }))}
              onChange={onSelect}
            />
          ) : null
        }
      >
        {(data) =>
          data.kind === "missing" ? (
            <p className="text-body text-text-muted">이 평가에 그 항목이나 시도가 없다.</p>
          ) : (
            <Body data={data} judgeModel={judgeModel} />
          )
        }
      </ReadSection>
    </aside>
  );
}

function attemptLabel(attempt: EvaluationAttempt, rounds: number): string {
  const lead = rounds > 1 ? `${String(attempt.round)}회차 ` : "";
  const failed = attempt.failure_cause === null ? "" : " (실패)";
  return `${lead}시도 ${String(attempt.attempt)}${failed}`;
}

function statusOf(attempt: EvaluationAttempt, run: EvaluationRun | null): StatusBadgeStatus {
  if (attempt.failure_cause !== null || run?.answered === false) {
    return "failed";
  }
  return run?.answered === true ? "done" : "no-outcome";
}

function Header({
  itemId,
  shown,
}: {
  readonly itemId: string;
  readonly shown: Extract<PanelData, { kind: "attempt" }> | null;
}) {
  const runId = shown?.attempt.run_id ?? null;
  const duration = shown?.run?.duration_ms ?? null;
  return (
    <span className="flex flex-col gap-2">
      {runId === null ? null : (
        <span className="font-mono text-mono text-text wrap-anywhere">{runId}</span>
      )}
      <span className="flex flex-wrap items-center gap-3">
        {shown === null ? null : <StatusBadge status={statusOf(shown.attempt, shown.run)} />}
        <span>
          항목 <span className="font-mono text-mono wrap-anywhere">{itemId}</span>
        </span>
        {duration === null ? null : <span>{formatDuration(duration)}</span>}
      </span>
    </span>
  );
}

function Failure({ attempt }: { readonly attempt: EvaluationAttempt }) {
  if (attempt.failure_cause === null) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 text-table">
      <p className="m-0 font-medium text-danger">{failureCauseName(attempt.failure_cause)}</p>
      {attempt.failure_text === null ? null : (
        <p className="m-0 whitespace-pre-wrap wrap-anywhere">{attempt.failure_text}</p>
      )}
    </div>
  );
}

function Body({
  data,
  judgeModel,
}: {
  readonly data: Extract<PanelData, { kind: "attempt" }>;
  readonly judgeModel: string | null;
}) {
  const { row, attempt, run } = data;
  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-body font-medium wrap-anywhere">{run?.item.request ?? row.request}</p>
      <Failure attempt={attempt} />
      {run === null ? null : (
        <>
          <Checks run={run} judgeModel={judgeModel} />
          <Events run={run} />
        </>
      )}
    </div>
  );
}

function Events({ run }: { readonly run: EvaluationRun }) {
  if (run.events === null) {
    return <p className="m-0 text-body text-text-muted">이 실행의 기록이 없다.</p>;
  }
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-body font-semibold">이벤트 {run.events.length}</h3>
      <ol aria-label="이벤트" className="m-0 flex list-none flex-col gap-3 p-0">
        {run.events.map((event, index) => (
          // 이벤트는 트레이스에 쓴 차례로만 갈린다
          <EventItem key={index} event={event} />
        ))}
      </ol>
    </section>
  );
}

/** "검사" 묶음의 한 줄. */
interface Line {
  readonly name: ReactNode;
  readonly key: string;
  readonly value: CellText;
  readonly detail?: ReactNode;
}

/** 패널의 검색 적중. 표와 달리 맞고 틀림을 표시하고, 못 찾은 것에는 검색했다는 말을 붙인다(그림 run-item). */
function searchLine(run: EvaluationRun): CellText {
  const found = run.evidence;
  if (found === null) {
    return UNCOUNTED;
  }
  const searched = run.search_count ?? 0;
  if (found.search !== null) {
    return good(searchText(run).text);
  }
  return bad(searched > 0 ? `${String(searched)}회 검색했지만 못 찾음` : searchText(run).text);
}

function evidenceLines(run: EvaluationRun): Line[] {
  const { item } = run;
  if (item.evidence.length === 0) {
    return [];
  }
  const down = run.tool_failure === true;
  const found = run.evidence;
  const part =
    found !== null && item.evidence.length > 1
      ? ` 근거 ${String(item.evidence.length)}개 가운데 ${String(found.found)}개를 찾았다.`
      : "";
  const search = down ? broken("도구 실패") : searchLine(run);
  const source =
    down || run.source === null
      ? UNCOUNTED
      : run.source === "hit"
        ? good("적중")
        : bad(run.source === "other" ? "다른 출처" : "출처 없음");
  return [
    {
      key: "search",
      name: "검색 적중",
      value: search,
      detail: part === "" ? undefined : part.trim(),
    },
    {
      key: "source",
      name: "출처 적중",
      value: source,
      detail: run.unlisted_source === true ? "검색 결과에 없는 출처를 적었다." : undefined,
    },
    {
      key: "documents",
      name: "기대한 문서",
      value: plain([...new Set(item.evidence.map((one) => one.document))].join(", ")),
    },
  ];
}

function toolLines(run: EvaluationRun): Line[] {
  const { required, forbidden } = run.item.tools;
  const result = run.tools;
  const line = (kind: "required" | "forbidden", tool: string): Line => {
    const name = (
      <>
        {kind === "required" ? "꼭 불러야 하는 도구 " : "부르면 안 되는 도구 "}
        <code className="font-mono text-mono wrap-anywhere">{tool}</code>
      </>
    );
    const key = `${kind}:${tool}`;
    if (result === null) {
      return { key, name, value: UNCOUNTED };
    }
    // 불렀지만 실패한 것은 따로 적는다. 부르면 안 되는 도구는 실패했어도 부른 것이라 어긴 것으로 보인다
    if (result.failed.includes(tool)) {
      const told = "불렀지만 실패했다";
      return { key, name, value: kind === "required" ? broken(told) : bad(told) };
    }
    if (kind === "required") {
      return {
        key,
        name,
        value: result.missing.includes(tool) ? bad("부르지 않았다") : good("불렀다"),
      };
    }
    return {
      key,
      name,
      value: result.forbidden_called.includes(tool) ? bad("불렀다") : good("부르지 않았다"),
    };
  };
  return [
    ...required.map((tool) => line("required", tool)),
    ...forbidden.map((tool) => line("forbidden", tool)),
  ];
}

function phraseLines(run: EvaluationRun): Line[] {
  const { required, forbidden } = run.item.phrases;
  const result = run.tool_failure === true ? null : run.phrases;
  return [
    ...required.map((text) => ({
      key: `required:${text}`,
      name: `들어 있어야 하는 말 '${text}'`,
      value:
        result === null
          ? UNCOUNTED
          : result.missing.includes(text)
            ? bad("없다")
            : good("들어 있다"),
    })),
    ...forbidden.map((text) => ({
      key: `forbidden:${text}`,
      name: `들어 있으면 안 되는 말 '${text}'`,
      value:
        result === null
          ? UNCOUNTED
          : result.forbidden_found.includes(text)
            ? bad("들어 있다")
            : good("들어 있지 않다"),
    })),
  ];
}

function verdictLine(run: EvaluationRun, judgeModel: string | null): Line[] {
  if (run.item.criterion === null) {
    return [];
  }
  const correct = effectiveVerdict(run);
  const value = correct === null ? muted("판정 없음") : correct ? good("맞음") : bad("틀림");
  const human = run.human_verdict;
  const who =
    human !== null
      ? `${human.account}가 고쳤다. ${human.reason}`
      : run.verdict !== null
        ? `${judgeModel === null ? "판정 모델이" : `${judgeModel}가`} 판정했다. ${run.verdict.reason}`
        : run.unjudged_reason === null
          ? null
          : `판정하지 못했다. ${run.unjudged_reason}`;
  const ungrounded = (human?.ungrounded ?? run.verdict?.ungrounded) === true;
  return [
    {
      key: "verdict",
      name: "판정",
      value,
      detail:
        who === null && !ungrounded ? undefined : (
          <>
            {who === null ? null : <span className="block">{who.trim()}</span>}
            {ungrounded ? <span className="block">근거 없는 문장이 섞였다.</span> : null}
          </>
        ),
    },
  ];
}

function Checks({
  run,
  judgeModel,
}: {
  readonly run: EvaluationRun;
  readonly judgeModel: string | null;
}) {
  const titleId = useId();
  if (run.answered !== true) {
    return (
      <p className="m-0 text-body text-text-muted">
        {run.answered === null ? "아직 끝나지 않은 실행이다." : "답이 없어 검사하지 않았다."}
      </p>
    );
  }
  const lines = [
    ...evidenceLines(run),
    ...toolLines(run),
    ...phraseLines(run),
    ...verdictLine(run, judgeModel),
  ];
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId} className="text-body font-semibold">
        검사
      </h3>
      <dl className="m-0 flex flex-col gap-2 text-table">
        {lines.map((line) => (
          <div key={line.key} className="flex flex-col gap-1">
            <dt className="text-text-muted wrap-anywhere">{line.name}</dt>
            <dd className="m-0 wrap-anywhere">
              <CheckMark cell={line.value} />
              {line.detail === undefined ? null : (
                <span className="block text-text-muted">{line.detail}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
