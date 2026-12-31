// 평가 화면의 페이지 시험이 함께 쓰는 가짜 서버와 값. 응답 본문은 생성 타입으로 적어 계약이 바뀌면 컴파일에서 깨진다.

import type { components } from "@agent-os/api-client";
import { http, HttpResponse } from "msw";
import type {
  Evaluation,
  EvaluationDetail,
  EvaluationPage,
  EvaluationSet,
} from "../api/evaluations";
import { api, network } from "./network";

/** 끝난 평가 하나. 판정 기준이 없는 세트를 한 번 돌린 것이다. */
export function evaluation(changes: Partial<Evaluation> = {}): Evaluation {
  return {
    id: "11111111-0000-4000-8000-000000000001",
    set_id: "22222222-0000-4000-8000-000000000001",
    set_name: "공개 문서 질문",
    version: 3,
    agent: "assistant",
    model: "claude-opus-5",
    judge_model: null,
    rounds: 1,
    state: "finished",
    interruption: null,
    ahead: null,
    started_at: "2026-12-22T21:04:00Z",
    started_by: "kim.dev",
    slot_count: 2,
    finished_count: 2,
    failed_count: 0,
    criterion_count: 0,
    retry_runs: 0,
    retry_verdicts: 0,
    has_approved_tools: false,
    accuracy: null,
    ...changes,
  };
}

/** 평가 세트 하나. */
export function evaluationSet(changes: Partial<EvaluationSet> = {}): EvaluationSet {
  return {
    id: "22222222-0000-4000-8000-000000000001",
    name: "공개 문서 질문",
    version: 3,
    item_count: 155,
    criterion_count: 50,
    saved_at: "2026-12-20T15:12:00Z",
    saved_by: "kim.dev",
    evaluation_count: 0,
    has_reading: true,
    ...changes,
  };
}

export interface EvaluationServer {
  /** 도는 것과 기다리는 것. 다음에 읽을 때 보인다. */
  active: Evaluation[];
  /** 나머지. 최근에 시작한 것부터다. */
  evaluations: Evaluation[];
  sets: EvaluationSet[];
  worker_running: boolean;
  /** 평가 목록을 읽은 요청들의 `after` 질의. 첫 쪽은 null 이다. */
  readonly reads: (string | null)[];
  /** 받은 쓰기. "stop <식별자>" 처럼 적는다. */
  readonly writes: string[];
}

interface Options {
  readonly active?: Evaluation[];
  readonly evaluations?: Evaluation[];
  readonly sets?: EvaluationSet[];
  readonly worker_running?: boolean;
  /** 평가의 수. 주지 않으면 도는 것과 나머지의 합이다. */
  readonly total?: number;
  readonly pageSize?: number;
}

/**
 * 평가 목록과 평가 세트 목록을 돌려주고 쓰기를 `writes` 에 적는 가짜 서버. 쓰기의 성공은 기본이고, 실패를 보려는 시험이
 * `network.use` 로 덮는다.
 */
export function serveEvaluations({
  active = [],
  evaluations = [evaluation()],
  sets = [evaluationSet()],
  worker_running = true,
  total,
  pageSize = 50,
}: Options = {}): EvaluationServer {
  const server: EvaluationServer = {
    active,
    evaluations,
    sets,
    worker_running,
    reads: [],
    writes: [],
  };
  const all = (): Evaluation[] => [...server.active, ...server.evaluations];
  const find = (id: string): Evaluation => all().find((one) => one.id === id) ?? evaluation({ id });
  network.use(
    http.get(api("/evaluations"), ({ request }) => {
      const after = new URL(request.url).searchParams.get("after");
      server.reads.push(after);
      const from = after === null ? 0 : Number(after);
      const slice = server.evaluations.slice(from, from + pageSize);
      const page: EvaluationPage = {
        worker_running: server.worker_running,
        total: total ?? all().length,
        active: server.active,
        evaluations: slice,
        next_cursor: from + pageSize < server.evaluations.length ? String(from + pageSize) : null,
      };
      return HttpResponse.json(page);
    }),
    http.get(api("/evaluation-sets"), () => {
      const body: components["schemas"]["EvaluationSetList"] = { evaluation_sets: server.sets };
      return HttpResponse.json(body);
    }),
    http.post(api("/evaluations/:id/stop"), ({ params }) => {
      const id = String(params["id"]);
      server.writes.push(`stop ${id}`);
      return HttpResponse.json(find(id), { status: 202 });
    }),
    http.post(api("/evaluations/:id/resume"), ({ params }) => {
      const id = String(params["id"]);
      server.writes.push(`resume ${id}`);
      return HttpResponse.json(find(id), { status: 202 });
    }),
    http.post(api("/evaluations/:id/retry"), ({ params }) => {
      const id = String(params["id"]);
      server.writes.push(`retry ${id}`);
      return HttpResponse.json(find(id), { status: 202 });
    }),
    http.delete(api("/evaluations/:id"), ({ params }) => {
      const id = String(params["id"]);
      server.writes.push(`delete ${id}`);
      server.evaluations = server.evaluations.filter((one) => one.id !== id);
      return new Response(null, { status: 204 });
    }),
    http.delete(api("/evaluation-sets/:id"), ({ params }) => {
      const id = String(params["id"]);
      server.writes.push(`delete-set ${id}`);
      server.sets = server.sets.filter((one) => one.id !== id);
      return new Response(null, { status: 204 });
    }),
  );
  return server;
}

/** 끝난 평가 하나의 결과. 판정 기준이 붙은 항목 50개가 든 155개를 한 번 돌렸고, 다시 돌릴 것이 없다(그림 run-b). */
export function evaluationDetail(changes: Partial<EvaluationDetail> = {}): EvaluationDetail {
  return {
    ...evaluation({
      model: "gpt-oss-20b",
      judge_model: "claude-opus-5",
      slot_count: 155,
      finished_count: 155,
      failed_count: 3,
      criterion_count: 50,
      has_approved_tools: true,
      accuracy: { correct: 39, counted: 49, unjudged: 1 },
    }),
    worker_running: true,
    conditions: {
      agent_version: "0.1.0",
      model_id: "openai/gpt-oss-20b",
      model_version: "0.1.0",
      model_card: { license: "Apache-2.0", quantization: "MXFP4", gpu: "24GB급" },
      agent_os_version: "0.1.0-rc.9",
      approved_tools: [{ server: "doc-search", tool: "get_document" }],
      judge_model_id: "claude-opus-5-20261101",
      judge_instructions: "너는 AI 에이전트가 낸 답을 판정한다.\n\n1. 답이 맞나(correct).",
    },
    denied_tools: [],
    numbers: evaluationNumbers(),
    unread_pieces: false,
    settings_changed: null,
    judge_changed: null,
    pass_number: 1,
    last_run_by: "kim.dev",
    remaining_seconds: null,
    ...changes,
  };
}

/** 모든 자리를 한 번씩 돌고 판정까지 끝난 평가의 숫자(그림 run-b). */
export function evaluationNumbers(
  changes: Partial<EvaluationDetail["numbers"]> = {},
): EvaluationDetail["numbers"] {
  return {
    search_hit: { first: 117, later: 15, denominator: 150 },
    source_hit: { numerator: 123, denominator: 150 },
    unlisted_source: { numerator: 3, denominator: 150 },
    unlisted_source_counted: true,
    tool_check: { numerator: 0, denominator: 0 },
    phrase_check: { numerator: 0, denominator: 0 },
    consistency: null,
    types: [
      { type: "개인정보", numerator: 22, denominator: 26 },
      { type: null, numerator: 18, denominator: 27 },
    ],
    search_counts: [
      { searches: 0, or_more: false, runs: 2 },
      { searches: 1, or_more: false, runs: 109 },
      { searches: 10, or_more: true, runs: 3 },
    ],
    tool_failures: 2,
    first_failed_count: 3,
    rerun_count: 0,
    tool_call_count: 214,
    model_call_count: 369,
    input_tokens: 2_498_200,
    output_tokens: 114_280,
    duration_ms: 3_138_000,
    accuracy: { numerator: 39, denominator: 49 },
    ungrounded: { numerator: 4, denominator: 49 },
    verdicts: {
      criterion_slots: 50,
      judged_by_model: 47,
      judged_by_human: 2,
      no_answer: 1,
      not_judged: 0,
      tool_failure_judged: 2,
    },
    human_agreement: { numerator: 29, denominator: 32 },
    judge_input_tokens: 140_000,
    judge_output_tokens: 8_300,
    ...changes,
  };
}

/** 아직 돌지 않은 자리가 있는 평가의 숫자(그림 run-live-sum). 비율과 분포가 비어 온다. */
export function unfinishedNumbers(
  changes: Partial<EvaluationDetail["numbers"]> = {},
): EvaluationDetail["numbers"] {
  return evaluationNumbers({
    search_hit: null,
    source_hit: null,
    unlisted_source: null,
    tool_check: null,
    phrase_check: null,
    consistency: null,
    types: null,
    search_counts: null,
    tool_failures: 0,
    first_failed_count: 1,
    tool_call_count: 30,
    model_call_count: 55,
    input_tokens: 383_900,
    output_tokens: 17_360,
    accuracy: null,
    ungrounded: null,
    human_agreement: null,
    judge_input_tokens: 0,
    judge_output_tokens: 0,
    ...changes,
  });
}

export interface DetailServer {
  /** 다음에 읽을 때 보인다. */
  detail: EvaluationDetail;
  /** 받은 읽기의 수. */
  reads: number;
  /** 받은 쓰기. "stop <식별자>" 처럼 적는다. */
  readonly writes: string[];
}

/** 평가 하나의 읽기와 중지·이어 돌리기·다시 돌리기를 답하는 가짜 서버. */
export function serveEvaluation(detail: EvaluationDetail = evaluationDetail()): DetailServer {
  const server: DetailServer = { detail, reads: 0, writes: [] };
  const write = (verb: "stop" | "resume" | "retry") =>
    http.post(api(`/evaluations/:id/${verb}`), ({ params }) => {
      server.writes.push(`${verb} ${String(params["id"])}`);
      return HttpResponse.json(server.detail, { status: 202 });
    });
  network.use(
    http.get(api("/evaluations/:id"), () => {
      server.reads += 1;
      return HttpResponse.json(server.detail);
    }),
    write("stop"),
    write("resume"),
    write("retry"),
  );
  return server;
}
