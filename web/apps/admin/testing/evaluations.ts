// 평가 화면의 페이지 시험이 함께 쓰는 가짜 서버와 값. 응답 본문은 생성 타입으로 적어 계약이 바뀌면 컴파일에서 깨진다.

import type { components } from "@agent-os/api-client";
import { http, HttpResponse } from "msw";
import type { Evaluation, EvaluationPage, EvaluationSet } from "../api/evaluations";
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
