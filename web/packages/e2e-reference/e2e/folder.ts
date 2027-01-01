// 묶음의 폴더 하나(`agent-os/`, `rag-engine/`)에서 운영자처럼 `docker compose` 를 치는 길. `-f` 도 프로젝트 이름도 주지
// 않는다. 어느 구성 파일을 읽을지는 처음 채우기가 적은 `.env` 의 `COMPOSE_FILE` 줄이 정한다. 그래서 잇는 파일이 실린 모습
// 그대로 돈다. 관리 명령이 지우는 `COMPOSE_*` 변수 넷(`COMPOSE_NAMES`)은 셸에 남아
// 있어도 넘기지 않는다.

import { join } from "node:path";
import type { ServiceRunner } from "@agent-os/e2e-standalone/account";
import { type Outcome, run, succeed } from "@agent-os/e2e-standalone/docker";

const COMPOSE_NAMES = [
  "COMPOSE_FILE",
  "COMPOSE_ENV_FILES",
  "COMPOSE_PATH_SEPARATOR",
  "COMPOSE_PROJECT_NAME",
];

/** 운영자의 셸. 시험을 돌리는 프로세스의 환경에서 Compose 의 설정을 뺀다. */
export function operatorEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !COMPOSE_NAMES.includes(name)),
  );
}

export type Side = "agent-os" | "rag-engine";

export class Folder implements ServiceRunner {
  readonly dir: string;

  constructor(bundle: string, side: Side) {
    this.dir = join(bundle, side);
  }

  call(args: readonly string[], timeoutMs: number): Promise<Outcome> {
    return run("docker", ["compose", ...args], { cwd: this.dir, env: operatorEnv(), timeoutMs });
  }

  ensure(args: readonly string[], timeoutMs: number, input?: string): Promise<string> {
    return succeed("docker", ["compose", ...args], {
      cwd: this.dir,
      env: operatorEnv(),
      timeoutMs,
      ...(input === undefined ? {} : { input }),
    });
  }

  inService = (
    service: string,
    command: readonly string[],
    timeoutMs = 60_000,
    input?: string,
  ): Promise<string> => this.ensure(["exec", "-T", service, ...command], timeoutMs, input);
}
