// 평가 메뉴의 첫 화면(answer-eval 티켓 16, 그림 Main·home-a-sets·empty·delete·viewer·home-m). 탭 둘(평가, 평가 세트)이고
// 탭의 이름에 수가 함께 선다. 평가 목록과 평가 세트 목록은 한 화면의 것이라, 둘이 다 읽혀야 값이 서고 어느 하나라도
// 읽지 못하면 실패 하나만 보인다(`.claude/rules/web-admin.md`). 평가도 세트도 없으면 탭 대신 무엇부터 해야 하는지를
// 적는다.
//
// 평가 하나의 화면으로 가는 링크는 줄의 시작한 때다. 견주기는 줄의 메뉴의 "견주기"이고 견줄 수 있는 평가에만 선다(티켓 23,
// 그림에는 메뉴의 항목이 그려져 있지 않다). 메뉴는 '평가 관리' 권한이 있을 때만 서서, 없는 계정은 결과 화면에서 견준다. 고른 평가를 견줄 평가로 세운 견주기 화면에서 기준을 고른다. 머리의 '평가 시작'은 시작 창을 열어 달라고 알릴 뿐이고 창은 pages 가 세운다. 평가 세트가 있고 '평가 관리'
// 권한이 있을 때만 선다. 빈 화면과 평가 세트 탭의 "파일 올리기"는 올리기 창(`EvaluationUploadDialog`)을 열고(티켓 17),
// 그 옆의 "평가 세트 생성"은 이름만 적는 창(`CreateEvaluationSetDialog`)을 연다(티켓 27). 두 창 모두 읽기 골격 밖에 둔다.
// 저장이 거절된 직후 목록을 다시 읽다 실패해도 창과 고른 파일이나 적은 이름이 남는다.
//
// 줄의 메뉴는 그 상태에서 할 수 있는 것만 보인다. 지우기는 확인 창을 거치고, 서버가 409 로 막으면 그 글이 창 안에 선다.
// 확인 창은 읽기 골격 밖에 둔다. 골격 안에 두면 지우기가 거절된 직후 목록을 다시 읽다 실패할 때 창이 거절의 글과 함께
// 통째로 사라진다(백업 목록과 같은 까닭이다).
import { Alert, Button } from "@agent-os/ui";
import { type ReactNode, useState } from "react";
import type {
  Evaluation,
  EvaluationPage,
  EvaluationSet,
  EvaluationSetVersion,
} from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { formatMinute, localClock } from "../atoms/clock";
import { EmptyLine } from "../molecules/EmptyLine";
import { useGuardedRequest } from "../../hooks/useGuardedRequest";
import { stateLabel } from "./EvaluationStatus";
import {
  finishedSentence,
  incomparableReason,
  mayRerun,
  retryWork,
  slotWords,
} from "./evaluationText";
import { FailureAlert } from "../molecules/FailureAlert";
import type { EvaluationPermissions } from "./permissions";
import { Tabs, tabId } from "../molecules/Tabs";
import type { ActionMenuItem } from "./ActionMenu";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { CreateEvaluationSetDialog } from "./CreateEvaluationSetDialog";
import { EvaluationLines, EvaluationTable } from "./EvaluationList";
import { EvaluationSetLines, EvaluationSetTable } from "./EvaluationSetList";
import { EvaluationUploadDialog, type UploadActions } from "./EvaluationUploadDialog";
import { ReadSection, type ReadState } from "./ReadSection";

export type EvaluationTab = "evaluations" | "sets";

const PANEL_ID = "evaluation-panel";
const TAB_PREFIX = "evaluation";

/** 화면의 쓰기. 응답 뒤에 목록을 다시 읽는 것은 훅의 일이다. */
export interface EvaluationHomeActions {
  readonly stop: (id: string) => Promise<void>;
  readonly resume: (id: string) => Promise<void>;
  readonly retry: (id: string) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
  readonly removeSet: (id: string) => Promise<void>;
}

/** 지우려고 확인 창을 연 것. 창을 연 때의 값을 잡아 둔다. 그사이 목록이 바뀌어도 창이 말없이 닫히지 않는다. */
type DeleteTarget =
  | { readonly kind: "evaluation"; readonly row: Evaluation }
  | { readonly kind: "set"; readonly set: EvaluationSet };

interface EvaluationHomeProps extends ReadState<readonly EvaluationPage[]> {
  /** 평가 세트의 읽기. 새로 고침과 다시 확인하는 중은 위의 `ReadState` 가 함께 든다(쓰는 쪽이 둘 다 읽는다). */
  readonly sets: { readonly data: readonly EvaluationSet[] | undefined; readonly error: unknown };
  readonly tab: EvaluationTab;
  readonly onTabChange: (tab: EvaluationTab) => void;
  readonly permissions: EvaluationPermissions;
  readonly actions: EvaluationHomeActions;
  /** 평가 세트 파일의 검사와 저장. */
  readonly upload: UploadActions;
  /** 이름만으로 빈 평가 세트를 만든다. */
  readonly createSet: (name: string) => Promise<EvaluationSetVersion>;
  /** 평가 세트 하나의 화면으로 간다. */
  readonly onOpenSet: (id: string) => void;
  /** 다음 쪽을 더 읽는다. */
  readonly onMore: () => void;
  /** 평가 시작 창을 연다. */
  readonly onOpenStart: () => void;
  /** 이 평가를 견줄 평가로 세운 견주기 화면으로 간다. */
  readonly onCompare: (id: string) => void;
  /** 열린 모양을 사진에 남기려는 스토리가 args 로 준다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`). */
  readonly preview?: {
    /** 이 평가의 줄 끝 메뉴를 연 채 그린다. */
    readonly openMenuOf?: string;
    /** 이 평가의 삭제 확인 창을 연 채 그린다. */
    readonly deleting?: string;
  };
}

/** 도는 것과 기다리는 것 뒤에 나머지를 잇는다. 쪽을 읽는 사이에 도는 쪽에서 옮겨 온 평가는 두 번 세우지 않는다. */
function rowsOf(pages: readonly EvaluationPage[]): readonly Evaluation[] {
  const active = pages[0]?.active ?? [];
  const seen = new Set(active.map((row) => row.id));
  const rest = pages.flatMap((page) => page.evaluations).filter((row) => !seen.has(row.id));
  return [...active, ...rest];
}

export function EvaluationHome({
  sets,
  tab,
  onTabChange,
  permissions,
  actions,
  upload,
  createSet,
  onOpenSet,
  onMore,
  onOpenStart,
  onCompare,
  preview,
  ...read
}: EvaluationHomeProps) {
  const clock = localClock();
  const { pending, notice, run } = useGuardedRequest();
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(() => {
    const row =
      read.data === undefined
        ? undefined
        : rowsOf(read.data).find((candidate) => candidate.id === preview?.deleting);
    return row === undefined ? null : { kind: "evaluation", row };
  });

  const error: unknown = read.error ?? sets.error;
  const loaded =
    error === undefined && read.data !== undefined && sets.data !== undefined
      ? { pages: read.data, sets: sets.data }
      : undefined;
  const total = loaded?.pages[0]?.total ?? 0;
  const empty = loaded !== undefined && loaded.sets.length === 0 && total === 0;

  /** 그 상태에서 할 수 있는 것만 담는다(명세 "상태와 차례"의 표, "미리 승인"의 권한). */
  function menuOf(
    row: Evaluation,
    { workerRunning }: { readonly workerRunning: boolean },
  ): readonly ActionMenuItem[] {
    const rerunnable = mayRerun(row, permissions);
    const stop: ActionMenuItem = {
      label: "중지",
      run: () => {
        void run("평가를 중지하지 못했다", () => actions.stop(row.id));
      },
    };
    const remove: ActionMenuItem = {
      label: "삭제",
      run: () => {
        setDeleting({ kind: "evaluation", row });
      },
    };
    const compare: readonly ActionMenuItem[] =
      incomparableReason(row) === null
        ? [
            {
              label: "견주기",
              run: () => {
                onCompare(row.id);
              },
            },
          ]
        : [];
    /** 끝났거나 중단된 평가의 메뉴. 다른 동작이 있으면 삭제 앞에 가르는 줄을 둔다. */
    const settled = (rerun: ActionMenuItem | null): readonly ActionMenuItem[] => {
      const before = rerun === null ? compare : [...compare, rerun];
      return [...before, before.length === 0 ? remove : { ...remove, separated: true }];
    };
    switch (row.state) {
      case "queued":
      case "running":
        return [stop];
      case "stopping":
        return workerRunning ? [] : [stop];
      case "interrupted":
        return settled(
          rerunnable
            ? {
                label: "이어 돌리기",
                run: () => {
                  void run("평가를 이어 돌리지 못했다", () => actions.resume(row.id));
                },
              }
            : null,
        );
      case "finished": {
        const work = retryWork(row);
        return settled(
          rerunnable && work !== null
            ? {
                label: `실패한 항목 다시 돌리기(${work})`,
                run: () => {
                  void run("실패한 항목을 다시 돌리지 못했다", () => actions.retry(row.id));
                },
              }
            : null,
        );
      }
    }
  }

  const noticeText = notice === null ? null : describeFailure(notice.cause);
  return (
    <>
      <ReadSection
        title="평가"
        description="평가 세트의 항목을 에이전트로 모두 돌리고 답을 확인한다."
        data={loaded}
        error={error}
        isValidating={read.isValidating}
        onRefresh={read.onRefresh}
        loadingLabel="평가를 불러오는 중"
        failureTitle={
          read.error === undefined ? "평가 세트를 읽지 못했다" : "평가 목록을 읽지 못했다"
        }
        refreshButton={empty ? "hidden" : "shown"}
        actions={
          permissions.manage && loaded !== undefined && loaded.sets.length > 0 ? (
            <Button onClick={onOpenStart}>평가 시작</Button>
          ) : undefined
        }
        above={
          noticeText === null || notice === null ? null : (
            <FailureAlert
              title={notice.title}
              message={noticeText.message}
              requestId={noticeText.requestId}
            />
          )
        }
      >
        {({ pages, sets: setRows }) => {
          const rows = rowsOf(pages);
          const workerRunning = pages[0]?.worker_running ?? true;
          const queued = (pages[0]?.active ?? []).filter((row) => row.state === "queued").length;
          const nextCursor = pages.at(-1)?.next_cursor ?? null;
          const rowProps = {
            rows,
            clock,
            menuOf: (row: Evaluation) => menuOf(row, { workerRunning }),
            actionable: permissions.manage,
            busy: pending,
            openMenuOf: preview?.openMenuOf ?? null,
          };
          const uploadButton = (variant: "primary" | "secondary") => (
            <Button
              variant={variant}
              onClick={() => {
                setUploading(true);
              }}
            >
              파일 올리기
            </Button>
          );
          const createButton = (
            <Button
              variant="secondary"
              onClick={() => {
                setCreating(true);
              }}
            >
              평가 세트 생성
            </Button>
          );
          const setProps = {
            sets: setRows,
            clock,
            actionable: permissions.manage,
            busy: pending,
            onDelete: (set: EvaluationSet) => {
              setDeleting({ kind: "set", set });
            },
          };
          return (
            <>
              {workerRunning ? null : (
                <Alert tone="warning" title="평가를 돌리는 worker가 떠 있지 않다">
                  {queued > 0
                    ? `기다리는 평가 ${String(queued)}개는 worker를 띄우면 차례로 돈다.`
                    : "평가를 시작하면 줄에 서고, worker를 띄우면 돈다."}
                </Alert>
              )}
              {empty ? (
                <EmptyStart
                  action={
                    permissions.manage ? (
                      <>
                        {uploadButton("primary")}
                        {createButton}
                      </>
                    ) : null
                  }
                />
              ) : (
                <>
                  <Tabs
                    label="평가 메뉴"
                    idPrefix={TAB_PREFIX}
                    panelId={PANEL_ID}
                    items={[
                      { key: "evaluations", label: "평가", count: total },
                      { key: "sets", label: "평가 세트", count: setRows.length },
                    ]}
                    selected={tab}
                    onSelect={onTabChange}
                  />
                  {permissions.manage ? null : (
                    <p className="text-small text-text-muted">
                      보기 권한만 있어 평가를 시작하거나 고칠 수 없다. 결과는 볼 수 있다.
                    </p>
                  )}
                  <div
                    role="tabpanel"
                    id={PANEL_ID}
                    aria-labelledby={tabId(TAB_PREFIX, tab)}
                    className="flex flex-col gap-4"
                  >
                    {tab === "evaluations" ? (
                      <>
                        {rows.length === 0 ? (
                          <EmptyLine icon="clipboard-check" iconSize="16">
                            평가가 없다
                          </EmptyLine>
                        ) : (
                          <>
                            <EvaluationTable {...rowProps} />
                            <EvaluationLines {...rowProps} />
                          </>
                        )}
                        {nextCursor === null ? null : (
                          <div className="flex justify-center">
                            <Button
                              variant="secondary"
                              disabled={read.isValidating}
                              onClick={onMore}
                            >
                              더 보기
                            </Button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-body text-text-muted">
                            저장할 때마다 판이 오르고 옛 판은 남는다.
                          </p>
                          {permissions.manage ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {uploadButton("secondary")}
                              {createButton}
                            </div>
                          ) : null}
                        </div>
                        {setRows.length === 0 ? (
                          <EmptyLine icon="clipboard-check" iconSize="16">
                            평가 세트가 없다
                          </EmptyLine>
                        ) : (
                          <>
                            <EvaluationSetTable {...setProps} />
                            <EvaluationSetLines {...setProps} />
                          </>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          );
        }}
      </ReadSection>
      {uploading ? (
        <EvaluationUploadDialog
          sets={sets.data ?? []}
          actions={upload}
          onSaved={() => {
            setUploading(false);
            onTabChange("sets");
          }}
          onClose={() => {
            setUploading(false);
          }}
        />
      ) : null}
      {creating ? (
        <CreateEvaluationSetDialog
          onCreate={createSet}
          onCreated={(set) => {
            setCreating(false);
            onOpenSet(set.id);
          }}
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}
      {deleting === null ? null : (
        <DeleteTargetDialog
          target={deleting}
          clock={clock}
          actions={actions}
          onClose={() => {
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}

/** 평가 세트가 하나도 없을 때 무엇부터 해야 하는지(그림 empty). */
function EmptyStart({ action }: { readonly action: ReactNode }) {
  return (
    <section
      aria-labelledby="evaluation-empty"
      className="flex flex-col gap-1 border-t border-border pt-6"
    >
      <h2 id="evaluation-empty" className="text-body font-semibold">
        평가 세트가 없다
      </h2>
      <p className="text-body text-text-muted">
        평가 세트는 에이전트에게 보낼 질문과 답을 확인할 검사를 묶은 것이다. 하나를 만들면
        에이전트와 모델을 골라 평가를 시작할 수 있다.
      </p>
      {action === null ? null : <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
    </section>
  );
}

function DeleteTargetDialog({
  target,
  clock,
  actions,
  onClose,
}: {
  readonly target: DeleteTarget;
  readonly clock: Intl.DateTimeFormat;
  readonly actions: EvaluationHomeActions;
  readonly onClose: () => void;
}) {
  if (target.kind === "set") {
    const { set } = target;
    return (
      <ConfirmDeleteDialog
        title="평가 세트를 삭제한다"
        fields={[
          { term: "이름", value: set.name },
          { term: "최신 판", value: `판 ${String(set.version)}` },
          { term: "항목", value: `${String(set.item_count)}개` },
        ]}
        message="평가 세트와 그 판이 모두 지워지고 되돌릴 수 없다."
        confirmLabel="평가 세트 삭제"
        failureTitle="평가 세트를 지우지 못했다"
        onConfirm={() => actions.removeSet(set.id)}
        onClose={onClose}
      />
    );
  }
  const { row } = target;
  const { unit } = slotWords(row.rounds);
  const state = `${stateLabel(row.state)}, ${finishedSentence(row)}`;
  return (
    <ConfirmDeleteDialog
      title="평가를 삭제한다"
      fields={[
        { term: "시작한 때", value: formatMinute(clock, row.started_at), face: "mono" },
        { term: "평가 세트", value: `${row.set_name} 판 ${String(row.version)}` },
        { term: "모델", value: row.model, face: "mono" },
        { term: "상태", value: state },
      ]}
      message={
        row.finished_count === 0
          ? "평가의 결과가 지워지고 되돌릴 수 없다. 평가 세트는 남는다."
          : `평가의 결과와 판정, 끝난 ${String(row.finished_count)}${unit}의 실행 기록이 함께 지워지고 되돌릴 수 없다. 평가 세트는 남는다.`
      }
      confirmLabel="평가 삭제"
      failureTitle="평가를 지우지 못했다"
      onConfirm={() => actions.remove(row.id)}
      onClose={onClose}
    />
  );
}
