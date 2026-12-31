// 시험이 `serve` 의 트레이스 폴더를 읽는 길. 준비가 `serve` 에 준 폴더를 시험에 넘기면(`env.ts`) 시험이 여기서 실행이
// 누구의 것으로 시작했는지를 읽는다. 읽기만 하고, 파일은 파이썬 어댑터(`src/agent_os/adapters/jsonl.py`)가 쓴다.
//
// 트레이스는 `<폴더>/<실행 식별자>.jsonl` 이고 한 줄에 JSON 하나다. 첫 줄은 스키마 버전과 실행 식별자의 헤더이고 이벤트는
// 그 뒤다. 시작 이벤트(`run_started`)가 에이전트·요청·주체와 이어 간 앞 실행·넘겨받은 주체를 든다.

import { readdirSync, readFileSync } from "node:fs";
import { join, parse } from "node:path";

export interface StartedRun {
  readonly runId: string;
  readonly agent: string;
  readonly request: string;
  /** 실행의 주체. 최종 사용자의 실행이면 `발급자|sub` 이다(`principalOf`). */
  readonly principal: string;
  /** 이어 간 앞 실행의 식별자. 새 대화면 null 이다. */
  readonly previousRun: string | null;
  /** 로그인하기 전의 대화를 넘겨받은 대화면 넘겨받기 전의 주체이고, 아니면 null 이다. */
  readonly takenOverPrincipal: string | null;
}

/** 그 폴더의 트레이스 가운데 시작 이벤트를 읽은 실행들. 폴더가 없으면 비어 있다. 이름 순이다. */
export function startedRuns(traces: string): StartedRun[] {
  let names: string[];
  try {
    names = readdirSync(traces).filter((name) => name.endsWith(".jsonl"));
  } catch (error: unknown) {
    if (isMissing(error)) {
      return [];
    }
    throw error;
  }
  const runs: StartedRun[] = [];
  for (const name of names.toSorted()) {
    const started = startOf(readFileSync(join(traces, name), "utf-8"), parse(name).name);
    if (started !== null) {
      runs.push(started);
    }
  }
  return runs;
}

/**
 * 그 실행의 트레이스에 적힌 이벤트를 적힌 순서대로 낸다. 헤더 줄(`type` 이 없다)과 쓰다 만 마지막 줄은 뺀다. 실행의
 * 결말(실패 원인)과 도구 호출의 적용 규칙처럼 시작 이벤트 밖의 것을 볼 때 쓴다. 트레이스 파일이 없으면 던진다.
 */
export function traceEvents(traces: string, runId: string): Readonly<Record<string, unknown>>[] {
  return readFileSync(join(traces, `${runId}.jsonl`), "utf-8")
    .split("\n")
    .map(parseLine)
    .filter(isRecord)
    .filter((event) => typeof event["type"] === "string");
}

function startOf(text: string, runId: string): StartedRun | null {
  // 마지막 줄은 쓰는 도중일 수 있어 읽다 만 줄이면 건너뛴다. 헤더 줄에는 `type` 이 없어 같은 길로 건너뛰고, 처음 만나는
  // 시작 이벤트에서 멈춘다.
  for (const line of text.split("\n")) {
    const event = parseLine(line);
    if (
      isRecord(event) &&
      event["type"] === "run_started" &&
      typeof event["agent"] === "string" &&
      typeof event["request"] === "string" &&
      typeof event["principal"] === "string"
    ) {
      return {
        runId,
        agent: event["agent"],
        request: event["request"],
        principal: event["principal"],
        previousRun: stringOrNull(event["previous_run"]),
        takenOverPrincipal: stringOrNull(event["taken_over_principal"]),
      };
    }
  }
  return null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseLine(line: string): unknown {
  try {
    const value: unknown = JSON.parse(line);
    return value;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
