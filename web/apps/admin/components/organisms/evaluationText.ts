// 평가 화면의 글과 판단(answer-eval 명세 "셈", "상태와 차례", "미리 승인"). 첫 화면, 결과 화면, 견주기 화면이 함께 쓴다. 백분율과
// 걸린 시간은 보고서 파일(`agent_os.evaluation.report_layout`)과 같게 반올림한다. 문장은 화면의 것이라 보고서와 다를 수 있다.
import type { Evaluation, EvaluationAttempt } from "../../api/evaluations";
import type { EvaluationPermissions } from "./permissions";

/** 자리를 세는 말. 반복 1회면 "개", 2회 이상이면 "번"이고 뒤의 조사가 받침을 따른다. */
export interface SlotWords {
  readonly unit: "개" | "번";
  readonly subject: "개가" | "번이";
  readonly topic: "개는" | "번은";
  readonly object: "개를" | "번을";
  /** 문장 끝의 "~이다". */
  readonly is: "개다" | "번이다";
}

export function slotWords(rounds: number): SlotWords {
  return rounds > 1
    ? { unit: "번", subject: "번이", topic: "번은", object: "번을", is: "번이다" }
    : { unit: "개", subject: "개가", topic: "개는", object: "개를", is: "개다" };
}

const COUNT_WORDS = ["한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"] as const;

/** "세 회차", "세 번"처럼 수를 말로 적는다. 말이 없는 수는 숫자로 적는다. */
export function countWord(count: number): string {
  return COUNT_WORDS[count - 1] ?? String(count);
}

/** 세 자리마다 쉼표를 둔다. */
export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * 비율의 백분율. 곱셈을 먼저 한다. 나눈 뒤 곱하면 23/40 이 57.4999…가 되어 보고서(58%)와 어긋난다. 분모가 0이면 부르는
 * 쪽이 백분율을 적지 않는다.
 */
export function percentOf(numerator: number, denominator: number): number {
  return Math.round((numerator * 100) / denominator);
}

/** 딱 절반이면 짝수로 반올림한다. 보고서를 만드는 파이썬의 `round` 가 그렇게 한다. */
function roundHalfToEven(value: number): number {
  const rounded = Math.round(value);
  return value % 1 === 0.5 && rounded % 2 === 1 ? rounded - 1 : rounded;
}

/** "2시간 38분 4초". 0인 시와 분은 빼고 초는 늘 적는다. */
export function formatDuration(milliseconds: number): string {
  const total = roundHalfToEven(milliseconds / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const parts = [
    hours > 0 ? `${String(hours)}시간` : null,
    minutes > 0 ? `${String(minutes)}분` : null,
    `${String(total % 60)}초`,
  ];
  return parts.filter((part) => part !== null).join(" ");
}

/** "44분"처럼 남은 때를 분까지 적는다. 1분이 안 되는 것도 1분으로 적는다. */
export function formatRemaining(seconds: number): string {
  const total = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) {
    return `${String(minutes)}분`;
  }
  return minutes === 0 ? `${String(hours)}시간` : `${String(hours)}시간 ${String(minutes)}분`;
}

/** 중단된 까닭 한 줄(명세 "상태와 차례"의 셋). */
const INTERRUPTION = {
  stopped: "운영자가 중지했다",
  restored: "백업을 복원했다",
  account_blocked: "미리 승인한 계정이 막혔거나 '승인 결정' 권한을 잃었다",
} as const satisfies Record<NonNullable<Evaluation["interruption"]>, string>;

export function interruptionReason(cause: NonNullable<Evaluation["interruption"]>): string {
  return INTERRUPTION[cause];
}

/** 실행이 실패한 원인의 이름. 보고서 파일(`agent_os.evaluation.report_layout`)의 말과 같다. */
const CAUSES = {
  conversation_summary: "대화 요약 실패",
  timeout: "시간 초과",
  tool_connection: "도구 서버에 붙지 못함",
  model_call: "모델 호출 실패",
  tool_failure: "도구 실행 실패",
  loop_limit: "턴의 끝을 넘김",
  resume_mismatch: "이어 돌리기가 앞 실행과 어긋남",
  agent_code: "에이전트 코드의 오류",
  login_required: "로그인이 필요함",
  other: "그 밖의 원인",
  not_started: "시작하지 못함",
  cut_off: "도중에 끊김",
} as const satisfies Record<NonNullable<EvaluationAttempt["failure_cause"]>, string>;

export function failureCauseName(cause: NonNullable<EvaluationAttempt["failure_cause"]>): string {
  return CAUSES[cause];
}

/** "assistant 0.1.0". 판을 모르면 이름만이다. */
export function agentWithVersion(detail: {
  readonly agent: string;
  readonly conditions: { readonly agent_version: string | null };
}): string {
  const version = detail.conditions.agent_version;
  return version === null ? detail.agent : `${detail.agent} ${version}`;
}

/** "155개 가운데 24개가 끝났다". */
export function finishedSentence(
  row: Pick<Evaluation, "rounds" | "finished_count" | "slot_count">,
): string {
  const { unit, subject } = slotWords(row.rounds);
  return `${formatCount(row.slot_count)}${unit} 가운데 ${formatCount(row.finished_count)}${subject} 끝났다`;
}

/**
 * 이어 돌리기와 다시 돌리기를 할 수 있는 계정인가. 둘 다 미리 승인한 도구를 다시 부르므로, 그런 평가에는 '승인 결정'
 * 권한도 있어야 한다(명세 "미리 승인"의 "권한"). '평가 관리'는 부르는 쪽이 함께 본다.
 */
export function mayRerun(
  row: Pick<Evaluation, "has_approved_tools">,
  permissions: EvaluationPermissions,
): boolean {
  return !row.has_approved_tools || permissions.decideApprovals;
}

/** 다시 돌리기가 할 일의 수("실행 2개, 판정 1개"). 할 것이 없으면 null 이다. */
export function retryWork(
  row: Pick<Evaluation, "rounds" | "retry_runs" | "retry_verdicts">,
): string | null {
  const { unit } = slotWords(row.rounds);
  const work = [
    row.retry_runs > 0 ? `실행 ${String(row.retry_runs)}${unit}` : null,
    row.retry_verdicts > 0 ? `판정 ${String(row.retry_verdicts)}${unit}` : null,
  ].filter((part) => part !== null);
  return work.length === 0 ? null : work.join(", ");
}

/**
 * 이 평가를 다른 평가와 견줄 수 없는 까닭. 견줄 수 있으면 null 이다. 서버가 거절하는 조건(명세 "평가 둘 견주기")과 같다.
 * 짝이 같은 세트인지는 고르는 자리가 따로 본다.
 */
export function incomparableReason(
  row: Pick<Evaluation, "state" | "finished_count" | "slot_count">,
): string | null {
  if (row.state === "queued" || row.state === "running" || row.state === "stopping") {
    return "아직 끝나지 않았다";
  }
  return row.finished_count < row.slot_count ? "돌지 않은 자리가 있다" : null;
}
