// 평가 하나의 결과 화면(answer-eval 티켓 20, 그림 run-b·run-cond·run-live-sum·run-stopped·run-repeat·run-m·run-dark). 머리에
// 평가 세트의 이름과 언제 누가 무엇으로 돌렸는지를 적고, 그 아래에 알림, 도는 평가의 진행이나 중단된 까닭, 탭(요약, 조건과
// 모델카드, 항목)이 선다. 읽지 못하면 이미 보인 것을 지우고 실패만 보인다(`.claude/rules/web-admin.md`).
//
// 머리의 단추는 그 상태와 권한에서 할 수 있는 것만 선다(명세 "상태와 차례"의 표, "미리 승인"의 권한). "견주기"는 견줄 수 있는
// 평가에 서고, "내려받기"는 '평가 관리' 권한이 있고 도는 중이 아닐 때 서며 창(`ReportDialog`)을 연다. 다시 돌리기의 할 일의
// 수("실행 2개, 판정 1개")는 단추 옆의 글이고 단추의 설명으로 묶는다. 단추 안에 적으면 디자인 시스템의 단추가 줄을 바꾸지
// 않아 좁은 폭(320)에서 화면이 가로로 밀린다. 중지와 다시 돌리기는
// 머리에, 이어 돌리기는 중단됨 알림 안에 있다(그림 run-stopped). "판정 보기"는 판정 기준이 든 세트의 평가에만 있는 판정
// 화면의 링크다(티켓 22). 항목 탭의 본문은 서버를 더 읽어야 해 pages 가 지어 `items` 로 넘긴다.
import { Alert, Button, Icon, Progress } from "@agent-os/ui";
import { type ReactNode, useId, useState } from "react";
import type { EvaluationDetail } from "../../api/evaluations";
import type { DownloadReport } from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { useGuardedRequest, type GuardedRequest } from "../../hooks/useGuardedRequest";
import { formatMinute, localClock } from "../atoms/clock";
import { ButtonLink } from "../atoms/ButtonLink";
import { TextLink } from "../atoms/TextLink";
import { FailureAlert } from "../molecules/FailureAlert";
import { Tabs, tabId } from "../molecules/Tabs";
import { EvaluationConditions } from "./EvaluationConditions";
import { EvaluationSummary } from "./EvaluationSummary";
import {
  agentWithVersion,
  finishedSentence,
  formatCount,
  formatDuration,
  formatRemaining,
  incomparableReason,
  interruptionReason,
  mayRerun,
  retryWork,
  slotWords,
} from "./evaluationText";
import type { EvaluationPermissions } from "./permissions";
import { ReadSection, type ReadState } from "./ReadSection";
import { ReportDialog, type ReportNotice } from "./ReportDialog";

export type EvaluationResultTab = "summary" | "items" | "conditions";

const PANEL_ID = "evaluation-result-panel";
const TAB_PREFIX = "evaluation-result";

/** 화면의 쓰기. 응답 뒤에 이 평가를 다시 읽는 것은 훅의 일이다. */
export interface EvaluationResultActions {
  readonly stop: (id: string) => Promise<void>;
  readonly resume: (id: string) => Promise<void>;
  readonly retry: (id: string) => Promise<void>;
}

interface EvaluationResultProps extends ReadState<EvaluationDetail> {
  readonly tab: EvaluationResultTab;
  readonly onTabChange: (tab: EvaluationResultTab) => void;
  readonly permissions: EvaluationPermissions;
  readonly actions: EvaluationResultActions;
  /** 이 평가를 견줄 평가로 세운 견주기 화면으로 간다. */
  readonly onCompare: () => void;
  /** 이 평가의 보고서를 받는다. */
  readonly download: DownloadReport;
  /** 항목 탭의 본문. 그 탭일 때만 그려진다. */
  readonly items: ReactNode;
  /** 열린 모양을 사진에 남기려는 스토리가 args 로 준다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`). */
  readonly preview?: {
    readonly instructionsShown?: boolean;
    /** 내려받는 창을 연 채 그린다. */
    readonly reportOpen?: boolean;
  };
}

/** 언제 누가 무엇으로 돌렸는지 한 문장. 걸린 시간은 끝난 평가에만 적는다. */
function headline(detail: EvaluationDetail, clock: Intl.DateTimeFormat): string {
  const started = `${formatMinute(clock, detail.started_at)}에 ${detail.started_by}가 시작`;
  const took =
    detail.state === "finished"
      ? `${started}해 ${formatDuration(detail.numbers.duration_ms)} 걸렸다.`
      : `${started}했다.`;
  const agent = agentWithVersion(detail);
  const judge = detail.judge_model === null ? null : `판정 모델 ${detail.judge_model}`;
  const chosen = [agent, detail.model, judge, `${String(detail.rounds)}회`]
    .filter((part) => part !== null)
    .join(", ");
  return `${took} ${chosen}.`;
}

/** 설정이 바뀜, 판정 모델의 설정이 바뀜, 검색 결과의 조각을 읽지 못함, 거부한 도구와 횟수(명세 "화면"의 알림). */
function Notices({ detail }: { readonly detail: EvaluationDetail }) {
  const { settings_changed: settings, judge_changed: judge, denied_tools: denied } = detail;
  const { unit, topic } = slotWords(detail.rounds);
  return (
    <>
      {settings === null ? null : (
        // 지문은 자리가 아니라 시도마다 남고, 도는 중인 시도와 시작하지 못한 시도도 센다
        <Alert tone="warning" title="도는 동안 설정이 바뀌었다">
          실행 시도 {formatCount(settings.total)}번 가운데 {formatCount(settings.changed)}번이 바뀐
          뒤의 것이다.
        </Alert>
      )}
      {judge === null ? null : (
        <Alert tone="warning" title="판정 모델의 설정이 바뀌었다">
          판정 {formatCount(judge.total)}
          {unit} 가운데 {formatCount(judge.changed)}
          {topic} 판정 모델의 설정이 바뀐 뒤에 받았다.
        </Alert>
      )}
      {detail.unread_pieces ? (
        <Alert tone="warning" title="검색 결과에서 조각을 하나도 읽지 못했다">
          평가 세트 설정의 칸 이름이 맞는지 본다.
        </Alert>
      ) : null}
      {denied.length === 0 ? null : (
        <Alert tone="warning" title="미리 승인하지 않아 거부한 도구가 있다">
          <span className="font-mono text-mono wrap-anywhere">
            {denied.map((one) => `${one.tool} ${formatCount(one.count)}번`).join(", ")}
          </span>
        </Alert>
      )}
    </>
  );
}

/** 중지하는 중의 한 줄. 중지 단추가 서는 계정에게만 그 단추를 말한다. */
function stoppingNote({
  workerRunning,
  canStop,
}: {
  readonly workerRunning: boolean;
  readonly canStop: boolean;
}): string {
  if (workerRunning) {
    return "중지하는 중이다. 지금 도는 항목이 끝나면 멈춘다.";
  }
  return canStop
    ? "중지하는 중이다. worker가 떠 있지 않아 '중지'를 누르면 바로 중단된다."
    : "중지하는 중이다. worker가 떠 있지 않다.";
}

/** 평가를 돌릴 worker 가 없다는 알림. 첫 화면(`EvaluationHome`)과 같은 제목이다. */
function WorkerAbsent({ next }: { readonly next: string }) {
  return (
    <Alert tone="warning" title="평가를 돌리는 worker가 떠 있지 않다">
      {next}
    </Alert>
  );
}

/** 기다리는 중, 도는 중, 중지하는 중인 평가의 진행. */
function Running({
  detail,
  canStop,
}: {
  readonly detail: EvaluationDetail;
  readonly canStop: boolean;
}) {
  const { state, finished_count: finished, slot_count: slots, worker_running: worker } = detail;
  if (state === "queued") {
    const ahead =
      detail.ahead === null || detail.ahead === 0
        ? ""
        : ` 앞에 평가 ${String(detail.ahead)}개가 있다.`;
    return (
      <div className="flex flex-col gap-2">
        {worker ? null : <WorkerAbsent next="worker를 띄우면 차례로 돈다." />}
        <p className="text-body text-text-muted">기다리는 중.{ahead}</p>
      </div>
    );
  }
  if (state !== "running" && state !== "stopping") {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      {/* 중지하는 중의 worker 없음은 아래 줄이 말한다 */}
      {state === "running" && !worker ? (
        <WorkerAbsent next="worker를 띄우면 남은 것부터 이어 돈다." />
      ) : null}
      <Progress value={finished} max={slots} label={finishedSentence(detail)} />
      <p className="flex flex-wrap items-center gap-3 text-body text-text-muted">
        {detail.failed_count > 0 ? (
          <span className="flex items-center gap-1 text-danger">
            <Icon name="circle-x" size="14" />
            <span>실패 {formatCount(detail.failed_count)}</span>
          </span>
        ) : null}
        {/* worker 가 없으면 아무것도 돌지 않아 남은 때가 줄지 않는다 */}
        {detail.remaining_seconds === null || !worker ? null : (
          <span>{formatRemaining(detail.remaining_seconds)}쯤 남았다(지금까지의 속도로 어림)</span>
        )}
        {state === "stopping" ? (
          <span>{stoppingNote({ workerRunning: worker, canStop })}</span>
        ) : null}
      </p>
    </div>
  );
}

/** 중단됨 알림. 까닭 한 줄과 남은 일, 이어 돌릴 수 있으면 그 단추다. */
function Interrupted({
  detail,
  resume,
  busy,
}: {
  readonly detail: EvaluationDetail;
  /** 이어 돌릴 수 없는 계정이면 null 이다. */
  readonly resume: (() => void) | null;
  readonly busy: boolean;
}) {
  const { interruption, rounds, finished_count: finished, slot_count: slots } = detail;
  const { unit } = slotWords(rounds);
  const left = slots - finished;
  const reason = interruption === null ? "" : `${interruptionReason(interruption)}. `;
  const rest = left > 0 ? `남은 ${formatCount(left)}${unit}만 돈다.` : "남은 일만 돈다.";
  return (
    <Alert
      tone="warning"
      title="평가가 중단됐다"
      actions={
        resume === null ? null : (
          <Button variant="primary" loading={busy} onClick={resume}>
            이어 돌리기
          </Button>
        )
      }
    >
      {`${reason}${finishedSentence(detail)}.`}
      {resume === null ? null : ` 이어 돌리면 ${rest}`}
    </Alert>
  );
}

/** 판정 화면으로 가는 링크. 판정 기준이 없는 세트면 null 이다. */
function judgeLink(detail: EvaluationDetail): ReactNode {
  return detail.criterion_count === 0 ? null : (
    <ButtonLink href={`/evals/${encodeURIComponent(detail.id)}/judge`}>판정 보기</ButtonLink>
  );
}

/** 도는 중인 평가에는 내려받기가 없다(서버가 409 를 낸다). 중단된 평가는 내려받는다. */
function mayDownload({ state }: EvaluationDetail): boolean {
  return state === "finished" || state === "interrupted";
}

/**
 * 내려받는 창이 알릴 판정 없는 답. 보고서처럼 판정 기준이 붙은 자리에서 판정이 있는 것을 뺀다. 정답률 옆의
 * `accuracy.unjudged` 는 판정을 받기 전에 끊긴 답을 세지 않는다. 모든 자리를 한 번씩 돌지 않은 평가는 정답률이 없고,
 * 그 수에는 아직 돌지 않은 자리도 든다.
 */
function reportNoticeOf(detail: EvaluationDetail): ReportNotice | null {
  const { verdicts } = detail.numbers;
  if (verdicts === null) {
    return null;
  }
  const count = verdicts.criterion_slots - verdicts.judged_by_model - verdicts.judged_by_human;
  if (count === 0) {
    return null;
  }
  const { unit } = slotWords(detail.rounds);
  return detail.accuracy === null
    ? {
        title: `판정이 없는 자리가 ${formatCount(count)}${unit} 있다`,
        body: "아직 돌지 않은 자리도 든 수다. 비율은 싣지 않고, 이 수는 함께 적힌다.",
      }
    : {
        title: `판정이 없는 답이 ${formatCount(count)}${unit} 있다`,
        body: "정답률은 판정이 있는 답만 센 값이고, 이 수도 함께 적힌다.",
      };
}

/** 머리의 상태 단추(중지, 다시 돌리기). 없으면 undefined 다. */
function stateButton(
  detail: EvaluationDetail,
  permissions: EvaluationPermissions,
  actions: EvaluationResultActions,
  { pending, run }: GuardedRequest,
  workId: string,
): ReactNode {
  if (!permissions.manage) {
    return undefined;
  }
  const stop = (
    <Button
      variant="secondary"
      loading={pending}
      onClick={() => {
        void run("평가를 중지하지 못했다", () => actions.stop(detail.id));
      }}
    >
      중지
    </Button>
  );
  switch (detail.state) {
    case "queued":
    case "running":
      return stop;
    case "stopping":
      return detail.worker_running ? undefined : stop;
    case "interrupted":
      return undefined;
    case "finished": {
      const work = retryWork(detail);
      return work === null || !mayRerun(detail, permissions) ? undefined : (
        // 좁은 폭에서는 수가 단추 아래로 내려간다
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            aria-describedby={workId}
            loading={pending}
            onClick={() => {
              void run("실패한 항목을 다시 돌리지 못했다", () => actions.retry(detail.id));
            }}
          >
            실패한 항목 다시 돌리기
          </Button>
          <span id={workId} className="text-small text-text-muted">
            {work}
          </span>
        </div>
      );
    }
  }
}

/** 항목의 수. 자리는 항목 하나의 회차 하나라, 자리의 수를 반복 횟수로 나눈다. */
function itemCount(detail: EvaluationDetail): number {
  return detail.slot_count / Math.max(1, detail.rounds);
}

export function EvaluationResult({
  tab,
  onTabChange,
  permissions,
  actions,
  onCompare,
  download,
  items,
  preview,
  ...read
}: EvaluationResultProps) {
  const clock = localClock();
  const request = useGuardedRequest();
  const workId = useId();
  // 누른 때의 값을 잡아 둔다. 창이 열린 사이에 다시 읽다 실패해도 창이 사라지지 않는다
  const [reporting, setReporting] = useState<{ readonly notice: ReportNotice | null } | null>(() =>
    preview?.reportOpen === true && read.data !== undefined
      ? { notice: reportNoticeOf(read.data) }
      : null,
  );
  // 다시 읽다 실패하면 머리의 제목과 설명과 단추도 옛 값을 보이지 않는다
  const shown = read.error === undefined ? read.data : undefined;
  const noticeText = request.notice === null ? null : describeFailure(request.notice.cause);
  const resume =
    shown !== undefined && permissions.manage && mayRerun(shown, permissions)
      ? () => {
          void request.run("평가를 이어 돌리지 못했다", () => actions.resume(shown.id));
        }
      : null;
  return (
    <div className="flex flex-col gap-3">
      <TextLink href="/evals">평가</TextLink>
      <ReadSection
        {...read}
        title={shown === undefined ? "평가 결과" : `${shown.set_name} 판 ${String(shown.version)}`}
        description={shown === undefined ? undefined : headline(shown, clock)}
        actions={
          shown === undefined ? undefined : (
            <>
              {incomparableReason(shown) === null ? (
                <Button variant="secondary" onClick={onCompare}>
                  견주기
                </Button>
              ) : null}
              {permissions.manage && mayDownload(shown) ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setReporting({ notice: reportNoticeOf(shown) });
                  }}
                >
                  내려받기
                </Button>
              ) : null}
              {judgeLink(shown)}
              {stateButton(shown, permissions, actions, request, workId)}
            </>
          )
        }
        // 좁은 폭(320)에서는 머리의 단추가 한 줄에 서지 않는다
        actionsWrap="wrap"
        loadingLabel="평가 결과를 불러오는 중"
        failureTitle="평가 결과를 읽지 못했다"
        above={
          noticeText === null || request.notice === null ? null : (
            <FailureAlert
              title={request.notice.title}
              message={noticeText.message}
              requestId={noticeText.requestId}
            />
          )
        }
      >
        {(detail) => (
          <>
            <Notices detail={detail} />
            {detail.state === "interrupted" ? (
              <Interrupted detail={detail} resume={resume} busy={request.pending} />
            ) : (
              <Running detail={detail} canStop={permissions.manage} />
            )}
            <Tabs
              label="평가 결과"
              idPrefix={TAB_PREFIX}
              panelId={PANEL_ID}
              items={[
                { key: "summary", label: "요약" },
                { key: "items", label: "항목", count: itemCount(detail) },
                { key: "conditions", label: "조건과 모델카드" },
              ]}
              selected={tab}
              onSelect={onTabChange}
            />
            <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(TAB_PREFIX, tab)}>
              {tab === "summary" ? (
                <EvaluationSummary detail={detail} />
              ) : tab === "items" ? (
                items
              ) : (
                <EvaluationConditions
                  detail={detail}
                  instructionsShown={preview?.instructionsShown ?? false}
                />
              )}
            </div>
          </>
        )}
      </ReadSection>
      {reporting === null ? null : (
        <ReportDialog
          notice={reporting.notice}
          onDownload={download}
          onClose={() => {
            setReporting(null);
          }}
        />
      )}
    </div>
  );
}
