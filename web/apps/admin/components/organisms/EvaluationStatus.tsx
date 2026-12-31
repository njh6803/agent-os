// 평가 목록의 상태 칸과 정답률 칸(answer-eval 명세 "상태와 차례", "셈", 그림 Main·home-m). 상태는 아이콘과 글자를 함께
// 쓴다(색만으로 상태를 보이지 않는다). 아이콘은 돌지 않는다. 진행은 화면이 다시 읽어야 바뀐다.
import { Icon, type IconName } from "@agent-os/ui";
import type { Evaluation } from "../../api/evaluations";

const STATE = {
  queued: { icon: "circle", label: "기다리는 중" },
  running: { icon: "loader-circle", label: "도는 중" },
  stopping: { icon: "loader-circle", label: "중지하는 중" },
  finished: { icon: "circle-check", label: "끝남" },
  interrupted: { icon: "circle-pause", label: "중단됨" },
} as const satisfies Record<Evaluation["state"], { icon: IconName; label: string }>;

/** 중단된 까닭 한 줄(명세 "상태와 차례"의 셋). */
const INTERRUPTION = {
  stopped: "운영자가 중지했다",
  restored: "백업을 복원했다",
  account_blocked: "미리 승인한 계정이 막혔거나 '승인 결정' 권한을 잃었다",
} as const satisfies Record<NonNullable<Evaluation["interruption"]>, string>;

/** 상태의 글자. 확인 창이 함께 쓴다. */
export function stateLabel(state: Evaluation["state"]): string {
  return STATE[state].label;
}

/** 자리를 세는 말. 반복이 1회면 "개", 2회 이상이면 "번"이다(명세 "셈"). */
export function slotUnit(rounds: number): "개" | "번" {
  return rounds > 1 ? "번" : "개";
}

/** 상태 칸. 도는 평가는 끝난 수와 진행 막대, 기다리는 평가는 앞의 수, 중단된 평가는 끝난 수와 까닭을 함께 보인다. */
export function EvaluationStatus({ row }: { readonly row: Evaluation }) {
  const { icon, label } = STATE[row.state];
  const active = row.state === "running" || row.state === "stopping";
  const counted = active || row.state === "interrupted";
  const done = row.slot_count === 0 ? 0 : (row.finished_count / row.slot_count) * 100;
  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Icon name={icon} size="14" />
          {label}
        </span>
        {counted ? (
          <span className="font-mono text-mono">
            {row.finished_count} / {row.slot_count}
          </span>
        ) : null}
        {row.state === "queued" && row.ahead !== null && row.ahead > 0 ? (
          <span className="text-text-muted">앞에 {row.ahead}개</span>
        ) : null}
        {row.failed_count > 0 ? (
          <span className="flex items-center gap-1 whitespace-nowrap text-danger">
            <Icon name="circle-x" size="14" />
            실패 {row.failed_count}
          </span>
        ) : null}
      </span>
      {active ? (
        <span
          aria-hidden="true"
          className="block h-progress overflow-hidden rounded-full bg-bg-active"
        >
          <span className="block h-progress bg-text-muted" style={{ width: `${String(done)}%` }} />
        </span>
      ) : null}
      {row.interruption === null ? null : (
        <span className="text-small text-text-muted">{INTERRUPTION[row.interruption]}</span>
      )}
    </span>
  );
}

/**
 * 정답률 칸. 판정 기준이 든 항목이 없으면 그 까닭을, 돌지 않은 자리가 있으면 "끝나면 센다"를 적는다(서버는 둘 다
 * `accuracy` 를 비운다). 판정이 없는 답이 있으면 비율 아래에 그 수를 적는다.
 */
export function EvaluationAccuracy({ row }: { readonly row: Evaluation }) {
  if (row.criterion_count === 0) {
    return <span className="text-text-muted">판정 기준 없음</span>;
  }
  const accuracy = row.accuracy;
  if (accuracy === null) {
    return <span className="text-text-muted">끝나면 센다</span>;
  }
  return (
    <span className="flex flex-col">
      <span className="flex items-center gap-2">
        {accuracy.counted === 0 ? null : (
          <span className="font-mono text-mono font-medium">
            {/* 곱셈을 먼저 한다. 나눈 뒤 곱하면 23/40 이 57.4999…가 되어 보고서(58%)와 어긋난다. */}
            {Math.round((accuracy.correct * 100) / accuracy.counted)}%
          </span>
        )}
        <span className="text-text-muted">
          {accuracy.correct} / {accuracy.counted}
        </span>
      </span>
      {accuracy.unjudged === 0 ? null : (
        <span className="text-small text-text-muted">
          판정 없음 {accuracy.unjudged}
          {slotUnit(row.rounds)}
        </span>
      )}
    </span>
  );
}
