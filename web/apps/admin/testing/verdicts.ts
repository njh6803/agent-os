// 판정 화면의 페이지 시험이 쓰는 가짜 값과 가짜 서버. 응답 본문은 생성 타입으로 적어 계약이 바뀌면
// 컴파일에서 깨진다. 거르기와 수는 서버의 규칙(`agent_os.evaluation.answer_admin`)을 따라 센다. 사람의 판정이 있으면 사람의
// 것, 없으면 모델의 것으로 센다.

import type { components } from "@agent-os/api-client";
import { http, HttpResponse } from "msw";
import type {
  AnswerFilter,
  EvaluationAnswer,
  EvaluationAnswerCounts,
  EvaluationAnswerRow,
  VerdictSave,
} from "../api/evaluations";
import { api, envelope, network } from "./network";

/** 판정할 답 하나. 모델이 틀림과 섞임으로 판정했고 사람은 아직 보지 않았다(그림 judge-b). */
export function answer(changes: Partial<EvaluationAnswer> = {}): EvaluationAnswer {
  return {
    run_id: "run-cons-16",
    item_id: "cons-16",
    round: 1,
    type: "소비자",
    request: "표준약관을 마련하라는 권고를 받은 사업자가 넉 달 안에 조치하지 않으면 어떻게 되나요?",
    criterion:
      "권고를 받은 날부터 4개월 안에 조치하지 않으면 표준약관을 제정하거나 개정할 수 있다.",
    expected_documents: ["약관규제법"],
    model: "gpt-oss-20b",
    duration_ms: 18_000,
    record: {
      answer: "공정거래위원회는 그 사업자에게 **시정명령**을 내립니다.",
      pieces: [
        {
          search: 1,
          document: "약관규제법",
          title: "제19조의3(표준약관)",
          updated_at: "2026-08-02",
          text: "공정거래위원회는 사업자가 4개월 이내에 조치하지 않으면 표준약관을 제정할 수 있다.",
        },
        {
          search: 1,
          document: "약관규제법 시행령",
          title: "",
          updated_at: "",
          text: "과태료를 부과한다.",
        },
      ],
      other_results: [{ tool: "get_document", content: "약관규제법 전문" }],
    },
    verdict: {
      correct: false,
      ungrounded: true,
      reason: "시정명령은 검색한 조각에 없고, 관계 부처의 협의가 빠졌다.",
    },
    unjudged_reason: null,
    human_verdict: null,
    ...changes,
  };
}

/** 사람의 판정 하나. */
export function humanVerdict(
  changes: Partial<components["schemas"]["EvaluationHumanVerdict"]> = {},
): components["schemas"]["EvaluationHumanVerdict"] {
  return {
    correct: true,
    ungrounded: false,
    reason: "요지의 내용을 모두 담았다.",
    account: "kim.dev",
    decided_at: "2026-12-23T03:10:00Z",
    ...changes,
  };
}

/** 목록의 줄. 답 하나의 값에서 줄이 드는 칸만 옮긴다. */
export function answerRow(one: EvaluationAnswer): EvaluationAnswerRow {
  const { run_id, item_id, round, request, verdict, human_verdict } = one;
  return { run_id, item_id, round, request, verdict, human_verdict };
}

function counted(one: EvaluationAnswer): boolean | null {
  return one.human_verdict?.correct ?? one.verdict?.correct ?? null;
}

const MATCHES = {
  all: () => true,
  unseen: (one: EvaluationAnswer) => one.human_verdict === null,
  incorrect: (one: EvaluationAnswer) => counted(one) === false,
  unjudged: (one: EvaluationAnswer) => counted(one) === null,
} as const satisfies Record<AnswerFilter, (one: EvaluationAnswer) => boolean>;

function isFilter(value: string): value is AnswerFilter {
  return Object.hasOwn(MATCHES, value);
}

export function answerCounts(answers: readonly EvaluationAnswer[]): EvaluationAnswerCounts {
  const count = (show: AnswerFilter): number => answers.filter(MATCHES[show]).length;
  return {
    all: count("all"),
    unseen: count("unseen"),
    incorrect: count("incorrect"),
    unjudged: count("unjudged"),
  };
}

export interface VerdictServer {
  /** 다음에 읽을 때 보인다. */
  answers: EvaluationAnswer[];
  /** 받은 쓰기. "save <실행> <본문>" 이나 "revert <실행>" 이다. */
  readonly writes: string[];
  /** 목록을 읽은 요청의 `show` 와 `after`. */
  readonly reads: string[];
}

/** 판정할 답의 목록과 답 하나를 답하고, 사람의 판정을 적고 지우는 가짜 서버. `pageSize` 로 목록의 쪽을 자른다. */
export function serveAnswers(
  answers: EvaluationAnswer[],
  { pageSize = 200 }: { readonly pageSize?: number } = {},
): VerdictServer {
  const server: VerdictServer = { answers, writes: [], reads: [] };
  const find = (runId: string): EvaluationAnswer | undefined =>
    server.answers.find((one) => one.run_id === runId);
  const replace = (changed: EvaluationAnswer): void => {
    server.answers = server.answers.map((one) => (one.run_id === changed.run_id ? changed : one));
  };
  const absent = () => HttpResponse.json(envelope("not_found", "그런 답이 없다"), { status: 404 });
  network.use(
    http.get(api("/evaluations/:id/answers"), ({ request }) => {
      const query = new URL(request.url).searchParams;
      const show = query.get("show") ?? "all";
      const after = query.get("after");
      server.reads.push(after === null ? show : `${show} ${after}`);
      const matched = server.answers.filter(MATCHES[isFilter(show) ? show : "all"]);
      const from = after === null ? 0 : Number(after);
      const slice = matched.slice(from, from + pageSize);
      return HttpResponse.json({
        counts: answerCounts(server.answers),
        answers: slice.map(answerRow),
        next_cursor: from + pageSize < matched.length ? String(from + pageSize) : null,
      });
    }),
    http.get(api("/evaluations/:id/answers/:runId"), ({ params }) => {
      const found = find(String(params["runId"]));
      return found === undefined ? absent() : HttpResponse.json(found);
    }),
    http.put(api("/evaluations/:id/answers/:runId/verdict"), async ({ params, request }) => {
      const runId = String(params["runId"]);
      const body: unknown = await request.json();
      server.writes.push(`save ${runId} ${JSON.stringify(body)}`);
      const found = find(runId);
      if (found === undefined || !isSave(body)) {
        return absent();
      }
      replace({
        ...found,
        human_verdict: humanVerdict({
          correct: body.correct,
          ungrounded: body.ungrounded ?? null,
          reason: body.reason,
        }),
      });
      return new Response(null, { status: 204 });
    }),
    http.delete(api("/evaluations/:id/answers/:runId/verdict"), ({ params }) => {
      const runId = String(params["runId"]);
      server.writes.push(`revert ${runId}`);
      const found = find(runId);
      if (found === undefined) {
        return absent();
      }
      replace({ ...found, human_verdict: null });
      return new Response(null, { status: 204 });
    }),
  );
  return server;
}

function isSave(value: unknown): value is VerdictSave {
  return typeof value === "object" && value !== null && "correct" in value;
}
