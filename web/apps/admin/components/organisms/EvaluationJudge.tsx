// 판정 화면(answer-eval 티켓 22, 그림 judge-b·judge-closed·judge-done·judge-m). 본문 칸이 `split` 이상이면 목록, 답, 판정의
// 세 열이고 그 미만이면 위아래로 선다. 왼쪽 목록은 접고 펼 수 있고, 손대기 전에는 넓은 폭에서 펴져 있고 좁은 폭에서 접혀
// 있다(그림 judge-m). 읽지 못하면 이미 보인 것을 지우고 실패만 보인다(`.claude/rules/web-admin.md`). 답 하나를 읽지 못하면
// 목록은 남고 답과 판정의 자리에 실패가 선다.
import { Button, Progress } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";
import type { EvaluationDetail } from "../../api/evaluations";
import type {
  AnswerFilter,
  EvaluationAnswer,
  EvaluationAnswers,
  VerdictSave,
} from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { useGuardedRequest } from "../../hooks/useGuardedRequest";
import { AfterDelay } from "../atoms/AfterDelay";
import { TextLink } from "../atoms/TextLink";
import { FailureAlert } from "../molecules/FailureAlert";
import { formatCount, slotWords } from "./evaluationText";
import { JudgeAnswer } from "./JudgeAnswer";
import { afterSave, isSettled, type JudgeSelection, neighborsOf } from "./judgeChoices";
import { JudgeDone } from "./JudgeDone";
import { JudgeList } from "./JudgeList";
import { JudgePanel, type Writable } from "./JudgePanel";
import type { EvaluationPermissions } from "./permissions";
import { ReadSection, type ReadState } from "./ReadSection";

/** 왼쪽 목록. 손대기 전("auto")에는 넓은 폭에서 펴져 있고 좁은 폭에서 접혀 있다. */
export type ListState = "auto" | "open" | "closed";

/** 화면이 함께 읽는 둘. 평가와 지금 거르기의 답의 줄이다. */
export interface JudgeData {
  readonly detail: EvaluationDetail;
  readonly answers: EvaluationAnswers;
}

/** 화면의 쓰기. 응답 뒤에 화면의 것을 다시 읽는 것은 훅의 일이다. */
export interface EvaluationJudgeActions {
  readonly save: (runId: string, verdict: VerdictSave) => Promise<void>;
  readonly revert: (runId: string) => Promise<void>;
}

interface EvaluationJudgeProps extends ReadState<JudgeData> {
  readonly evaluationId: string;
  readonly show: AnswerFilter;
  readonly onShowChange: (show: AnswerFilter) => void;
  /** 여는 답이나 끝난 화면(`judgeSelection`). */
  readonly selection: JudgeSelection;
  /** null 이면 고른 답을 푼다. */
  readonly onSelect: (runId: string | null) => void;
  readonly answer: ReadState<EvaluationAnswer>;
  readonly permissions: EvaluationPermissions;
  readonly actions: EvaluationJudgeActions;
  /** 접은 목록을 사진에 남기려는 스토리가 args 로 준다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`). */
  readonly preview?: { readonly list?: ListState };
}

function writableIn(detail: EvaluationDetail, permissions: EvaluationPermissions): Writable {
  if (!permissions.manage) {
    return "no-permission";
  }
  return isSettled(detail.state) ? "writable" : "unsettled";
}

/** "49개 가운데 2개를 사람이 봤다". 셀 답이 없으면 막대를 두지 않는다. */
function SeenProgress({ data }: { readonly data: JudgeData }) {
  const { all, unseen } = data.answers.counts;
  if (all === 0) {
    return null;
  }
  const { unit, object } = slotWords(data.detail.rounds);
  const seen = all - unseen;
  const label =
    unseen === 0
      ? `${formatCount(all)}${object} 모두 사람이 봤다`
      : `${formatCount(all)}${unit} 가운데 ${formatCount(seen)}${object} 사람이 봤다`;
  return (
    <div style={{ width: 220 }}>
      <Progress value={seen} max={all} label={label} />
    </div>
  );
}

/** 접고 펴는 단추. 손대기 전("auto")에는 폭에 따라 둘 가운데 하나만 보인다. */
function ListToggle({
  list,
  onToggle,
  focusRef,
}: {
  readonly list: ListState;
  readonly onToggle: (list: "open" | "closed") => void;
  readonly focusRef: (element: HTMLButtonElement | null) => void;
}) {
  return (
    <>
      {list === "closed" ? null : (
        <div className={list === "auto" ? "hidden @split:flex" : "flex"}>
          <Button
            ref={focusRef}
            variant="secondary"
            icon="list"
            onClick={() => {
              onToggle("closed");
            }}
          >
            목록 접기
          </Button>
        </div>
      )}
      {list === "open" ? null : (
        <div className={list === "auto" ? "flex @split:hidden" : "flex"}>
          <Button
            ref={focusRef}
            variant="secondary"
            icon="list"
            onClick={() => {
              onToggle("open");
            }}
          >
            목록 펴기
          </Button>
        </div>
      )}
    </>
  );
}

export function EvaluationJudge({
  evaluationId,
  show,
  onShowChange,
  selection,
  onSelect,
  answer,
  permissions,
  actions,
  preview,
  ...read
}: EvaluationJudgeProps) {
  const request = useGuardedRequest();
  const [list, setList] = useState<ListState>(preview?.list ?? "auto");
  const selected = selection.view === "answer" ? selection.selected : null;
  // 접고 편 뒤에는 새로 선 단추에 초점을 둔다. 누른 단추가 사라지면 초점이 문서 처음으로 가서다
  const toggled = useRef(false);
  function focusToggle(element: HTMLButtonElement | null): void {
    if (element !== null && toggled.current) {
      toggled.current = false;
      element.focus();
    }
  }
  const shown = read.error === undefined ? read.data : undefined;
  const resultHref = `/evals/${encodeURIComponent(evaluationId)}`;
  // 저장이 끝난 뒤에 옮길지는 그때 여는 답으로 본다. 화면을 떠났으면 null 이라 옮기지 않는다
  const openRef = useRef<string | null>(null);
  useEffect(() => {
    openRef.current = selected;
    return () => {
      openRef.current = null;
    };
  }, [selected]);
  const noticeText = request.notice === null ? null : describeFailure(request.notice.cause);

  // 저장이 가는 동안에는 다른 답이나 거르기로 가지 않는다. 거기서 낸 판정은 받지 못하고, 저장이 끝나면 화면이 옮겨 입력이
  // 사라진다
  function select(runId: string): void {
    if (!request.pending) {
      onSelect(runId);
    }
  }

  function save(
    data: JudgeData,
    current: EvaluationAnswer,
    { verdict, done }: { readonly verdict: VerdictSave; readonly done: () => void },
  ): void {
    // 저장 뒤에 목록을 다시 읽어도 여는 답이 저절로 바뀌지 않게 먼저 붙잡는다
    onSelect(current.run_id);
    const wasLast = data.answers.counts.unseen === 1 && current.human_verdict === null;
    const next = afterSave(data.answers.answers, current.run_id);
    void request.run(`${current.item_id}의 판정을 저장하지 못했다`, async () => {
      await actions.save(current.run_id, verdict);
      done();
      // 그사이 화면을 떠났거나 주소가 다른 답을 가리키면(뒤로 가기) 그대로 둔다
      if (openRef.current !== current.run_id) {
        return;
      }
      if (wasLast) {
        onSelect(null);
      } else if (next !== null) {
        onSelect(next);
      }
    });
  }

  function revert(current: EvaluationAnswer, done: () => void): void {
    onSelect(current.run_id);
    void request.run(`${current.item_id}의 판정을 되돌리지 못했다`, async () => {
      await actions.revert(current.run_id);
      done();
    });
  }

  function detailColumns(data: JudgeData) {
    const rest = list === "closed" ? "@split:col-span-6" : "@split:col-span-5";
    if (selection.view === "done") {
      return (
        <div className={`min-w-0 ${rest}`}>
          <JudgeDone detail={data.detail} resultHref={resultHref} />
        </div>
      );
    }
    if (selected === null) {
      const loading = data.answers.show !== show;
      return (
        <p className={`text-body text-text-muted ${rest}`}>
          {loading
            ? null
            : data.answers.counts.all === 0
              ? "판정할 답이 없다."
              : "거른 항목이 없다."}
        </p>
      );
    }
    if (answer.error !== undefined) {
      return (
        <div className={`min-w-0 ${rest}`}>
          <FailureAlert title="답을 읽지 못했다" {...describeFailure(answer.error)} />
        </div>
      );
    }
    const current = answer.data;
    if (current === undefined) {
      return (
        <div className={rest}>
          <AfterDelay>
            <Progress label="답을 불러오는 중" />
          </AfterDelay>
        </div>
      );
    }
    const { previous, next } = neighborsOf(data.answers.answers, current.run_id);
    return (
      <>
        <div className={`min-w-0 ${list === "closed" ? "@split:col-span-4" : "@split:col-span-3"}`}>
          {/* 답마다 새로 세워, 앞 답에서 펴거나 접은 조각이 넘어오지 않게 한다 */}
          <JudgeAnswer key={current.run_id} answer={current} rounds={data.detail.rounds} />
        </div>
        <div className="flex min-w-0 flex-col @split:col-span-2">
          <JudgePanel
            answer={current}
            judge={data.detail.judge_model}
            writable={writableIn(data.detail, permissions)}
            pending={request.pending}
            onSave={(verdict, done) => {
              save(data, current, { verdict, done });
            }}
            onRevert={(done) => {
              revert(current, done);
            }}
            onPrevious={
              previous === null
                ? null
                : () => {
                    select(previous);
                  }
            }
            onSkip={
              next === null
                ? null
                : () => {
                    select(next);
                  }
            }
          />
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <TextLink href={resultHref}>
        {shown === undefined
          ? "평가 결과"
          : `${shown.detail.set_name} 판 ${String(shown.detail.version)}`}
      </TextLink>
      <ReadSection
        {...read}
        title="판정"
        description="판정 모델의 판정을 정답률에 센다. 여기서 고치면 고친 것을 센다."
        actions={shown === undefined ? undefined : <SeenProgress data={shown} />}
        actionsWrap="wrap"
        loadingLabel="판정할 답을 불러오는 중"
        failureTitle="판정할 답을 읽지 못했다"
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
        {(data) => (
          <div className="grid grid-cols-1 items-start gap-6 @split:grid-cols-6">
            {/* 접으면 단추 한 줄이 위에 서고 답과 판정이 그 아래 여섯 칸을 쓴다 */}
            <div
              className={`flex min-w-0 flex-col gap-2 ${list === "closed" ? "@split:col-span-6" : "@split:col-span-1"}`}
            >
              <ListToggle
                list={list}
                focusRef={focusToggle}
                onToggle={(next) => {
                  toggled.current = true;
                  setList(next);
                }}
              />
              {list === "closed" ? null : (
                <div className={list === "auto" ? "hidden @split:block" : "block"}>
                  <JudgeList
                    answers={data.answers}
                    show={show}
                    onShowChange={onShowChange}
                    disabled={request.pending}
                    selected={selected}
                    onSelect={select}
                    rounds={data.detail.rounds}
                  />
                </div>
              )}
            </div>
            {detailColumns(data)}
          </div>
        )}
      </ReadSection>
    </div>
  );
}
