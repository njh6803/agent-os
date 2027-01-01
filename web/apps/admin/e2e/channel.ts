// 흐름이 계정의 로그인 쿠키로 보내는 화면 밖의 요청(web-admin 명세 "e2e"). 멈춘 실행을 만드는 `POST /runs` 와, 오래된 화면의
// "다른 곳"인 결정, 그리고 평가 흐름의 평가 세트 만들기와 평가 시작이다. 화면과 같은 중계(`/api/*`)를 지나되 브라우저의 포커스를 건드리지 않는다. 탭을 바꾸면 포커스
// 재검증이 먼저 새 일시정지를 읽어, 옛 자리를 보낼 기회가 사라질 수 있다.
// worker 를 끄고 켜는 것(`controlWorker`)만 쿠키도 중계도 쓰지 않고 준비가 연 루프백 HTTP 를 부른다.
//
// 자격은 준비가 만든 시스템 관리자 계정의 로그인이다. 로그인 응답의 `Set-Cookie` 값(`__Host-aos_at` 은 `Secure` 라 http 주소의
// 브라우저에는 저장되지 않는다)을 읽어 `Cookie` 머리로 직접 싣는다. 쿠키를 받는 길은 로그인 시험(`login.e2e.ts`)이 쓰는 것과
// 같은 중계(`/api/auth/login`)다. 요청은 `Sec-Fetch-Site` 도 `Origin` 도 달지 않아 요청 출처 검사를 지난다.
//
// 스트림은 제품과 같은 파서(`readFrames`)로 읽는다. 술어를 지나지 못한 프레임이 오면 준비가 실패한다.

import {
  readFrames,
  type components,
  // 계약의 이름 그대로 두면 DOM 전역 `Event` 를 가린다.
  type Event as RunEvent,
} from "@agent-os/api-client";
import type { APIRequestContext, APIResponse } from "@playwright/test";
import { stack, workerControlUrl } from "./env";

type Decision = components["schemas"]["Decision"];

/** 멈춘 실행과, 지금 그 실행이 멈춘 일시정지의 자리(트레이스 상세 `events` 의 인덱스). */
export interface Paused {
  readonly runId: string;
  readonly pauseIndex: number;
}

/**
 * 준비가 만든 계정으로 로그인해 `Cookie` 머리의 값을 준다. 로그인 응답의 `Set-Cookie` 줄마다 `이름=값` 앞 조각만 모은다.
 * 호출마다 새로 로그인한다. 짧은 JWT 가 시험 도중에 만료되는 일이 없게 하려는 것이다.
 */
async function loginCookie(request: APIRequestContext): Promise<string> {
  const { adminUrl, accountName, accountPassword } = stack();
  const response = await request.post(`${adminUrl}/api/auth/login`, {
    data: { name: accountName, password: accountPassword },
  });
  return cookieOf(response);
}

/** 로그인 응답의 `Set-Cookie` 줄에서 `Cookie` 머리의 값을 만든다. 로그인이 실패했으면 던진다. */
export function cookieOf(response: APIResponse): string {
  if (!response.ok()) {
    throw new Error(`로그인이 실패했다(${String(response.status())})`);
  }
  const pairs = response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === "set-cookie")
    .map(({ value }) => value.split(";")[0] ?? "")
    .filter((pair) => pair !== "");
  if (pairs.length === 0) {
    throw new Error("로그인 응답에 Set-Cookie 줄이 없다");
  }
  return pairs.join("; ");
}

/** 계정의 로그인 쿠키로 그 에이전트의 실행 하나를 일으킨다. 승인 대상에서 멈춰야 한다. */
export async function startPausedRun(request: APIRequestContext, agent: string): Promise<Paused> {
  const { adminUrl } = stack();
  const response = await request.post(`${adminUrl}/api/runs`, {
    headers: { Cookie: await loginCookie(request) },
    data: { agent, request: `${agent} 의 e2e 요청` },
  });
  return pausedOf(await eventsOf(response), 0);
}

/**
 * 계정의 로그인 쿠키로 그 일시정지를 승인한다. 재개가 다음 승인 대상에서 다시 멈춰야 한다. 재개 스트림의 프레임은 트레이스에
 * 새로 붙은 줄과 같아서(스토리 61) 새 일시정지의 자리는 결정의 다음 자리부터 센다.
 */
export async function approve(request: APIRequestContext, paused: Paused): Promise<Paused> {
  const { adminUrl } = stack();
  const decision: Decision = { decision: "approve", pause_index: paused.pauseIndex };
  const response = await request.post(
    `${adminUrl}/api/runs/${encodeURIComponent(paused.runId)}/approval`,
    { headers: { Cookie: await loginCookie(request) }, data: decision },
  );
  return pausedOf(await eventsOf(response), paused.pauseIndex + 1);
}

/** 계정의 로그인 쿠키로 그 에이전트의 실행 하나를 일으켜 끝까지 기다리고, 실행 식별자를 돌려준다. 끝나는 에이전트여야 한다. */
export async function startFinishedRun(
  request: APIRequestContext,
  agent: string,
  text: string,
): Promise<string> {
  const { adminUrl } = stack();
  const response = await request.post(`${adminUrl}/api/runs`, {
    headers: { Cookie: await loginCookie(request) },
    data: { agent, request: text },
  });
  return finishedOf(await eventsOf(response));
}

/** 끝난 실행 `previous` 에서 이어 가 새 실행 하나를 끝까지 기다리고, 그 실행 식별자를 돌려준다. */
export async function continueRun(
  request: APIRequestContext,
  previous: string,
  agent: string,
  text: string,
): Promise<string> {
  const { adminUrl } = stack();
  const response = await request.post(
    `${adminUrl}/api/runs/${encodeURIComponent(previous)}/continuation`,
    { headers: { Cookie: await loginCookie(request) }, data: { agent, request: text } },
  );
  return finishedOf(await eventsOf(response));
}

type NewEvaluationSet = components["schemas"]["NewEvaluationSet"];
type EvaluationStart = components["schemas"]["EvaluationStart"];

/** 관리 API로 평가 세트를 만들고 그 식별자를 준다. */
export async function createEvaluationSet(
  request: APIRequestContext,
  set: NewEvaluationSet,
): Promise<string> {
  const { adminUrl } = stack();
  const response = await request.post(`${adminUrl}/api/evaluation-sets`, {
    headers: { Cookie: await loginCookie(request) },
    data: set,
  });
  if (!response.ok()) {
    throw new Error(
      `평가 세트를 만들지 못했다(${String(response.status())}): ${await response.text()}`,
    );
  }
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null || !("id" in body) || typeof body.id !== "string") {
    throw new Error("평가 세트의 응답에 식별자가 없다");
  }
  return body.id;
}

/** 관리 API로 평가를 시작한다. 줄에 서고, 준비가 띄운 worker 가 돌린다. */
export async function startEvaluation(
  request: APIRequestContext,
  start: EvaluationStart,
): Promise<void> {
  const { adminUrl } = stack();
  const response = await request.post(`${adminUrl}/api/evaluations`, {
    headers: { Cookie: await loginCookie(request) },
    data: start,
  });
  if (!response.ok()) {
    throw new Error(
      `평가를 시작하지 못했다(${String(response.status())}): ${await response.text()}`,
    );
  }
}

/** 스트림이 끝남으로 끝났으면 그 실행 식별자. */
function finishedOf(events: readonly RunEvent[]): string {
  const last = events.at(-1);
  if (last?.type !== "run_finished") {
    throw new Error(`실행이 끝나지 않았다: ${JSON.stringify(events)}`);
  }
  return last.run_id;
}

async function eventsOf(response: APIResponse): Promise<RunEvent[]> {
  const text = await response.text();
  if (!response.ok()) {
    throw new Error(`채널 요청이 실패했다(${String(response.status())}): ${text}`);
  }
  const body = new Response(text).body;
  if (body === null) {
    throw new Error("채널 응답에 본문이 없다");
  }
  const events: RunEvent[] = [];
  for await (const frame of readFrames(body)) {
    if (frame.kind === "raw") {
      throw new Error(`읽지 못한 프레임: ${frame.raw}`);
    }
    // 모델이 쓰고 있는 글의 조각(`writing`)은 이벤트가 아니라 여기서 세지 않는다.
    if (frame.kind === "event") {
      events.push(frame.event);
    }
  }
  return events;
}

/** 스트림이 일시정지로 끝났으면 그 자리. `first` 는 스트림의 첫 이벤트가 트레이스에서 서는 자리다. */
function pausedOf(events: readonly RunEvent[], first: number): Paused {
  const last = events.at(-1);
  if (last?.type !== "run_paused") {
    throw new Error(`실행이 멈추지 않았다: ${JSON.stringify(events)}`);
  }
  return { runId: last.run_id, pauseIndex: first + events.length - 1 };
}

/** 준비가 띄운 worker 를 끄거나 다시 켠다(`stack.ts` 의 제어). 켜기는 서버가 worker 를 떠 있다고 답한 뒤에 돌아온다. */
export async function controlWorker(
  request: APIRequestContext,
  action: "stop" | "start",
): Promise<void> {
  const response = await request.post(`${workerControlUrl()}/${action}`, { timeout: 90_000 });
  if (!response.ok()) {
    throw new Error(
      `worker 를 ${action} 하지 못했다(${String(response.status())}): ${await response.text()}`,
    );
  }
}
