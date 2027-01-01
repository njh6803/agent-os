// 결과 화면 요약 탭의 "숫자" 표의 줄(answer-eval 명세 "셈", "그린 화면과 달라지는 것", 그림 run-b·run-live-sum). 줄은
// 이름과 값과 "무엇을 센 것인가" 한 글이다. 서버는 아직 돌지 않은 자리가 있으면 비율을 비워 보내고, 그때 값은 "끝나면 센다"다.
// 도구 호출 검사와 글귀 검사와 근거 없는 문장의 줄은 센 것이 있을 때만 서고, 정답률과 검색 적중과 출처 적중의 줄은 늘
// 서서 센 것이 없으면 "없음"이다.
import type { EvaluationDetail } from "../../api/evaluations";
import { countWord, formatCount, percentOf, slotWords } from "./evaluationText";

/** 표의 한 줄. `face` 가 "word" 면 값은 숫자가 아니라 말("없음", "끝나면 센다")이다. */
export interface SummaryRow {
  readonly name: string;
  readonly value: string;
  readonly face: "number" | "word";
  readonly note: string;
}

type Numbers = EvaluationDetail["numbers"];
type Ratio = NonNullable<Numbers["source_hit"]>;

const PENDING = "끝나면 센다";

function said(name: string, value: string, note: string): SummaryRow {
  return { name, value, face: "word", note };
}

function counted(name: string, value: string, note: string): SummaryRow {
  return { name, value, face: "number", note };
}

/** 백분율 한 줄. 분모가 0이면 "없음"이다. */
function ratioRow(name: string, ratio: Ratio, note: string): SummaryRow {
  return ratio.denominator === 0
    ? said(name, "없음", note)
    : counted(name, `${String(percentOf(ratio.numerator, ratio.denominator))}%`, note);
}

/** 아직 돌지 않은 자리가 있는가. 서버가 비율과 분포를 비워 보낸다. */
export function unfinished(numbers: Numbers): boolean {
  return numbers.types === null;
}

/**
 * 1회면 "150개 가운데 132개", 3회면 "세 회차의 실행 450번 가운데 394번". 분자 뒤에 붙일 말(`slotWords` 의 `unit`,
 * `subject`, `is`)은 뒤의 글에 따라 부르는 쪽이 고른다.
 */
function among(rounds: number, ratio: Ratio, what: string, tail: string): string {
  const { unit } = slotWords(rounds);
  const head = rounds > 1 ? `${countWord(rounds)} 회차의 ${what} ` : "";
  return `${head}${formatCount(ratio.denominator)}${unit} 가운데 ${formatCount(ratio.numerator)}${tail}`;
}

function accuracyNote(detail: EvaluationDetail, ratio: Ratio): string {
  const { rounds, numbers } = detail;
  const { unit, subject, topic, is } = slotWords(rounds);
  const lead = rounds > 1 ? "" : "판정한 ";
  const head = `${lead}${among(rounds, ratio, "답", subject)} 맞다.`;
  const verdicts = numbers.verdicts;
  if (verdicts === null) {
    return head;
  }
  const judged = verdicts.judged_by_model + verdicts.judged_by_human;
  // 아직 돌지 않았거나 판정을 받기 전인 자리
  const waiting = verdicts.criterion_slots - judged - verdicts.no_answer - verdicts.not_judged;
  const marked = `판정 기준이 붙은 것은 ${formatCount(verdicts.criterion_slots)}${is}.`;
  const parts = [
    `모델이 판정 ${formatCount(verdicts.judged_by_model)}${unit}`,
    `사람이 본 것 ${formatCount(verdicts.judged_by_human)}${unit}`,
    verdicts.no_answer > 0
      ? `답이 없어 판정하지 못한 것 ${formatCount(verdicts.no_answer)}${unit}`
      : null,
    verdicts.not_judged > 0
      ? `판정 모델이 판정하지 못한 것 ${formatCount(verdicts.not_judged)}${unit}`
      : null,
    waiting > 0 ? `아직 판정을 받지 않은 것 ${formatCount(waiting)}${unit}` : null,
  ].filter((part) => part !== null);
  const tool =
    verdicts.tool_failure_judged > 0
      ? ` 이 가운데 ${formatCount(verdicts.tool_failure_judged)}${topic} 검색 도구가 실패한 채로 낸 답이다.`
      : "";
  return `${head} ${marked} ${parts.join(", ")}.${tool}`;
}

/** 정답률과 그 옆의 줄(모델과 사람의 판정이 같음, 근거 없는 문장). 판정 화면의 끝난 화면도 이 줄을 보인다. */
export function judgedRows(detail: EvaluationDetail): SummaryRow[] {
  const { numbers, rounds, criterion_count: criteria } = detail;
  if (criteria === 0) {
    return [said("정답률", "없음", "판정 기준이 붙은 항목이 없다.")];
  }
  const accuracy = numbers.accuracy;
  if (accuracy === null) {
    return [
      said("정답률", PENDING, "판정 모델의 판정을 센다. 사람이 고친 답은 사람의 판정을 센다."),
    ];
  }
  const { unit, is } = slotWords(rounds);
  const rows = [ratioRow("정답률", accuracy, accuracyNote(detail, accuracy))];
  const agreement = numbers.human_agreement;
  if (agreement !== null) {
    rows.push(
      ratioRow(
        "모델과 사람의 판정이 같음",
        agreement,
        `${formatCount(agreement.denominator)}${unit} 가운데 ${formatCount(agreement.numerator)}${unit}에서 판정 모델과 사람이 같은 판정을 했다. 사람이 골라 본 답만 센 값이라, 판정 모델이 맞는 비율로 읽지 않는다.`,
      ),
    );
  }
  const ungrounded = numbers.ungrounded;
  if (ungrounded !== null && ungrounded.denominator > 0) {
    rows.push(
      ratioRow(
        "근거 없는 문장이 섞인 답",
        ungrounded,
        `판정한 ${formatCount(ungrounded.denominator)}${unit} 가운데 ${formatCount(ungrounded.numerator)}${is}.`,
      ),
    );
  }
  return rows;
}

const UNCOUNTED_EVIDENCE = "문서 근거 검사를 센 실행이 없다.";

function searchRow(detail: EvaluationDetail): SummaryRow {
  const hit = detail.numbers.search_hit;
  if (hit === null) {
    return said("검색 적중", PENDING, "검색 결과에 기대한 근거가 있던 실행의 비율이다.");
  }
  const ratio = { numerator: hit.first + hit.later, denominator: hit.denominator };
  if (ratio.denominator === 0) {
    return said("검색 적중", "없음", UNCOUNTED_EVIDENCE);
  }
  return ratioRow(
    "검색 적중",
    ratio,
    `${among(detail.rounds, ratio, "실행", slotWords(detail.rounds).unit)}에서 기대한 근거를 찾았다. 첫 검색 ${formatCount(hit.first)}, 다시 검색 ${formatCount(hit.later)}.`,
  );
}

/** 검색 결과에 없는 출처를 적은 답. 세지 않았으면 그 까닭을 적고, 아직 센 적이 없으면 빈 글이다. */
function unlistedNote(numbers: Numbers, rounds: number): string {
  if (!numbers.unlisted_source_counted) {
    return "검색 결과에 없는 출처를 적은 답은 세지 않았다(읽는 법이 없거나 출처 줄을 모양만으로 알아볼 수 없다).";
  }
  const unlisted = numbers.unlisted_source;
  if (unlisted === null) {
    return "";
  }
  const { unit, is } = slotWords(rounds);
  return `검색 결과에 없는 출처를 적은 답은 ${formatCount(unlisted.denominator)}${unit} 가운데 ${formatCount(unlisted.numerator)}${is}.`;
}

function sourceRow(detail: EvaluationDetail): SummaryRow {
  const { numbers, rounds } = detail;
  const hit = numbers.source_hit;
  if (hit === null) {
    return said("출처 적중", PENDING, "답이 기대한 문서를 출처로 적은 실행의 비율이다.");
  }
  const lead =
    hit.denominator === 0
      ? UNCOUNTED_EVIDENCE
      : `${among(rounds, hit, "실행", slotWords(rounds).subject)} 기대한 문서를 출처로 적었다.`;
  const note = [lead, unlistedNote(numbers, rounds)].filter((part) => part !== "").join(" ");
  return ratioRow("출처 적중", hit, note);
}

/** 도구 호출 검사와 글귀 검사. 그 검사가 든 세트에만 선다. */
function checkRows(detail: EvaluationDetail): SummaryRow[] {
  const { tool_check: tool, phrase_check: phrase } = detail.numbers;
  const { unit, subject } = slotWords(detail.rounds);
  const rows: SummaryRow[] = [];
  if (tool !== null && tool.denominator > 0) {
    rows.push(
      ratioRow(
        "도구 호출 검사",
        tool,
        `${formatCount(tool.denominator)}${unit} 가운데 ${formatCount(tool.numerator)}${subject} 꼭 불러야 하는 도구를 부르고 부르면 안 되는 도구를 부르지 않았다.`,
      ),
    );
  }
  if (phrase !== null && phrase.denominator > 0) {
    rows.push(
      ratioRow(
        "글귀 검사",
        phrase,
        `${formatCount(phrase.denominator)}${unit} 가운데 ${formatCount(phrase.numerator)}${unit}의 답이 들어 있어야 하는 말을 담고 들어 있으면 안 되는 말을 담지 않았다.`,
      ),
    );
  }
  return rows;
}

/** 실패한 자리의 수와, 처음에 실패한 수와 다시 돌린 수(또는 답을 얻지 못한 수), 도구 실패. */
function failureRow(detail: EvaluationDetail): SummaryRow {
  const { numbers, rounds, failed_count: failed } = detail;
  const { unit, subject, topic } = slotWords(rounds);
  const notes: string[] = [];
  if (numbers.rerun_count > 0) {
    // 도구 실패만 다시 돌린 평가에는 처음에 답 없이 끝난 자리가 없다
    const first =
      numbers.first_failed_count > 0
        ? `처음에 ${formatCount(numbers.first_failed_count)}${subject} 실패해`
        : "처음에 실패한 것은 없고";
    notes.push(`${first} ${formatCount(numbers.rerun_count)}번 다시 돌렸다.`);
  } else if (unfinished(numbers)) {
    notes.push(
      `지금까지 끝난 ${formatCount(detail.finished_count)}${unit} 가운데 답을 얻지 못한 수다.`,
    );
  } else {
    notes.push(
      `${formatCount(detail.slot_count)}${unit} 가운데 ${formatCount(failed)}${topic} 답을 얻지 못했다. 다시 돌린 수 0.`,
    );
  }
  if (numbers.tool_failures > 0) {
    const times = `${formatCount(numbers.tool_failures)}번`;
    // 덜 돈 평가는 글귀 검사의 수가 비어 와서 세트에 그 검사가 있는지 모른다. 무엇에서 빼는지를 말하지 않는다
    const phrased = (numbers.phrase_check?.denominator ?? 0) > 0;
    notes.push(
      unfinished(numbers)
        ? `검색 도구가 실패한 실행이 ${times} 있다.`
        : `검색 도구가 실패한 실행 ${times}은 ${phrased ? "적중과 글귀 검사" : "적중"}에서 빼고 센다.`,
    );
  }
  return counted("실패", `${formatCount(failed)}${unit}`, notes.join(" "));
}

function tokenRow(detail: EvaluationDetail): SummaryRow {
  const { numbers } = detail;
  const judge = numbers.judge_input_tokens + numbers.judge_output_tokens;
  const note = [
    `${unfinished(numbers) ? "지금까지 쓴 " : ""}입력 ${formatCount(numbers.input_tokens)}, 출력 ${formatCount(numbers.output_tokens)}.`,
    `도구 호출 ${formatCount(numbers.tool_call_count)}번, 모델 호출 ${formatCount(numbers.model_call_count)}번.`,
    detail.judge_model !== null && judge > 0
      ? `판정 모델이 쓴 ${formatCount(judge)}은 따로다.`
      : "",
  ]
    .filter((part) => part !== "")
    .join(" ");
  return counted("토큰", formatCount(numbers.input_tokens + numbers.output_tokens), note);
}

const TYPE_NOTE = "판정은 빼고, 코드가 하는 검사에 모두 맞은 것을 센다.";

export { TYPE_NOTE };

/**
 * "숫자" 표의 줄. 아직 돌지 않은 자리가 있으면 유형별 비율도 이 표의 한 줄이다(그림 run-live-sum). 반복한 평가의 한결같음은
 * 표가 따로 서고(그림 run-repeat), 여기에는 1회면 "없음"이, 아직 돌지 않았으면 "끝나면 센다"가 선다.
 */
export function summaryRows(detail: EvaluationDetail): readonly SummaryRow[] {
  const { numbers, rounds } = detail;
  const pending = unfinished(numbers);
  const rows = [...judgedRows(detail), searchRow(detail), sourceRow(detail), ...checkRows(detail)];
  if (pending) {
    rows.push(said("유형별 기대대로 답한 비율", PENDING, TYPE_NOTE));
  }
  rows.push(failureRow(detail));
  if (rounds === 1 && !pending) {
    rows.push(said("한결같음", "없음", "1회만 돌려 재지 않았다."));
  } else if (rounds > 1 && numbers.consistency === null) {
    rows.push(said("한결같음", PENDING, "모든 회차의 결과가 같은 항목의 비율이다."));
  }
  rows.push(tokenRow(detail));
  return rows;
}
