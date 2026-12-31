// 평가 둘 견주기와 보고서 내려받기의 페이지 시험이 함께 쓰는 값. 응답 본문은 생성 타입으로 적어 계약이 바뀌면 컴파일에서
// 깨진다. 값은 그림 compare 의 것이다.

import type { components } from "@agent-os/api-client";
import type { Evaluation } from "../api/evaluations";
import { evaluation } from "./evaluations";

type Comparison = components["schemas"]["EvaluationComparison"];
type ComparedItem = components["schemas"]["EvaluationComparedItem"];
type AccuracySide = components["schemas"]["EvaluationComparedAccuracySide"];

/** 견줄 평가(gpt-oss-20b)와 기준(claude-opus-5)의 식별자. */
export const OTHER_ID = "11111111-0000-4000-8000-000000000001";
export const BASE_ID = "11111111-0000-4000-8000-000000000002";

export function otherRow(changes: Partial<Evaluation> = {}): Evaluation {
  return evaluation({
    id: OTHER_ID,
    model: "gpt-oss-20b",
    judge_model: "claude-opus-5-5",
    slot_count: 155,
    finished_count: 155,
    criterion_count: 50,
    accuracy: { correct: 25, counted: 32, unjudged: 17 },
    ...changes,
  });
}

export function baseRow(changes: Partial<Evaluation> = {}): Evaluation {
  return evaluation({
    id: BASE_ID,
    model: "claude-opus-5",
    judge_model: "claude-opus-5-5",
    started_at: "2026-12-21T19:20:00Z",
    slot_count: 155,
    finished_count: 155,
    criterion_count: 50,
    accuracy: { correct: 46, counted: 50, unjudged: 0 },
    ...changes,
  });
}

export function comparedItem(changes: Partial<ComparedItem> = {}): ComparedItem {
  return {
    item_id: "priv-01",
    type: "개인정보",
    request: "어린이의 정보를 처리할 때 누구에게 동의를 받나요?",
    base: { good: 1, measured: 1, failed: 0 },
    other: { good: 1, measured: 1, failed: 0 },
    change: "same",
    ...changes,
  };
}

function accuracySide(changes: Partial<AccuracySide> = {}): AccuracySide {
  return {
    numerator: 46,
    denominator: 50,
    judged_by_model: 50,
    judged_by_human: 0,
    unjudged: 0,
    no_answer: 0,
    not_judged: 0,
    tool_failure_judged: 0,
    ...changes,
  };
}

const NO_NOTICES: Comparison["notices"] = {
  version_differs: false,
  judge_differs: false,
  human_verdicts_differ: false,
  tool_failures: false,
  settings_changed: false,
};

export const ALL_NOTICES: Comparison["notices"] = {
  version_differs: true,
  judge_differs: true,
  human_verdicts_differ: true,
  tool_failures: true,
  settings_changed: true,
};

export function comparisonNumbers(
  changes: Partial<Comparison["numbers"]> = {},
): Comparison["numbers"] {
  return {
    accuracy: {
      base: accuracySide(),
      other: accuracySide({ numerator: 25, denominator: 32, judged_by_model: 32, unjudged: 17 }),
      difference: 25 / 32 - 46 / 50,
    },
    search_hit: {
      base: { numerator: 143, denominator: 154 },
      other: { numerator: 132, denominator: 150 },
      difference: 132 / 150 - 143 / 154,
    },
    source_hit: {
      base: { numerator: 139, denominator: 154 },
      other: { numerator: 123, denominator: 150 },
      difference: 123 / 150 - 139 / 154,
    },
    ungrounded: {
      base: { numerator: 2, denominator: 50 },
      other: { numerator: 4, denominator: 32 },
      difference: 4 / 32 - 2 / 50,
    },
    failed: { base: 1, other: 3, difference: 2 },
    duration_ms: { base: 1_864_000, other: 3_138_000, difference: 1_274_000 },
    tokens: { base: 2_187_900, other: 2_612_480, difference: 424_580 },
    ...changes,
  };
}

/** 항목 넷(나빠짐, 나아짐, 같음, 견줄 수 없음)이 든 견주기. */
export function comparison(changes: Partial<Comparison> = {}): Comparison {
  return {
    base: baseRow(),
    other: otherRow(),
    notices: NO_NOTICES,
    numbers: comparisonNumbers(),
    types: [
      {
        type: "개인정보",
        base: { numerator: 25, denominator: 26 },
        other: { numerator: 22, denominator: 26 },
      },
      { type: null, base: { numerator: 21, denominator: 28 }, other: null },
    ],
    counts: { all: 4, worse: 1, better: 1, same: 1, incomparable: 1 },
    items: [
      comparedItem({
        item_id: "open-07",
        request: "공공기관은 반드시 가공해 줘야 하나요?",
        other: { good: 0, measured: 1, failed: 0 },
        change: "worse",
      }),
      comparedItem({
        item_id: "cult-03",
        request: "법정손해배상은 얼마까지인가요?",
        base: { good: 0, measured: 1, failed: 0 },
        change: "better",
      }),
      comparedItem(),
      comparedItem({
        item_id: "cons-99",
        request: "새 판에 더한 질문이다",
        base: null,
        change: "incomparable",
      }),
    ],
    ...changes,
  };
}
