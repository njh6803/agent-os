// 항목 표의 칸과 실행 패널의 "검사" 묶음이 읽는 검사 결과(answer-eval 명세 "셈", "화면"의 "검사의 자리", 그림 run-b-items·
// run-item·run-repeat-items). 열은 평가가 가리키는 세트의 판에 든 검사를 따른다. 결과 줄만 보면 모두 실패한 검사의 열이
// 빠진다. 셀 수 있는 회차와 셀 수 없는 회차를 가르는 규칙은 서버의 `agent_os.evaluation.summary.check_results` 와 `agreement`
// 와 같아야 "회차마다 다름" 거르기와 "한결같음" 열이 어긋나지 않는다. 그 규칙이 바뀌면 여기도 바꾼다.
import type { IconName } from "@agent-os/ui";
import type { EvaluationItem, EvaluationItemRow, EvaluationRound } from "../../api/evaluations";

export type CheckKey = "search" | "source" | "tools" | "phrases" | "verdict";

export const CHECK_NAMES = {
  search: "검색",
  source: "출처",
  tools: "도구",
  phrases: "글귀",
  verdict: "판정",
} as const satisfies Record<CheckKey, string>;

/** 그 항목에 그 검사가 있는가. 문서 근거 검사는 "검색"과 "출처" 둘이다. */
export function hasCheck(column: CheckKey, item: EvaluationItem): boolean {
  switch (column) {
    case "search":
    case "source":
      return item.evidence.length > 0;
    case "tools":
      return item.tools.required.length + item.tools.forbidden.length > 0;
    case "phrases":
      return item.phrases.required.length + item.phrases.forbidden.length > 0;
    case "verdict":
      return item.criterion !== null;
  }
}

/** 세트에 든 검사의 열. */
export function checkColumns(items: readonly EvaluationItem[]): readonly CheckKey[] {
  const order = ["search", "source", "tools", "phrases", "verdict"] as const;
  return order.filter((column) => items.some((item) => hasCheck(column, item)));
}

export type Tone = "plain" | "muted" | "success" | "danger" | "warning";

/** 칸 하나의 글. 상태를 색만으로 보이지 않도록 색이 있는 글에는 아이콘이 선다. */
export interface CellText {
  readonly text: string;
  readonly tone: Tone;
  readonly icon: IconName | null;
  /** 판정 칸에서 그 답을 판정한 모델이나 고친 계정의 이름(명세 "모델의 판정과 사람의 판정"). */
  readonly by?: string;
}

export const muted = (text: string): CellText => ({ text, tone: "muted", icon: null });
export const plain = (text: string): CellText => ({ text, tone: "plain", icon: null });
export const good = (text: string): CellText => ({ text, tone: "success", icon: "check" });
export const bad = (text: string): CellText => ({ text, tone: "danger", icon: "x" });
export const failed = (text: string): CellText => ({ text, tone: "danger", icon: "circle-x" });
export const broken = (text: string): CellText => ({
  text,
  tone: "warning",
  icon: "triangle-alert",
});

export const UNCOUNTED = muted("세지 않음");
export const REMAINING = muted("남음");

const NONE = muted("검사 없음");
const NO_CRITERION = muted("기준 없음");

const absent = (column: CheckKey): CellText => (column === "verdict" ? NO_CRITERION : NONE);

/** 판정은 사람의 것이 있으면 사람의 것, 없으면 모델의 것이다(명세 "셈"). */
export function effectiveVerdict(
  round: Pick<EvaluationRound, "verdict" | "human_verdict">,
): boolean | null {
  return round.human_verdict?.correct ?? round.verdict?.correct ?? null;
}

/** 그 회차들의 답을 판정한 쪽. 사람이 고친 답은 계정, 나머지는 판정 모델이고 같은 이름은 한 번만 적는다. */
function judgesOf(rounds: readonly EvaluationRound[], judgeModel: string | null): string {
  const judges = rounds
    .filter((round) => effectiveVerdict(round) !== null)
    .map((round) => round.human_verdict?.account ?? judgeModel ?? "판정 모델");
  return [...new Set(judges)].join(", ");
}

/** 검색 적중의 글. `search` 는 처음 적중한 검색의 차례다. */
export function searchText(round: Pick<EvaluationRound, "evidence" | "search_count">): CellText {
  const found = round.evidence;
  if (found === null) {
    return UNCOUNTED;
  }
  if (found.search !== null) {
    return plain(found.search === 1 ? "첫 검색 적중" : `${String(found.search)}회째 적중`);
  }
  const searched = round.search_count ?? 0;
  return plain(searched === 0 ? "검색하지 않음" : `${String(searched)}회 못 찾음`);
}

const SOURCE_TEXT = {
  hit: "적중",
  other: "다른 출처",
  none: "출처 없음",
} as const satisfies Record<NonNullable<EvaluationRound["source"]>, string>;

/** 답이 있는 회차 하나에서 그 항목에 있는 검사 하나의 칸. */
function answeredCell({
  column,
  round,
  judgeModel,
}: {
  readonly column: CheckKey;
  readonly round: EvaluationRound;
  readonly judgeModel: string | null;
}): CellText {
  switch (column) {
    case "search":
      return round.tool_failure === true ? broken("도구 실패") : searchText(round);
    case "source":
      return round.tool_failure === true || round.source === null
        ? UNCOUNTED
        : plain(SOURCE_TEXT[round.source]);
    case "tools":
      return round.tools === null ? UNCOUNTED : round.tools.passed ? good("맞음") : bad("틀림");
    case "phrases":
      return round.tool_failure === true || round.phrases === null
        ? UNCOUNTED
        : round.phrases.passed
          ? good("맞음")
          : bad("틀림");
    case "verdict": {
      const correct = effectiveVerdict(round);
      if (correct === null) {
        return muted("판정 없음");
      }
      return { ...(correct ? good("맞음") : bad("틀림")), by: judgesOf([round], judgeModel) };
    }
  }
}

interface CellInput {
  readonly column: CheckKey;
  readonly item: EvaluationItem;
  /** 항목의 첫 검사 열인가. 실패한 회차의 "실패"는 첫 열에 선다. */
  readonly first: boolean;
  /** 평가를 시작할 때 고른 판정 모델의 이름. 판정 기준이 없는 세트면 null 이다. */
  readonly judgeModel: string | null;
}

/**
 * 1회만 돌린 평가의 칸. 실패한 회차는 첫 열이 "실패"이고 나머지 열은 "세지 않음"이다(그림 run-b-items). 아직 돌지 않았으면
 * "남음"이고, 항목에 그 검사가 없으면 "검사 없음"이나 "기준 없음"이다.
 */
export function singleCell({
  column,
  item,
  round,
  first,
  judgeModel,
}: CellInput & { readonly round: EvaluationRound }): CellText {
  if (round.attempt === null) {
    return REMAINING;
  }
  if (round.answered !== true) {
    return first ? failed("실패") : UNCOUNTED;
  }
  return hasCheck(column, item) ? answeredCell({ column, round, judgeModel }) : absent(column);
}

/** 그 회차의 검사를 셀 수 있으면 맞았는지, 셀 수 없으면 null 이다. 서버의 `check_results` 와 같은 규칙이다. */
function counted(column: CheckKey, item: EvaluationItem, round: EvaluationRound): boolean | null {
  if (round.answered !== true || !hasCheck(column, item)) {
    return null;
  }
  const searched = round.tool_failure === false;
  switch (column) {
    case "search":
      return searched && round.evidence !== null ? round.evidence.search !== null : null;
    case "source":
      return searched && round.evidence !== null && round.source !== null
        ? round.source === "hit"
        : null;
    case "tools":
      return round.tools === null ? null : round.tools.passed;
    case "phrases":
      return searched && round.phrases !== null ? round.phrases.passed : null;
    // 한결같음은 모델의 판정만 본다(명세 "셈")
    case "verdict":
      return round.verdict === null ? null : round.verdict.correct;
  }
}

/** 여러 회차의 칸에서 모두 같을 때의 말. */
const ALL_WORDS = {
  search: ["모두 적중", "모두 못 찾음", "적중"],
  source: ["모두 적중", "모두 다름", "적중"],
  tools: ["모두 맞음", "모두 틀림", "맞음"],
  phrases: ["모두 맞음", "모두 틀림", "맞음"],
} as const;

/**
 * 반복한 평가의 칸(그림 run-repeat-items). 실패한 회차가 있으면 첫 열이 "1번 실패"다. 판정은 "3번 가운데 2번 맞음"이고, 판정이
 * 없는 회차(실패, 판정 모델이 판정하지 못한 것)는 분모에서 뺀다.
 */
export function repeatCell({
  column,
  item,
  rounds,
  first,
  judgeModel,
}: CellInput & { readonly rounds: readonly EvaluationRound[] }): CellText {
  const done = rounds.filter((round) => round.attempt !== null);
  if (done.length === 0) {
    return REMAINING;
  }
  const lost = done.filter((round) => round.answered !== true).length;
  // 판정 칸은 덮지 않는다. 틀린 수와 판정한 쪽이 사라진다. 실패는 질문 아래의 글이 말한다
  if (first && lost > 0 && column !== "verdict") {
    return failed(`${String(lost)}번 실패`);
  }
  if (!hasCheck(column, item)) {
    return absent(column);
  }
  const answered = done.filter((round) => round.answered === true);
  if (column === "verdict") {
    const judged = answered.map(effectiveVerdict).filter((correct) => correct !== null);
    if (judged.length === 0) {
      return muted("판정 없음");
    }
    const right = judged.filter(Boolean).length;
    const text = `${String(judged.length)}번 가운데 ${String(right)}번 맞음`;
    const cell = right === judged.length ? good(text) : right === 0 ? bad(text) : plain(text);
    return { ...cell, by: judgesOf(answered, judgeModel) };
  }
  const results = answered
    .map((round) => counted(column, item, round))
    .filter((passed) => passed !== null);
  if (results.length === 0) {
    const down = answered.filter((round) => round.tool_failure === true).length;
    return down > 0 ? broken(`${String(down)}번 도구 실패`) : UNCOUNTED;
  }
  const passed = results.filter(Boolean).length;
  const [allPassed, allFailed, some] = ALL_WORDS[column];
  const total = `${String(results.length)}번`;
  if (results.length === rounds.length && passed === results.length) {
    return plain(`${total} ${allPassed}`);
  }
  if (results.length === rounds.length && passed === 0) {
    return plain(`${total} ${allFailed}`);
  }
  return plain(`${String(passed)}번 ${some}`);
}

/** "한결같음" 열. 모든 회차에서 셀 수 있는 검사가 하나도 없으면 "세지 않음"이다. */
export function consistencyCell(
  columns: readonly CheckKey[],
  item: EvaluationItem,
  rounds: readonly EvaluationRound[],
): CellText {
  const comparable = columns
    .map((column) => rounds.map((round) => counted(column, item, round)))
    .filter((results) => results.every((passed) => passed !== null));
  if (comparable.some((results) => new Set(results).size > 1)) {
    return plain("다름");
  }
  return comparable.length > 0 ? plain("같음") : UNCOUNTED;
}

/** 그 회차의 결과가 나온 시도. 실패의 글이 여기 있다. */
export function attemptOfRound(item: Pick<EvaluationItemRow, "attempts">, round: EvaluationRound) {
  return item.attempts.find(
    (attempt) => attempt.round === round.round && attempt.attempt === round.attempt,
  );
}
