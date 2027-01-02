// 묶음의 폴더 하나(`agent-os/`, `rag-engine/`)에서 운영자처럼 `docker compose` 를 치는 길. `-f` 도 프로젝트 이름도 주지
// 않는다. 어느 구성 파일을 읽을지는 처음 채우기가 적은 `.env` 의 `COMPOSE_FILE` 줄이 정한다. 그래서 잇는 파일이 실린 모습
// 그대로 돈다. `WITHHELD_NAMES` 의 이름은 셸에 남아 있어도 넘기지 않는다. 관리 명령이 지우는 `COMPOSE_*` 변수 넷과
// 모델 서버의 키다. 답을 쓰는 모델은 가짜라 실제 키가 필요 없다. 키를 넘기면 `setup` 이 agent-os 의 .env 에 적고,
// serve 가 그 키를 가짜 모델 서버로 보낸다. 준비(stack.ts)는 `setup` 에만 지어낸 키를 따로 준다.

import { join } from "node:path";
import type { ServiceRunner } from "@agent-os/e2e-standalone/account";
import { type Outcome, run, succeed } from "@agent-os/e2e-standalone/docker";

const WITHHELD_NAMES = [
  "COMPOSE_FILE",
  "COMPOSE_ENV_FILES",
  "COMPOSE_PATH_SEPARATOR",
  "COMPOSE_PROJECT_NAME",
  "MODEL_SERVER_API_KEY",
];

/** 운영자의 셸. 시험을 돌리는 프로세스의 환경에서 Compose 의 설정과 모델 서버의 키를 뺀다. */
export function operatorEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !WITHHELD_NAMES.includes(name)),
  );
}

export type Side = "agent-os" | "rag-engine";

export const SIDES: readonly Side[] = ["agent-os", "rag-engine"];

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
